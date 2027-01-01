import { t } from '@context/i18n';
import type { NoteColor, NoteTool, NoteType, ShapeKind } from '../notes/notes';
import type { QuoteAnchor } from './reader/anchor';
import type { FileAnnotationBatch, FileBookmark, FileChapter } from './file-properties';
import { normalizeBookmarks, parseFileAnnotationBatch } from './file-properties';
import {
  readerPageColors,
  NOTE_HIGHLIGHTS,
  type ReaderNoteColorId,
  type ReaderNoteHighlight,
  readerThemeNoteTones,
  readerThemeTokens,
  type ReaderNoteTones,
  type ReaderPageColors,
  type ReaderThemeId,
  type ReaderThemeTokens,
} from '@context/ui';

export const PROJECT_CHANNEL = 'context-project';

export interface ProjectReaderTheme {
  id: ReaderThemeId;
  tokens: ReaderThemeTokens;
  notes: ReaderNoteTones;
  highlightPairs?: Record<ReaderNoteColorId, ReaderNoteHighlight>;
  page: ReaderPageColors;
}

export function buildReaderThemeMessage(theme: ReaderThemeId): {
  type: 'reader-theme';
  value: ProjectReaderTheme;
} {
  return {
    type: 'reader-theme',
    value: {
      id: theme,
      tokens: readerThemeTokens(theme),
      notes: readerThemeNoteTones(theme),
      highlightPairs: NOTE_HIGHLIGHTS[theme],
      page: readerPageColors(),
    },
  };
}

export interface ProjectCapabilities {
  zoom?: boolean;
  pages?: boolean;
  selection?: boolean;
  thumbnails?: boolean;
  annotations?: boolean;
  bookmarks?: boolean;
  flowing?: boolean;
}

export interface ProjectThumbnail {
  page: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ProjectState {
  page: number | null;
  pages: number | null;
  zoom?: number | null;
}

export interface ProjectSearch {
  total: number;
  index: number | null;
  truncated?: boolean;
  hits?: ProjectSearchPreview[];
  places?: ProjectSearchPlace[];
}

export interface ProjectSearchPreviewPiece {
  text: string;
  match: boolean;
}

export type ProjectSearchPreview = ProjectSearchPreviewPiece[];

export interface ProjectSearchPlace {
  page: number | null;
  percent: number | null;
}

function normalizeSearchPreviews(value: unknown): ProjectSearchPreview[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    if (!Array.isArray(item)) {
      return [];
    }
    return item.map((piece) => {
      const record = (piece ?? {}) as { text?: unknown; match?: unknown };
      return { text: String(record.text ?? ''), match: record.match === true };
    });
  });
}

function normalizeSearchPlaces(value: unknown): ProjectSearchPlace[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    const record = (item ?? {}) as { page?: unknown; percent?: unknown };
    const page = Number(record.page);
    const percent = Number(record.percent);
    return {
      page: record.page !== null && Number.isFinite(page) ? Math.trunc(page) : null,
      percent: record.percent !== null && Number.isFinite(percent) ? percent : null,
    };
  });
}

export interface ProjectSearchResult extends ProjectSearch {
  query: string;
}

export interface ProjectNoteMenu {
  noteId: string;
  noteType: NoteType;
  left: number;
  top: number;
  bottom: number;
}

export interface ProjectFootnote {
  html: string;
  anchor: string;
  left: number;
  top: number;
  bottom: number;
}

