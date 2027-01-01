import type { ViewerAnnotation } from './annotations';
import type { ViewerNote, ViewerTool } from './types';
import type { BindingsMessage, CommandMessage } from './hotkeys';

export const CHANNEL = 'context-project';

export function post(message: Record<string, unknown> & { type: string }): void {
  parent.postMessage({ channel: CHANNEL, ...message }, '*');
}

export interface OpenMessage {
  type: 'open';
  data: string;
  position: number;
  zoom: number;
}

export interface ZoomMessage {
  type: 'zoom';
  value: number;
}

export interface GotoMessage {
  type: 'goto';
  value: {
    page?: number;
    anchor?: string;
    noteId?: string;
  };
}

export interface NoteMenuActionMessage {
  type: 'note-menu-action';
  value: {
    noteId?: string;
    action?: string;
  };
}

export interface NotesMessage {
  type: 'notes';
  value: ViewerNote[];
}

export interface ToolMessage {
  type: 'tool';
  value: ViewerTool;
}

export interface ReaderThemeMessage {  
  type: 'reader-theme';
  value: ReaderThemeValue | null;
}

export interface ReaderThemeValue {
  id?: string;
  tokens?: Record<string, unknown>;
  notes?: Record<string, string>;
  page?: { paper?: string; ink?: string };
}

export interface ShowMessage {
  type: 'show';
}

export interface SearchMessage {
  type: 'search';
  value: {
    query?: string;
    caseSensitive?: boolean;
    wholeWord?: boolean;
  };
}

export interface SearchGotoMessage {
  type: 'search-goto';
  value: {
    index?: number;
  };
}

export interface SearchStepMessage {
  type: 'search-step';
  value: {
    delta?: number;
  };
}

export interface LocaleMessage {
  type: 'reader-locale';
  value: string;
}

export interface ThumbsRequestMessage {
  type: 'thumbs';
  value: {
    pages?: number[];
    width?: number;
  };
}

export interface AnnotateMessage {
  type: 'annotate';
}

export interface AnnotateStopMessage {
  type: 'annotate-stop';
}

export interface ShowAnnotationsMessage {
  type: 'show-annotations';
  value: {
    ids?: string[];
    annotations?: ViewerAnnotation[];
  };
}

export interface ThumbsResetMessage {
  type: 'thumbs-reset';
}

export type IncomingMessage =
  | OpenMessage
  | ZoomMessage
  | GotoMessage
  | NoteMenuActionMessage
  | NotesMessage
  | ToolMessage
  | ReaderThemeMessage
  | ShowMessage
  | SearchMessage
  | SearchGotoMessage
  | SearchStepMessage
  | BindingsMessage
  | CommandMessage
  | LocaleMessage
  | ThumbsRequestMessage
  | ThumbsResetMessage
  | AnnotateMessage
  | AnnotateStopMessage
  | ShowAnnotationsMessage;

export function normalizeTool(value: unknown): ViewerTool {
  const source = (value && typeof value === 'object' ? value : {}) as {
    type?: unknown;
    shape?: unknown;
    color?: unknown;
  };
  return {
    type: (source.type as ViewerTool['type']) || 'quote',
    shape: (source.shape as ViewerTool['shape']) || 'line',
    color: typeof source.color === 'string' ? source.color : 'yellow',
  };
}

export function parseIncoming(data: unknown): IncomingMessage | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const message = data as { channel?: unknown; type?: unknown; value?: unknown };
  if (message.channel !== CHANNEL || typeof message.type !== 'string') {
    return null;
  }
  const raw = data as Record<string, unknown>;
  switch (message.type) {
    case 'open':
      return {
        type: 'open',
        data: String(raw.data ?? ''),
        position: Number(raw.position) || 0,
        zoom: Number(raw.zoom) || 100,
      };
    case 'zoom':
      return { type: 'zoom', value: Number(raw.value) || 100 };
    case 'goto': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as GotoMessage['value'];
      return { type: 'goto', value };
    }
    case 'note-menu-action': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as NoteMenuActionMessage['value'];
      return { type: 'note-menu-action', value };
    }
    case 'notes':
      return { type: 'notes', value: Array.isArray(raw.value) ? (raw.value as ViewerNote[]) : [] };
    case 'tool':
      return { type: 'tool', value: normalizeTool(raw.value) };
    case 'reader-theme':
      return {
        type: 'reader-theme',
        value: (raw.value && typeof raw.value === 'object' ? raw.value : null) as ReaderThemeValue | null,
      };
    case 'show':
      return { type: 'show' };
    case 'search': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as SearchMessage['value'];
      return {
        type: 'search',
        value: {
          query: String(value.query ?? ''),
          caseSensitive: value.caseSensitive === true,
          wholeWord: value.wholeWord === true,
        },
      };
    }
    case 'search-step': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as SearchStepMessage['value'];
      return { type: 'search-step', value: { delta: Number(value.delta) || 1 } };
    }
    case 'search-goto': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as SearchGotoMessage['value'];
      const index = Number(value.index);
      return {
        type: 'search-goto',
        value: { index: Number.isFinite(index) ? Math.trunc(index) : 0 },
      };
    }
    case 'hotkey-bindings':
      return {
        type: 'hotkey-bindings',
        value: Array.isArray(raw.value) ? (raw.value as BindingsMessage['value']) : [],
      };
    case 'command': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as CommandMessage['value'];
      return { type: 'command', value: { id: typeof value.id === 'string' ? value.id : '' } };
    }
    case 'reader-locale':
      return { type: 'reader-locale', value: String(raw.value ?? 'ru') };
    case 'thumbs': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as {
        pages?: unknown;
        width?: unknown;
      };
      const pages = Array.isArray(value.pages)
        ? value.pages.map(Number).filter((page) => Number.isFinite(page) && page >= 1)
        : [];
      return {
        type: 'thumbs',
        value: { pages, width: Math.max(16, Math.min(400, Number(value.width) || 96)) },
      };
    }
    case 'thumbs-reset':
      return { type: 'thumbs-reset' };
    case 'annotate':
      return { type: 'annotate' };
    case 'annotate-stop':
      return { type: 'annotate-stop' };
    case 'show-annotations': {
      const value = (raw.value && typeof raw.value === 'object' ? raw.value : {}) as {
        ids?: unknown;
        annotations?: unknown;
      };
      return {
        type: 'show-annotations',
        value: {
          ids: Array.isArray(value.ids) ? value.ids.map(String).filter(Boolean) : [],
          annotations: Array.isArray(value.annotations)
            ? (value.annotations as ViewerAnnotation[])
            : [],
        },
      };
    }
    default:
      return null;
  }
}

export function decodeBase64(value: string): Uint8Array {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
