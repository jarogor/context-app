import { invokeCommand } from '../../shared/app-bridge';
import type { Book } from './library';

export interface BookPropertyEntry {
  title?: string;
  authors?: string[];
  language?: string;
  published?: string;
  publisher?: string;
  identifier?: string;
  description?: string;
  tags?: string[];
  updatedAtMillis?: number;
}

export type BookPropertyMap = Record<string, BookPropertyEntry>;

interface RawEntry {
  title?: unknown;
  authors?: unknown;
  language?: unknown;
  published?: unknown;
  publisher?: unknown;
  identifier?: unknown;
  description?: unknown;
  tags?: unknown;
  updated_at_millis?: unknown;
}

function text(value: unknown): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed ? trimmed : undefined;
}

function textList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const list = value.map((item) => String(item ?? '').trim()).filter(Boolean);
  return list.length > 0 ? list : undefined;
}

function normalizeProperties(response: Record<string, RawEntry> | null): BookPropertyMap {
  const result: BookPropertyMap = {};
  for (const [path, raw] of Object.entries(response ?? {})) {
    const entry: BookPropertyEntry = {
      title: text(raw.title),
      authors: textList(raw.authors),
      language: text(raw.language),
      published: text(raw.published),
      publisher: text(raw.publisher),
      identifier: text(raw.identifier),
      description: text(raw.description),
      tags: textList(raw.tags),
      updatedAtMillis:
        typeof raw.updated_at_millis === 'number' ? raw.updated_at_millis : undefined,
    };
    if (
      entry.title ||
      entry.authors ||
      entry.language ||
      entry.published ||
      entry.publisher ||
      entry.identifier ||
      entry.description ||
      entry.tags
    ) {
      result[path] = entry;
    }
  }
  return result;
}

export async function loadBookProperties(): Promise<BookPropertyMap> {
  const response = (await invokeCommand('book_properties_get', {})) as Record<
    string,
    RawEntry
  > | null;
  return normalizeProperties(response);
}

export async function saveBookProperties(
  path: string,
  entry: BookPropertyEntry,
): Promise<BookPropertyMap> {
  const response = (await invokeCommand('book_properties_set', {
    path,
    properties: entry,
  })) as Record<string, RawEntry> | null;
  return normalizeProperties(response);
}

export function applyBookProperties<T extends Book>(
  books: T[],
  properties: BookPropertyMap,
  pathOf: (book: T) => string,
): T[] {
  return books.map((book) => {
    const entry = properties[pathOf(book)];
    if (!entry) {
      return book;
    }
    const merged = {
      ...book,
      title: entry.title ?? book.title,
      authors: entry.authors?.length ? entry.authors.map((name) => ({ name })) : book.authors,
      language: entry.language ?? book.language,
      published: entry.published ?? book.published,
      publisher: entry.publisher ?? book.publisher,
      identifier: entry.identifier ?? book.identifier,
      description: entry.description ?? book.description,
      tags: entry.tags ? entry.tags.map((name) => ({ name })) : book.tags,
    };
    return merged as T;
  });
}
