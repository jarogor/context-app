
export const PROJECT_CHANNEL = 'context-project';

export interface ReaderThemeInput {
  id?: string;
  tokens?: Record<string, string | number>;
  notes?: Record<string, string>;
  solid?: Record<string, string>;
  font?: string;
  fontId?: string;
}

export interface ViewerNote {
  id: string;
  type?: string;
  anchor?: string;
  quote?: string;
  color?: string;
  page?: number | null;
  text?: string;
  shape?: string;
  geometry?: string;
}

export interface ViewerTool {
  type: string;
  shape: string;
  color: string;
}

export interface ViewerBinding {
  id: string;
  code?: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
  combo?: string;
}

export type IncomingMessage =
  | { type: 'open'; data: string; title: string; position: number; zoom: number }
  | { type: 'zoom'; value: number }
  | { type: 'goto'; value: { noteId?: string; anchor?: string; page?: number; chapter?: number } }
  | { type: 'note-menu-action'; value: { noteId: string; action: string } }
  | { type: 'notes'; value: ViewerNote[] }
  | { type: 'tool'; value: ViewerTool }
  | { type: 'reader-theme'; value: ReaderThemeInput }
  | { type: 'reader-locale'; value: string }
  | { type: 'show' }
  | { type: 'clear-selection' }
  | { type: 'footnote-close' }
  | { type: 'search'; value: { query: string; caseSensitive?: boolean; wholeWord?: boolean } }
  | { type: 'search-step'; value: { delta: number } }
  | { type: 'search-goto'; value: { index: number } }
  | { type: 'hotkey-bindings'; value: ViewerBinding[] }
  | { type: 'command'; value: { id: string } };

export function post(message: Record<string, unknown>): void {
  parent.postMessage({ channel: PROJECT_CHANNEL, ...message }, '*');
}

export function parseIncoming(data: unknown): IncomingMessage | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const message = data as { channel?: unknown; type?: unknown };
  if (message.channel !== PROJECT_CHANNEL || typeof message.type !== 'string') {
    return null;
  }
  const raw = data as Record<string, unknown>;
  switch (message.type) {
    case 'open':
      return {
        type: 'open',
        data: String(raw.data ?? ''),
        title: String(raw.title ?? ''),
        position: Number(raw.position) || 0,
        zoom: Number(raw.zoom) || 100,
      };
    case 'zoom':
      return { type: 'zoom', value: Number(raw.value) || 100 };
    case 'goto': {
      const value = (raw.value ?? {}) as {
        noteId?: unknown;
        anchor?: unknown;
        page?: unknown;
        chapter?: unknown;
      };
      return {
        type: 'goto',
        value: {
          noteId: typeof value.noteId === 'string' ? value.noteId : undefined,
          anchor: typeof value.anchor === 'string' ? value.anchor : undefined,
          page: typeof value.page === 'number' ? value.page : undefined,
          chapter: typeof value.chapter === 'number' ? value.chapter : undefined,
        },
      };
    }
    case 'note-menu-action': {
      const value = (raw.value ?? {}) as { noteId?: unknown; action?: unknown };
      return {
        type: 'note-menu-action',
        value: { noteId: String(value.noteId ?? ''), action: String(value.action ?? '') },
      };
    }
    case 'notes':
      return { type: 'notes', value: Array.isArray(raw.value) ? (raw.value as ViewerNote[]) : [] };
    case 'tool': {
      const value = (raw.value ?? {}) as Record<string, unknown>;
      return {
        type: 'tool',
        value: {
          type: String(value.type ?? 'quote'),
          shape: String(value.shape ?? 'line'),
          color: String(value.color ?? 'yellow'),
        },
      };
    }
    case 'reader-theme':
      return { type: 'reader-theme', value: (raw.value ?? {}) as ReaderThemeInput };
    case 'reader-locale':
      return { type: 'reader-locale', value: String(raw.value ?? 'ru') };
    case 'show':
      return { type: 'show' };
    case 'clear-selection':
      return { type: 'clear-selection' };
    case 'footnote-close':
      return { type: 'footnote-close' };
    case 'search': {
      const value = (raw.value ?? {}) as {
        query?: unknown;
        caseSensitive?: unknown;
        wholeWord?: unknown;
      };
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
      const value = (raw.value ?? {}) as { delta?: unknown };
      return { type: 'search-step', value: { delta: Number(value.delta) || 1 } };
    }
    case 'search-goto': {
      const value = (raw.value ?? {}) as { index?: unknown };
      const index = Number(value.index);
      return Number.isFinite(index)
        ? { type: 'search-goto', value: { index: Math.trunc(index) } }
        : { type: 'search-goto', value: { index: 0 } };
    }
    case 'hotkey-bindings':
      return {
        type: 'hotkey-bindings',
        value: Array.isArray(raw.value) ? (raw.value as ViewerBinding[]) : [],
      };
    case 'command': {
      const value = (raw.value ?? {}) as { id?: unknown };
      return { type: 'command', value: { id: String(value.id ?? '') } };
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

export function decodeText(value: string): string {
  return new TextDecoder('utf-8').decode(decodeBase64(value));
}
