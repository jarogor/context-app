import { invokeCommand, openDialog } from '../../shared/app-bridge';
import { basePluginOperation } from '../../shared/base-plugin';
import { readableBookExtensions } from '../library/library';
import { normalizeSet, type NoteSet } from './model';

const FILE_EXTENSIONS = ['json'];

interface ExportDocument {
  file_name?: string;
  document?: string;
}

export interface BookDescription {
  name: string;
  title: string;
}

export interface NoteSetImport {
  path: string;
  name: string;
  noteCount: number;
  book: BookDescription;
}

export interface ImportTargetBook {
  key: string;
  title: string;
}

export async function exportNoteSet(setId: string, bookName: string): Promise<string | null> {
  const response = await basePluginOperation<ExportDocument>('notes.store@1', 'export_set', {
    set_id: setId,
    book_name: bookName,
  });
  const fileName = response.file_name?.trim() || 'notes.json';
  const content = response.document ?? '';
  return (await invokeCommand('save_text_file', { fileName, content })) as string | null;
}

export async function prepareNoteSetImport(): Promise<NoteSetImport | null> {
  const selected = await openDialog({
    multiple: false,
    directory: false,
    filters: [{ name: 'JSON', extensions: FILE_EXTENSIONS }],
  });
  const path = Array.isArray(selected) ? selected[0] : selected;
  if (typeof path !== 'string' || !path) {
    return null;
  }
  const response = await basePluginOperation<{
    set?: { name?: unknown; note_count?: unknown };
    book?: { name?: unknown; title?: unknown };
  }>('notes.store@1', 'inspect_import', { path });
  return {
    path,
    name: String(response.set?.name ?? ''),
    noteCount: Number(response.set?.note_count ?? 0),
    book: {
      name: String(response.book?.name ?? ''),
      title: String(response.book?.title ?? ''),
    },
  };
}

export async function pickBookFile(): Promise<ImportTargetBook | null> {
  const extensions = await readableBookExtensions();
  const selected = await openDialog({
    multiple: false,
    directory: false,
    filters: [{ name: 'Книги', extensions }],
  });
  const path = Array.isArray(selected) ? selected[0] : selected;
  if (typeof path !== 'string' || !path) {
    return null;
  }
  return { key: path, title: '' };
}

export async function completeNoteSetImport(
  pending: NoteSetImport,
  book: ImportTargetBook | null = null,
): Promise<NoteSet> {
  const response = await basePluginOperation<{ set?: unknown }>('notes.store@1', 'import_set', {
    path: pending.path,
    book_key: book?.key ?? '',
    book_title: book?.title ?? '',
  });
  return normalizeSet(response.set);
}

export async function bindNoteSetBook(setId: string, book: ImportTargetBook): Promise<NoteSet> {
  const response = await basePluginOperation<{ set?: unknown }>('notes.store@1', 'bind_set', {
    set_id: setId,
    book_key: book.key,
    book_title: book.title,
  });
  return normalizeSet(response.set);
}