export type ViewerMessage =
  | { type: 'ready' }
  | { type: 'press' }
  | { type: 'capabilities'; value: ProjectCapabilities }
  | { type: 'state'; value: ProjectState }
  | { type: 'progress'; value: number }
  | { type: 'selection'; anchor: QuoteAnchor; x: number; y: number }
  | { type: 'selection-cleared' }
  | {
      type: 'text-point';
      anchor: QuoteAnchor;
      color: NoteColor;
      x: number;
      y: number;
    }
  | { type: 'shape'; anchor: QuoteAnchor; shape: ShapeKind; geometry: string; color: NoteColor }
  | { type: 'note-click'; noteId: string }
  | { type: 'annotation-click'; annotationId: string }
  | { type: 'note-menu'; value: ProjectNoteMenu }
  | { type: 'note-menu-close' }
  | { type: 'note-edit-end' }
  | { type: 'footnote'; value: ProjectFootnote }
  | { type: 'footnote-close' }
  | { type: 'contents'; value: FileChapter[] }
  | { type: 'place-note'; noteId: string; anchor: QuoteAnchor; geometry: string | undefined }
  | { type: 'error'; message: string }
  | { type: 'open-external' }
  | { type: 'open-link'; href: string }
  | { type: 'hotkey'; actionId: string }
  | { type: 'search'; value: ProjectSearchResult }
  | { type: 'bookmarks'; value: FileBookmark[] }
  | { type: 'thumbs'; value: ProjectThumbnail[] }
  | { type: 'file-annotations'; value: FileAnnotationBatch };

export function isProjectMessage(event: MessageEvent, source: Window | null | undefined): boolean {
  if (event.source !== source) {
    return false;
  }
  const message = event.data as { channel?: unknown } | null | undefined;
  return message?.channel === PROJECT_CHANNEL;
}

