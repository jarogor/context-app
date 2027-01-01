import { t } from '@context/i18n';

export interface KeyCombo {
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

const KEY_ALIASES: Record<string, string> = {
  escape: 'Escape',
  esc: 'Escape',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  space: 'Space',
  spacebar: 'Space',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  up: 'ArrowUp',
  arrowup: 'ArrowUp',
  down: 'ArrowDown',
  arrowdown: 'ArrowDown',
  left: 'ArrowLeft',
  arrowleft: 'ArrowLeft',
  right: 'ArrowRight',
  arrowright: 'ArrowRight',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  plus: 'Equal',
  equal: 'Equal',
  minus: 'Minus',
  comma: 'Comma',
  period: 'Period',
  dot: 'Period',
  slash: 'Slash',
  backslash: 'Backslash',
  semicolon: 'Semicolon',
  quote: 'Quote',
  apostrophe: 'Quote',
  bracketleft: 'BracketLeft',
  bracketright: 'BracketRight',
  backquote: 'Backquote',
  grave: 'Backquote',
  numpadadd: 'NumpadAdd',
  numpadsubtract: 'NumpadSubtract',
};

const PHYSICAL_CODES = new Set([
  'Escape',
  'Enter',
  'Tab',
  'Space',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Backspace',
  'Delete',
  'Insert',
  'Equal',
  'Minus',
  'Comma',
  'Period',
  'Slash',
  'Backslash',
  'Semicolon',
  'Quote',
  'BracketLeft',
  'BracketRight',
  'Backquote',
  'NumpadAdd',
  'NumpadSubtract',
]);

export function normalizeKeyName(value: string): string {
  const text = value.trim();
  if (text.length === 0) {
    throw new Error('пустое имя клавиши комбинации');
  }
  if (/^Key[A-Z]$/i.test(text)) {
    return `Key${text.slice(-1).toUpperCase()}`;
  }
  if (/^Digit[0-9]$/i.test(text)) {
    return `Digit${text.slice(-1)}`;
  }
  if (text.length === 1) {
    if (/[a-z]/i.test(text)) {
      return `Key${text.toUpperCase()}`;
    }
    if (/[0-9]/.test(text)) {
      return `Digit${text}`;
    }
    const symbol = SYMBOL_CODES[text];
    if (symbol) {
      return symbol;
    }
    throw new Error(`неизвестная клавиша комбинации: ${text}`);
  }
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(text)) {
    return text.toUpperCase();
  }
  const alias = KEY_ALIASES[text.toLowerCase()];
  if (alias) {
    return alias;
  }
  if (PHYSICAL_CODES.has(text)) {
    return text;
  }
  throw new Error(`неизвестная клавиша комбинации: ${text}`);
}

const SYMBOL_CODES: Record<string, string> = {
  '=': 'Equal',
  '-': 'Minus',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  '\\': 'Backslash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '`': 'Backquote',
  ' ': 'Space',
};

export function parseCombo(text: string): KeyCombo {
  const segments = text
    .split('+')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
  if (segments.length === 0) {
    throw new Error(`пустая комбинация клавиш: ${JSON.stringify(text)}`);
  }
  const combo: KeyCombo = { code: '', ctrl: false, alt: false, shift: false, meta: false };
  for (const segment of segments.slice(0, -1)) {
    switch (segment.toLowerCase()) {
      case 'ctrl':
      case 'control':
        combo.ctrl = true;
        break;
      case 'alt':
      case 'option':
        combo.alt = true;
        break;
      case 'shift':
        combo.shift = true;
        break;
      case 'meta':
      case 'cmd':
      case 'command':
      case 'win':
        combo.meta = true;
        break;
      default:
        throw new Error(`неизвестный модификатор комбинации клавиш: ${segment}`);
    }
  }
  combo.code = normalizeKeyName(segments[segments.length - 1]);
  return combo;
}

export function comboId(combo: KeyCombo): string {
  const parts: string[] = [];
  if (combo.ctrl) {
    parts.push('Ctrl');
  }
  if (combo.alt) {
    parts.push('Alt');
  }
  if (combo.shift) {
    parts.push('Shift');
  }
  if (combo.meta) {
    parts.push('Meta');
  }
  parts.push(combo.code);
  return parts.join('+');
}

export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export function eventKeyCode(event: Pick<KeyEventLike, 'key' | 'code'>): string {
  const code = (event.code ?? '').trim();
  if (code) {
    return code;
  }
  try {
    return normalizeKeyName(event.key);
  } catch {
    return event.key;
  }
}

export function comboOfEvent(event: KeyEventLike): KeyCombo {
  return {
    code: eventKeyCode(event),
    ctrl: event.ctrlKey,
    alt: event.altKey,
    shift: event.shiftKey,
    meta: event.metaKey,
  };
}

export function formatCombo(combo: KeyCombo): string {
  const parts: string[] = [];
  if (combo.ctrl) {
    parts.push('Ctrl');
  }
  if (combo.alt) {
    parts.push('Alt');
  }
  if (combo.shift) {
    parts.push('Shift');
  }
  if (combo.meta) {
    parts.push('Meta');
  }
  parts.push(displayKey(combo.code));
  return parts.join('+');
}

function displayKey(code: string): string {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) {
    return letter[1];
  }
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) {
    return digit[1];
  }
  switch (code) {
    case 'Space':
      return t('app.hotkey.space');
    case 'Equal':
      return '=';
    case 'Minus':
      return '-';
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'Backslash':
      return '\\';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Backquote':
      return '`';
    case 'NumpadAdd':
      return 'Numpad +';
    case 'NumpadSubtract':
      return 'Numpad -';
    case 'PageUp':
      return 'Page Up';
    case 'PageDown':
      return 'Page Down';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    default:
      return code;
  }
}

export interface ComboDescriptor {
  id: string;
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

const NATIVE_SCROLL_CODES = new Set(['PageUp', 'PageDown', 'Home', 'End', 'Space']);

export function isNativeScrollCombo(combo: KeyCombo): boolean {
  return (
    NATIVE_SCROLL_CODES.has(combo.code) && !combo.ctrl && !combo.alt && !combo.meta && !combo.shift
  );
}

export function isTextInputTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== 'string') {
    return false;
  }
  const editable = element.getAttribute('contenteditable');
  if (element.isContentEditable || (editable !== null && editable !== 'false')) {
    return true;
  }
  return /^(input|textarea|select)$/i.test(element.tagName);
}

export function isOwnScrollTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.closest !== 'function') {
    return false;
  }
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) {
      return false;
    }
    const overflow = typeof getComputedStyle === 'function' ? getComputedStyle(node).overflowY : '';
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) {
      return true;
    }
  }
  return false;
}

export function comboDescriptor(id: string, combo: KeyCombo): ComboDescriptor {
  return {
    id,
    code: combo.code,
    ctrl: combo.ctrl,
    alt: combo.alt,
    shift: combo.shift,
    meta: combo.meta,
  };
}
