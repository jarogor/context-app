import { invokeCommand } from '../../shared/app-bridge';
import { lastSegment } from '../../shared/path';
import appConfig from './app-config.json';

export interface BookFile {
  kind: 'book' | 'cover';
  path: string;
  format: string;
}

export interface Book {
  id: string;
  title: string;
  authors: { name: string }[];
  tags: { name: string }[];
  files: BookFile[];
  language?: string;
  published?: string;
  publisher?: string;
  description?: string;
  identifier?: string;
  size?: number;
  addedAtMillis?: number;
  hasCover?: boolean;
  coverUri?: string;
}

export type BookWithCover = Book;

export const LIBRARY_PAGE_SIZE = 60;

export interface BookFormatInfo {
  format: string;
  readable: boolean;
}

async function operation<T>(action: string, payload: unknown = {}): Promise<T> {
  return (await invokeCommand('invoke_plugin_operation', {
    operation: action,
    payload,
    storageRoot: appConfig.state_dir,
  })) as T;
}

function optionalText(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  return undefined;
}

function normalizeBook(book: Record<string, unknown>): Book {
  const id = String(book.id ?? '');
  const authors = Array.isArray(book.authors)
    ? book.authors.map((author) => ({ name: String(author) }))
    : [];
  const files = Array.isArray(book.files)
    ? book.files.map((file) => {
        const value = file as Record<string, unknown>;
        return {
          kind: value.kind === 'cover' ? 'cover' : 'book',
          path: String(value.path ?? ''),
          format: String(value.format ?? ''),
        } satisfies BookFile;
      })
    : [];
  const tags = Array.isArray(book.tags) ? book.tags.map((tag) => ({ name: String(tag) })) : [];
  return {
    id,
    title: String(book.title ?? ''),
    authors,
    tags,
    files,
    language: optionalText(book.language),
    published: optionalText(book.published),
    publisher: optionalText(book.publisher),
    description: optionalText(book.description),
    identifier: optionalText(book.identifier),
    size: optionalNumber(book.size),
    addedAtMillis: optionalNumber(book.added_at_ms),
    hasCover: typeof book.has_cover === 'boolean' ? book.has_cover : undefined,
  };
}

export async function listBooks(query: string): Promise<Book[]> {
  type Response = {
    catalog?: { books?: Record<string, unknown>[] };
    books?: Record<string, unknown>[];
  };
  const response = query.trim()
    ? await operation<Response>('search', { query })
    : await operation<Response>('list');
  const rawBooks = response.books ?? response.catalog?.books ?? [];
  return rawBooks.map(normalizeBook);
}

export async function loadCovers(bookIds: string[]): Promise<Record<string, string | null>> {
  if (bookIds.length === 0) {
    return {};
  }
  const response = await operation<{
    covers?: Record<string, { data?: string | null; format?: string } | null>;
  }>('covers', { book_ids: bookIds });
  const result: Record<string, string | null> = {};
  for (const id of bookIds) {
    const cover = response.covers?.[id];
    result[id] = cover ? coverDataUri(cover) : null;
  }
  return result;
}

export async function loadCover(bookId: string): Promise<string | null> {
  const value = await operation<{ data?: string | null; format?: string }>('cover', {
    book_id: bookId,
  });
  return coverDataUri(value);
}

export function coverDataUri(value: { data?: string | null; format?: string }): string | null {
  if (!value.data) {
    return null;
  }
  const mime =
    value.format === 'png'
      ? 'image/png'
      : value.format === 'webp'
        ? 'image/webp'
        : value.format === 'gif'
          ? 'image/gif'
          : 'image/jpeg';
  return `data:${mime};base64,${value.data}`;
}

export async function openBookFile(path: string): Promise<void> {
  await invokeCommand('reader_open_external', { path });
}

export async function openBookFolder(path: string): Promise<void> {
  const folder = path.replace(/[\\/][^\\/]*$/, '');
  await invokeCommand('open_folder', { path: folder || path });
}

export function formatPublishedDate(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (!text) {
    return '';
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match ? match[1] : text;
}

export async function readerFormats(): Promise<string[]> {
  const formats = (await invokeCommand('reader_formats', {})) as string[] | null;
  return formats ?? [];
}

export async function readableBookExtensions(): Promise<string[]> {
  const formats = (await readerFormats())
    .map((format) => format.trim().toLowerCase().replace(/^\./, ''))
    .filter(Boolean);
  return formats.length > 0 ? formats : ['epub', 'fb2'];
}

export async function activeLibraryPath(): Promise<string> {
  const active = (await invokeCommand('active_library', {})) as { path?: string } | null;
  return active?.path ?? '';
}

export function absoluteBookPath(root: string, relative: string): string {
  const value = relative.trim();
  if (!value) {
    return '';
  }
  if (/^([a-z]+:)?[\\/]/i.test(value)) {
    return value;
  }
  if (!root) {
    return value;
  }
  return `${root.replace(/[\\/]+$/, '')}/${value}`;
}

export interface BookChoice {
  key: string;
  name: string;
  title: string;
  authors?: string;
  format?: string;
}

export interface BookChoices {
  choices: BookChoice[];
  total: number;
}

export async function bookChoices(): Promise<BookChoice[]> {
  return (await searchBookChoices()).choices;
}

export async function searchBookChoices(
  options: { query?: string; limit?: number } = {},
): Promise<BookChoices> {
  const query = options.query?.trim() ?? '';
  const [root, books] = await Promise.all([activeLibraryPath(), listBooks(query)]);
  const all = books.flatMap((book) => {
    const file = book.files.find((entry) => entry.kind === 'book');
    if (!file) {
      return [];
    }
    const key = absoluteBookPath(root, file.path);
    if (!key) {
      return [];
    }
    const authors = book.authors
      .map((author) => author.name.trim())
      .filter(Boolean)
      .join(', ');
    return [
      {
        key,
        name: lastSegment(file.path, { stripExt: false }),
        title: book.title || lastSegment(file.path, { stripExt: true }),
        authors,
        format: file.format.toLowerCase(),
      },
    ];
  });
  return {
    choices: options.limit === undefined ? all : all.slice(0, options.limit),
    total: all.length,
  };
}