export function parseViewerMessage(data: unknown, fallback: NoteTool): ViewerMessage | null {
  const message = data as { type?: unknown; value?: unknown; message?: unknown } | null | undefined;
  if (!message || typeof message.type !== 'string') {
    return null;
  }
  switch (message.type) {
    case 'ready':
      return { type: 'ready' };
    case 'press':
      return { type: 'press' };
    case 'capabilities':
      return { type: 'capabilities', value: (message.value as ProjectCapabilities) ?? {} };
    case 'state': {
      const value = (message.value as { page?: unknown; pages?: unknown; zoom?: unknown }) ?? {};
      const page = Number.isFinite(Number(value.page)) ? Number(value.page) : null;
      const pages = Number.isFinite(Number(value.pages)) ? Number(value.pages) : null;
      const zoom = Number.isFinite(Number(value.zoom)) ? Number(value.zoom) : null;
      return { type: 'state', value: { page, pages, zoom } };
    }
    case 'progress':
      return typeof message.value === 'number'
        ? { type: 'progress', value: Math.max(0, Math.min(100, message.value)) }
        : null;
    case 'selection': {
      const value = (message.value as { anchor?: QuoteAnchor; x?: number; y?: number }) ?? {};
      if (!value.anchor) {
        return null;
      }
      return {
        type: 'selection',
        anchor: value.anchor,
        x: Number(value.x) || 0,
        y: Number(value.y) || 0,
      };
    }
    case 'selection-cleared':
      return { type: 'selection-cleared' };
    case 'text-point': {
      const value =
        (message.value as { anchor?: QuoteAnchor; color?: unknown; x?: unknown; y?: unknown }) ??
        {};
      if (!value.anchor) {
        return null;
      }
      return {
        type: 'text-point',
        anchor: value.anchor,
        color: String(value.color ?? fallback.color) as NoteColor,
        x: Number(value.x) || 0,
        y: Number(value.y) || 0,
      };
    }
    case 'shape': {
      const value =
        (message.value as {
          anchor?: QuoteAnchor;
          shape?: unknown;
          geometry?: unknown;
          color?: unknown;
        }) ?? {};
      if (!value.anchor) {
        return null;
      }
      return {
        type: 'shape',
        anchor: value.anchor,
        shape: String(value.shape ?? fallback.shape) as ShapeKind,
        geometry: String(value.geometry ?? ''),
        color: String(value.color ?? fallback.color) as NoteColor,
      };
    }
    case 'note-click': {
      const value = (message.value as { noteId?: unknown }) ?? {};
      return typeof value.noteId === 'string' ? { type: 'note-click', noteId: value.noteId } : null;
    }
    case 'annotation-click': {
      const value = (message.value as { annotationId?: unknown }) ?? {};
      return typeof value.annotationId === 'string'
        ? { type: 'annotation-click', annotationId: value.annotationId }
        : null;
    }
    case 'note-menu': {
      const value =
        (message.value as {
          noteId?: unknown;
          noteType?: unknown;
          left?: unknown;
          top?: unknown;
          bottom?: unknown;
        }) ?? {};
      if (typeof value.noteId !== 'string') {
        return null;
      }
      return {
        type: 'note-menu',
        value: {
          noteId: value.noteId,
          noteType: String(value.noteType ?? 'quote') as NoteType,
          left: Number(value.left) || 0,
          top: Number(value.top) || 0,
          bottom: Number(value.bottom) || 0,
        },
      };
    }
    case 'note-menu-close':
      return { type: 'note-menu-close' };
    case 'note-edit-end':
      return { type: 'note-edit-end' };
    case 'footnote-close':
      return { type: 'footnote-close' };
    case 'contents': {
      const value = Array.isArray(message.value) ? message.value : [];
      return {
        type: 'contents',
        value: value.map((item) => {
          const chapter = (item ?? {}) as { index?: unknown; title?: unknown };
          return { index: Number(chapter.index) || 0, title: String(chapter.title ?? '') };
        }),
      };
    }
    case 'footnote': {
      const value =
        (message.value as {
          html?: unknown;
          anchor?: unknown;
          left?: unknown;
          top?: unknown;
          bottom?: unknown;
        }) ?? {};
      return {
        type: 'footnote',
        value: {
          html: String(value.html ?? ''),
          anchor: String(value.anchor ?? ''),
          left: Number(value.left) || 0,
          top: Number(value.top) || 0,
          bottom: Number(value.bottom) || 0,
        },
      };
    }
    case 'place-note': {
      const value =
        (message.value as { noteId?: unknown; anchor?: QuoteAnchor; geometry?: unknown }) ?? {};
      if (typeof value.noteId !== 'string' || !value.anchor) {
        return null;
      }
      return {
        type: 'place-note',
        noteId: value.noteId,
        anchor: value.anchor,
        geometry: value.geometry === undefined ? undefined : String(value.geometry),
      };
    }
    case 'error':
      return {
        type: 'error',
        message: String(message.message ?? t('app.reader.failedGeneric')),
      };
    case 'open-external':
      return { type: 'open-external' };
    case 'open-link': {
      const href = String((message.value as { href?: unknown } | null)?.href ?? '').trim();
      return href ? { type: 'open-link', href } : null;
    }
    case 'hotkey': {
      const actionId = String((message.value as { id?: unknown } | null)?.id ?? '').trim();
      return actionId ? { type: 'hotkey', actionId } : null;
    }
    case 'search': {
      const value =
        (message.value as {
          query?: unknown;
          total?: unknown;
          index?: unknown;
          truncated?: unknown;
          hits?: unknown;
          places?: unknown;
        }) ?? {};
      const total = Number(value.total);
      if (!Number.isFinite(total) || total < 0) {
        return null;
      }
      const index = value.index === null ? null : Number(value.index);
      return {
        type: 'search',
        value: {
          query: String(value.query ?? ''),
          total: Math.trunc(total),
          index: index !== null && Number.isFinite(index) ? Math.trunc(index) : null,
          truncated: value.truncated === true,
          hits: normalizeSearchPreviews(value.hits),
          places: normalizeSearchPlaces(value.places),
        },
      };
    }
    case 'bookmarks':
      return { type: 'bookmarks', value: normalizeBookmarks(message.value) };
    case 'thumbs': {
      const items = Array.isArray(message.value) ? message.value : [];
      const thumbnails = items
        .map((item) => {
          const record = (item ?? {}) as Record<string, unknown>;
          const page = Number(record.page);
          const dataUrl = String(record.dataUrl ?? '');
          if (!Number.isFinite(page) || page < 1 || !dataUrl.startsWith('data:image/')) {
            return null;
          }
          return {
            page: Math.trunc(page),
            dataUrl,
            width: Math.max(0, Number(record.width) || 0),
            height: Math.max(0, Number(record.height) || 0),
          };
        })
        .filter((item): item is ProjectThumbnail => item !== null);
      return { type: 'thumbs', value: thumbnails };
    }
    case 'file-annotations':
      return { type: 'file-annotations', value: parseFileAnnotationBatch(message.value) };
    default:
      return null;
  }
}
