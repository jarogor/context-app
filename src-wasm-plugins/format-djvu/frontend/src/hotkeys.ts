
export const CHANNEL = 'context-project';

export const BINDINGS_TYPE = 'hotkey-bindings';

export const COMMAND_TYPE = 'command';

export const HOTKEY_TYPE = 'hotkey';

export interface ViewerBinding {
  id: string;
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

export interface BindingsMessage {
  type: typeof BINDINGS_TYPE;
  value: ViewerBinding[];
}

export interface CommandMessage {
  type: typeof COMMAND_TYPE;
  value: {
    id?: string;
  };
}

export function postHotkey(id: string): void {
  parent.postMessage({ channel: CHANNEL, type: HOTKEY_TYPE, value: { id } }, '*');
}

export function isTextEntry(target: EventTarget | null): boolean {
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

export function matchBinding(
  bindings: readonly ViewerBinding[],
  event: KeyboardEvent,
): ViewerBinding | null {
  const code = event.code ?? '';
  if (!code) {
    return null;
  }
  for (const binding of bindings) {
    if (
      binding.code === code &&
      binding.ctrl === event.ctrlKey &&
      binding.alt === event.altKey &&
      binding.shift === event.shiftKey &&
      binding.meta === event.metaKey
    ) {
      return binding;
    }
  }
  return null;
}
