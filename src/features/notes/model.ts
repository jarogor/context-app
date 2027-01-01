import { t } from '@context/i18n';
import { ACCENT_COLORS, ACCENT_COLOR_SWATCHES, type AccentMarkStyle } from '@context/ui';

const NO_LIBRARY = 'no-library';
export function defaultSetName(): string {
  return t('app.note.defaultSet');
}

export const DEFAULT_NOTE_COLOR = 'yellow';

export const NOTE_COLORS = ACCENT_COLORS;

export type NoteColor = (typeof NOTE_COLORS)[number];

export function noteColorLabel(color: NoteColor): string {
  return t(`app.note.color.${color}`);
}

export const NOTE_COLOR_SWATCHES: Record<NoteColor, string> = ACCENT_COLOR_SWATCHES;

export function noteColorMark(color: NoteColor): AccentMarkStyle {
  return {
    fill: `var(--note-mark-${color}-fill)`,
    ink: `var(--note-mark-${color}-ink)`,
  };
}

export const DEFAULT_NOTE_TYPE = 'quote';

export const NOTE_TYPES = ['quote', 'text', 'shape'] as const;

export type NoteType = (typeof NOTE_TYPES)[number];

export function noteTypeLabel(type: NoteType): string {
  return t(`app.note.type.${type}`);
}

export const DEFAULT_SHAPE_KIND = 'line';

export const SHAPE_KINDS = ['line', 'rectangle', 'ellipse'] as const;

export type ShapeKind = (typeof SHAPE_KINDS)[number];

export interface NoteTool {
  type: NoteType;
  shape: ShapeKind;
  color: NoteColor;
}

export const DEFAULT_NOTE_TOOL: NoteTool = {
  type: DEFAULT_NOTE_TYPE,
  shape: DEFAULT_SHAPE_KIND,
  color: DEFAULT_NOTE_COLOR,
};

export const FLOWING_NOTE_TYPES: readonly NoteType[] = ['quote'];

export function allowedNoteTypes(paged: boolean): readonly NoteType[] {
  return paged ? NOTE_TYPES : FLOWING_NOTE_TYPES;
}

export function normalizeNoteTool(tool: NoteTool, types: readonly NoteType[]): NoteTool {
  if (types.includes(tool.type)) {
    return tool;
  }
  return { ...tool, type: DEFAULT_NOTE_TYPE };
}

export function shapeKindLabel(kind: ShapeKind): string {
  return t(`app.note.shape.${kind}`);
}

export function normalizeColor(value: unknown): NoteColor {
  const candidate = String(value ?? '').trim();
  return (NOTE_COLORS as readonly string[]).includes(candidate)
    ? (candidate as NoteColor)
    : DEFAULT_NOTE_COLOR;
}

export function normalizeType(value: unknown): NoteType {
  const candidate = String(value ?? '').trim();
  return (NOTE_TYPES as readonly string[]).includes(candidate)
    ? (candidate as NoteType)
    : DEFAULT_NOTE_TYPE;
}

export function normalizeShapeKind(value: unknown): ShapeKind {
  const candidate = String(value ?? '').trim();
  return (SHAPE_KINDS as readonly string[]).includes(candidate)
    ? (candidate as ShapeKind)
    : DEFAULT_SHAPE_KIND;
}

export interface Note {
  id: string;
  type: NoteType;
  anchor: string;
  quote: string;
  chapter: string;
  title: string;
  comment: string;
  color: NoteColor;
  percent: number | null;
  page: number | null;
  text: string;
  shape: ShapeKind;
  geometry: string;
  createdAtMillis: number;
  updatedAtMillis: number;
}

export interface NoteSet {
  id: string;
  bookKey: string;
  bookTitle: string;
  name: string;
  createdAtMillis: number;
  notes: Note[];
}

export interface NoteSetSummary {
  id: string;
  bookKey: string;
  bookTitle: string;
  name: string;
  noteCount: number;
}

export function bookKey(path: string | null): string {
  const value = (path ?? '').trim();
  return value || NO_LIBRARY;
}

function toNumber(value: unknown, fallback: number): number {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function toOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

export function normalizeNote(value: unknown): Note {
  const record = (value ?? {}) as Record<string, unknown>;
  return {
    id: String(record.id ?? ''),
    type: normalizeType(record.type),
    anchor: String(record.anchor ?? ''),
    quote: String(record.quote ?? ''),
    chapter: String(record.chapter ?? ''),
    title: String(record.title ?? ''),
    comment: String(record.comment ?? ''),
    color: normalizeColor(record.color),
    percent: toOptionalNumber(record.percent),
    page: toOptionalNumber(record.page),
    text: String(record.text ?? ''),
    shape: normalizeShapeKind(record.shape),
    geometry: String(record.geometry ?? ''),
    createdAtMillis: toNumber(record.created_at_millis, 0),
    updatedAtMillis: toNumber(record.updated_at_millis, 0),
  };
}

export function normalizeSet(value: unknown): NoteSet {
  const record = (value ?? {}) as Record<string, unknown>;
  const notes = Array.isArray(record.notes) ? record.notes.map(normalizeNote) : [];
  return {
    id: String(record.id ?? ''),
    bookKey: String(record.book_key ?? ''),
    bookTitle: String(record.book_title ?? ''),
    name: String(record.name ?? ''),
    createdAtMillis: toNumber(record.created_at_millis, 0),
    notes,
  };
}

export function normalizeSetSummary(value: unknown): NoteSetSummary {
  const record = (value ?? {}) as Record<string, unknown>;
  return {
    id: String(record.id ?? ''),
    bookKey: String(record.book_key ?? ''),
    bookTitle: String(record.book_title ?? ''),
    name: String(record.name ?? ''),
    noteCount: toNumber(record.note_count, 0),
  };
}
