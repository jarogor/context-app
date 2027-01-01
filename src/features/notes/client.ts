import { basePluginOperation } from '../../shared/base-plugin';
import type { QuoteAnchor } from '../reader/reader/anchor';
import {
  DEFAULT_NOTE_COLOR,
  normalizeSet,
  normalizeSetSummary,
  type NoteColor,
  type NoteSet,
  type NoteSetSummary,
  type NoteType,
  type ShapeKind,
} from './model';

async function operation<T>(action: string, payload: unknown): Promise<T> {
  return basePluginOperation<T>('notes.store@1', action, payload);
}

export async function listSets(key: string): Promise<NoteSetSummary[]> {
  return (await loadSets(key)).sets;
}

export async function listAllSets(): Promise<NoteSet[]> {
  const response = await operation<{ sets?: unknown[] }>('list_all_sets', {});
  return (response.sets ?? []).map(normalizeSet);
}

export async function loadSets(
  key: string,
): Promise<{ sets: NoteSetSummary[]; activeSetId: string | null }> {
  const response = await operation<{ sets?: unknown[]; active_set_id?: unknown }>('list_sets', {
    book_key: key,
  });
  const sets = (response.sets ?? []).map(normalizeSetSummary);
  const activeSetId =
    typeof response.active_set_id === 'string' && response.active_set_id.length > 0
      ? response.active_set_id
      : null;
  return { sets, activeSetId };
}

export async function setActiveSet(key: string, setId: string): Promise<void> {
  await operation('set_active', { book_key: key, set_id: setId });
}

export function resolveActiveSetId(
  sets: NoteSetSummary[],
  preferredSetId: string | null,
): string | null {
  if (preferredSetId && sets.some((set) => set.id === preferredSetId)) {
    return preferredSetId;
  }
  return sets.length > 0 ? sets[0].id : null;
}

export async function getSet(setId: string): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('get_set', { set_id: setId });
  return normalizeSet(response.set);
}

export async function createSet(key: string, name: string, bookTitle = ''): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('create_set', {
    book_key: key,
    book_title: bookTitle,
    name,
  });
  return normalizeSet(response.set);
}

export async function renameSet(setId: string, name: string): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('rename_set', {
    set_id: setId,
    name,
  });
  return normalizeSet(response.set);
}

export async function deleteSet(setId: string): Promise<void> {
  await operation('delete_set', { set_id: setId });
}

export async function addQuote(
  key: string,
  anchor: QuoteAnchor,
  set: NoteSet,
  color: NoteColor = DEFAULT_NOTE_COLOR,
): Promise<NoteSet> {
  return addNote(key, set.id, {
    type: 'quote',
    anchor: JSON.stringify(anchor),
    quote: anchor.quote,
    chapter: String(anchor.chapter),
    color,
    percent: anchor.percent,
    page: anchor.page,
  });
}

export async function addTextNote(
  key: string,
  setId: string,
  anchor: QuoteAnchor,
  text: string,
  color: NoteColor = DEFAULT_NOTE_COLOR,
): Promise<NoteSet> {
  return addNote(key, setId, {
    type: 'text',
    anchor: JSON.stringify(anchor),
    quote: '',
    chapter: String(anchor.chapter),
    color,
    percent: anchor.percent,
    page: anchor.page,
    text,
  });
}

export async function addShapeNote(
  key: string,
  setId: string,
  anchor: QuoteAnchor,
  shape: ShapeKind,
  geometry: string,
  color: NoteColor = DEFAULT_NOTE_COLOR,
): Promise<NoteSet> {
  return addNote(key, setId, {
    type: 'shape',
    anchor: JSON.stringify(anchor),
    quote: '',
    chapter: String(anchor.chapter),
    color,
    percent: anchor.percent,
    page: anchor.page,
    shape,
    geometry,
  });
}

interface NotePayload {
  type: NoteType;
  anchor: string;
  quote: string;
  chapter: string;
  title?: string;
  comment?: string;
  color: NoteColor;
  percent: number;
  page: number | null;
  text?: string;
  shape?: ShapeKind;
  geometry?: string;
}

async function addNote(key: string, setId: string, note: NotePayload): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('add_note', {
    book_key: key,
    set_id: setId,
    note: { text: '', ...note },
  });
  return normalizeSet(response.set);
}

export async function updateNoteDetails(
  key: string,
  setId: string,
  noteId: string,
  details: { title?: string; comment?: string },
): Promise<NoteSet> {
  const patch: Record<string, unknown> = {};
  if (details.title !== undefined) {
    patch.title = details.title;
  }
  if (details.comment !== undefined) {
    patch.comment = details.comment;
  }
  const response = await operation<{ set?: unknown }>('update_note', {
    book_key: key,
    set_id: setId,
    note_id: noteId,
    patch,
  });
  return normalizeSet(response.set);
}

export async function updateNoteText(
  key: string,
  setId: string,
  noteId: string,
  details: { text: string; color: NoteColor },
): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('update_note', {
    book_key: key,
    set_id: setId,
    note_id: noteId,
    patch: { text: details.text, color: details.color },
  });
  return normalizeSet(response.set);
}

export async function updateNotePlacement(
  key: string,
  setId: string,
  noteId: string,
  placement: {
    anchor: string;
    quote?: string;
    chapter?: string;
    percent?: number;
    geometry?: string;
  },
): Promise<NoteSet> {
  const patch: Record<string, unknown> = { anchor: placement.anchor };
  if (placement.quote !== undefined) {
    patch.quote = placement.quote;
  }
  if (placement.chapter !== undefined) {
    patch.chapter = placement.chapter;
  }
  if (placement.percent !== undefined) {
    patch.percent = placement.percent;
  }
  if (placement.geometry !== undefined) {
    patch.geometry = placement.geometry;
  }
  const response = await operation<{ set?: unknown }>('update_note', {
    book_key: key,
    set_id: setId,
    note_id: noteId,
    patch,
  });
  return normalizeSet(response.set);
}

export async function changeNoteColor(
  key: string,
  setId: string,
  noteId: string,
  color: NoteColor,
): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('update_note', {
    book_key: key,
    set_id: setId,
    note_id: noteId,
    patch: { color },
  });
  return normalizeSet(response.set);
}

export async function deleteNote(key: string, setId: string, noteId: string): Promise<NoteSet> {
  const response = await operation<{ set?: unknown }>('delete_note', {
    book_key: key,
    set_id: setId,
    note_id: noteId,
  });
  return normalizeSet(response.set);
}
