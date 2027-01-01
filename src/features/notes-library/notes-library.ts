import { noteList, notePlace, type NoteSet, type Note, type NoteListItem } from '../notes/notes';
import { t } from '@context/i18n';
import { lastSegment } from '../../shared/path';

export function noteCountLabel(count: number): string {
  return t('app.note.count', { count });
}

export function fallbackBookTitle(bookKey: string): string {
  return lastSegment(bookKey, { stripExt: true }) || bookKey;
}

export function bookFileName(bookKey: string): string {
  return lastSegment(bookKey.trim(), { stripExt: false }) || bookKey.trim();
}

export function bookTitleOf(set: NoteSet): string {
  const title = set.bookTitle.trim();
  return title || fallbackBookTitle(set.bookKey);
}

export interface LibrarySetView {
  id: string;
  bookKey: string;
  bookName: string;
  hasBook: boolean;
  bookHint: string;
  name: string;
  noteItems: NoteListItem[];
  createdAtMillis: number;
  updatedAtMillis: number;
}

function lastUpdatedAt(notes: Note[]): number {
  return notes.reduce(
    (latest, note) => Math.max(latest, note.updatedAtMillis || note.createdAtMillis),
    0,
  );
}

function noteMatches(note: Note, needle: string): boolean {
  return [note.title, note.comment, note.quote, note.text, note.chapter, notePlace(note)].some(
    (value) => value.toLowerCase().includes(needle),
  );
}

function setMatches(set: NoteSet, needle: string): boolean {
  return (
    set.name.toLowerCase().includes(needle) ||
    set.bookKey.toLowerCase().includes(needle) ||
    bookTitleOf(set).toLowerCase().includes(needle)
  );
}

export function librarySets(sets: NoteSet[], query: string): LibrarySetView[] {
  const needle = query.trim().toLowerCase();
  const filtered = sets
    .map((set) => {
      if (!needle || setMatches(set, needle)) {
        return set;
      }
      const notes = set.notes.filter((note) => noteMatches(note, needle));
      return notes.length > 0 ? { ...set, notes } : null;
    })
    .filter((set): set is NoteSet => set !== null);

  return filtered.map((set) => ({
    id: set.id,
    bookKey: set.bookKey,
    bookName: bookFileName(set.bookKey),
    hasBook: set.bookKey.trim().length > 0,
    bookHint: set.bookTitle.trim(),
    name: set.name,
    noteItems: noteList(set.notes),
    createdAtMillis: set.createdAtMillis,
    updatedAtMillis: lastUpdatedAt(set.notes),
  }));
}
