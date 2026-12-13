/** Протокол обмена с приложением и разбор входящих сообщений.
 *
 * Канал `context-project`: модуль сообщает приложению о готовности, позиции,
 * выделении и заметках, а от приложения принимает книгу, масштаб, инструмент,
 * тему и команды. Разбор входящих сообщений живёт здесь и не зависит от
 * остальных модулей: приложение присылает opaque-данные.
 */
import type { ViewerAnnotation } from './annotations';
import type { ViewerNote, ViewerTool } from './types';
import type { BindingsMessage, CommandMessage } from './hotkeys';

/** Канал сообщений между областью содержимого и модулем рисования. */
export const CHANNEL = 'context-project';

/** Отправка сообщения приложению. */
export function post(message: Record<string, unknown> & { type: string }): void {
  parent.postMessage({ channel: CHANNEL, ...message }, '*');
}

/** Команда «открыть книгу». */
export interface OpenMessage {
  /** Тип сообщения. */
  type: 'open';
  /** Книга в base64. */
  data: string;
  /** Начальная позиция чтения в процентах. */
  position: number;
  /** Начальный масштаб в процентах. */
  zoom: number;
}

/** Команда «задать масштаб». */
export interface ZoomMessage {
  /** Тип сообщения. */
  type: 'zoom';
  /** Масштаб в процентах. */
  value: number;
}

/** Команда «перейти к странице или заметке». */
export interface GotoMessage {
  /** Тип сообщения. */
  type: 'goto';
  /** Параметры перехода. */
  value: {
    /** Номер страницы. */
    page?: number;
    /** Непрозрачный якорь заметки (JSON). */
    anchor?: string;
    /** Идентификатор заметки. */
    noteId?: string;
  };
}

/** Команда меню заметки: перемещение или правка границ. */
export interface NoteMenuActionMessage {
  /** Тип сообщения. */
  type: 'note-menu-action';
  /** Параметры команды. */
  value: {
    /** Идентификатор заметки. */
    noteId?: string;
    /** Действие: перемещение или правка границ. */
    action?: string;
  };
}

/** Список заметок книги. */
export interface NotesMessage {
  /** Тип сообщения. */
  type: 'notes';
  /** Заметки книги. */
  value: ViewerNote[];
}

/** Активный инструмент создания заметок. */
export interface ToolMessage {
  /** Тип сообщения. */
  type: 'tool';
  /** Нормализованный инструмент. */
  value: ViewerTool;
}

/** Тема области чтения. */
export interface ReaderThemeMessage {  /** Тип сообщения. */
  type: 'reader-theme';
  /** Значение темы (сторона, токены, тона заметок, цвета страницы). */
  value: ReaderThemeValue | null;
}

/** Значение темы области чтения. */
export interface ReaderThemeValue {
  /** Сторона темы. */
  id?: string;
  /** Токены области чтения. */
  tokens?: Record<string, unknown>;
  /** Мягкие тона заметок. */
  notes?: Record<string, string>;
  /** Цвета перекраски страницы. */
  page?: { paper?: string; ink?: string };
}

/** Сигнал возврата видимости области чтения. */
export interface ShowMessage {
  /** Тип сообщения. */
  type: 'show';
}

/** Запрос поиска по содержимому книги. */
export interface SearchMessage {
  /** Тип сообщения. */
  type: 'search';
  /** Параметры поиска. */
  value: {
    /** Запрос поиска; пустой запрос снимает результат. */
    query?: string;
    /** Учитывать регистр букв. */
    caseSensitive?: boolean;
    /** Искать слово целиком. */
    wholeWord?: boolean;
  };
}

/** Переход к вхождению поиска по номеру. */
export interface SearchGotoMessage {
  /** Тип сообщения. */
  type: 'search-goto';
  /** Параметры перехода. */
  value: {
    /** Номер вхождения в порядке чтения. */
    index?: number;
  };
}

/** Переход к соседнему вхождению поиска. */
export interface SearchStepMessage {
  /** Тип сообщения. */
  type: 'search-step';
  /** Параметры перехода. */
  value: {
    /** Направление: `1` — следующее вхождение, `-1` — предыдущее. */
    delta?: number;
  };
}

/** Язык интерфейса, выбранный в приложении. */
export interface LocaleMessage {
  /** Тип сообщения. */
  type: 'reader-locale';
  /** Код языка: `ru` или `en`. */
  value: string;
}

/** Запрос миниатюр страниц. */
export interface ThumbsRequestMessage {
  /** Тип сообщения. */
  type: 'thumbs';
  /** Параметры запроса. */
  value: {
    /** Номера страниц (1-based), для которых нужны миниатюры. */
    pages?: number[];
    /** Желаемая ширина миниатюры в пикселях. */
    width?: number;
  };
}

/** Запрос анализа встроенных в файл пометок. */
export interface AnnotateMessage {
  /** Тип сообщения. */
  type: 'annotate';
}

/** Остановка анализа встроенных пометок. */
export interface AnnotateStopMessage {
  /** Тип сообщения. */
  type: 'annotate-stop';
}

/** Показ встроенных пометок на страницах. */
export interface ShowAnnotationsMessage {
  /** Тип сообщения. */
  type: 'show-annotations';
  /** Параметры показа. */
  value: {
    /** Идентификаторы пометок; пустой список снимает показ. */
    ids?: string[];
    /**
     * Сами пометки из панели свойств.
     *
     * Панель помнит найденное между запусками и читает из кэша, а модуль
     * рисования знает только разобранное в этом сеансе: без этих данных показ
     * после открытия книги с кэшем не рисовался бы.
     */
    annotations?: ViewerAnnotation[];
  };
}

/** Сброс кэша превью страниц: картинки будут нарисованы заново. */
export interface ThumbsResetMessage {
  /** Тип сообщения. */
  type: 'thumbs-reset';
}

/** Разобранное входящее сообщение. */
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

/** Нормализация инструмента создания заметок значениями по умолчанию. */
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

/**
 * Разбор входящего сообщения.
 *
 * Сообщение чужого канала или неизвестного типа даёт `null`. Известные типы
 * приводятся к строгой форме; инструмент нормализуется значениями по умолчанию.
 */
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

/** Декодирование base64 в байты книги. */
export function decodeBase64(value: string): Uint8Array {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
