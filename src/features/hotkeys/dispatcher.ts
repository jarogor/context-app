import { HOTKEY_ACTIONS_BY_ID, type HotkeyScope } from './actions';
import {
  comboDescriptor,
  comboOfEvent,
  isNativeScrollCombo,
  isOwnScrollTarget,
  isTextInputTarget,
  type ComboDescriptor,
  type KeyCombo,
} from './key-combo';
import {
  createHotkeyRegistry,
  findHotkey,
  type HotkeyBinding,
  type HotkeyOverrides,
  type HotkeyRegistry,
} from './registry';

export const DISMISS_ACTION_ID = 'app.dismiss';

export type HotkeyHandler = (event: KeyboardEvent) => boolean | void;

interface EnabledAction {
  binding: HotkeyBinding;
  handler: HotkeyHandler;
}

export interface HotkeyDispatcher {
  register: (scope: HotkeyScope, handlers: Readonly<Record<string, HotkeyHandler>>) => () => void;
  handle: (event: KeyboardEvent) => boolean;
  handleViewer: (combo: KeyCombo) => boolean;
  handleViewerAction: (actionId: string) => boolean;
  viewerBindings: () => ComboDescriptor[];
  setModalOpen: (open: boolean) => void;
}

export function createHotkeyDispatcher(overrides: HotkeyOverrides = {}): HotkeyDispatcher {
  const registry: HotkeyRegistry = createHotkeyRegistry(undefined, overrides);
  const enabled = new Map<string, EnabledAction>();
  let modalOpen = false;

  function scopeAvailable(scope: HotkeyScope): boolean {
    for (const entry of enabled.values()) {
      if (entry.binding.action.scope === scope) {
        return true;
      }
    }
    return false;
  }

  function enabledAction(binding: HotkeyBinding): EnabledAction | null {
    const entry = enabled.get(binding.action.id);
    if (!entry || !scopeAvailable(binding.action.scope)) {
      return null;
    }
    return entry;
  }

  function allowedInTextInput(binding: HotkeyBinding, combo: KeyCombo): boolean {
    if (binding.action.allowInTextInput) {
      return true;
    }
    return combo.ctrl || combo.alt || combo.meta;
  }

  function execute(binding: HotkeyBinding, event: KeyboardEvent): boolean {
    const entry = enabledAction(binding);
    if (!entry) {
      return false;
    }
    if (modalOpen && binding.action.id !== DISMISS_ACTION_ID) {
      return false;
    }
    if (entry.handler(event) === false) {
      return false;
    }
    event.preventDefault();
    return true;
  }

  return {
    register(scope, handlers) {
      const registered: Array<{ id: string; handler: HotkeyHandler }> = [];
      for (const [id, handler] of Object.entries(handlers)) {
        const action = HOTKEY_ACTIONS_BY_ID.get(id);
        if (!action) {
          throw new Error(`обработчик неизвестного действия комбинаций клавиш: ${id}`);
        }
        if (action.scope !== scope) {
          throw new Error(
            `действие ${id} принадлежит области ${action.scope}, а зарегистрировано в ${scope}`,
          );
        }
        const binding = registry.bindings.find((item) => item.action.id === id);
        if (!binding) {
          throw new Error(`у действия ${id} нет привязки`);
        }
        enabled.set(id, { binding, handler });
        registered.push({ id, handler });
      }
      return () => {
        for (const item of registered) {
          const current = enabled.get(item.id);
          if (current?.handler === item.handler) {
            enabled.delete(item.id);
          }
        }
      };
    },

    handle(event) {
      if (event.defaultPrevented) {
        return false;
      }
      const combo = comboOfEvent(event);
      const binding = findHotkey(combo, registry);
      if (!binding) {
        return false;
      }
      if (isTextInputTarget(event.target) && !allowedInTextInput(binding, combo)) {
        return false;
      }
      if (isNativeScrollCombo(combo) && isOwnScrollTarget(event.target)) {
        return false;
      }
      return execute(binding, event);
    },

    handleViewer(combo) {
      const binding = findHotkey(combo, registry);
      if (!binding) {
        return false;
      }
      return execute(binding, new KeyboardEvent('keydown'));
    },

    handleViewerAction(actionId) {
      const entry = enabled.get(actionId);
      if (!entry) {
        return false;
      }
      return execute(entry.binding, new KeyboardEvent('keydown'));
    },

    viewerBindings() {
      return registry.bindings.map((binding) => comboDescriptor(binding.action.id, binding.combo));
    },

    setModalOpen(open) {
      modalOpen = open;
    },
  };
}
