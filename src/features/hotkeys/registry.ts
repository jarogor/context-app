import { HOTKEY_ACTIONS, type HotkeyAction } from './actions';
import { comboId, formatCombo, parseCombo, type KeyCombo } from './key-combo';

export interface HotkeyBinding {
  id: string;
  combo: KeyCombo;
  action: HotkeyAction;
}

export interface HotkeyRegistry {
  bindings: readonly HotkeyBinding[];
  byId: ReadonlyMap<string, HotkeyBinding>;
}

export type HotkeyOverrides = Readonly<Record<string, readonly string[]>>;

export function createHotkeyRegistry(
  actions: readonly HotkeyAction[] = HOTKEY_ACTIONS,
  overrides: HotkeyOverrides = {},
): HotkeyRegistry {
  const actionsById = new Map<string, HotkeyAction>();
  for (const action of actions) {
    if (actionsById.has(action.id)) {
      throw new Error(`повторяющийся идентификатор действия комбинаций клавиш: ${action.id}`);
    }
    actionsById.set(action.id, action);
  }
  for (const id of Object.keys(overrides)) {
    if (!actionsById.has(id)) {
      throw new Error(`переопределение привязки для неизвестного действия: ${id}`);
    }
  }
  const bindings: HotkeyBinding[] = [];
  const byId = new Map<string, HotkeyBinding>();
  for (const action of actions) {
    const texts = overrides[action.id] ?? action.bindings;
    if (texts.length === 0) {
      throw new Error(`действие комбинаций клавиш без привязки: ${action.id}`);
    }
    for (const text of texts) {
      const combo = parseCombo(text);
      const id = comboId(combo);
      const existing = byId.get(id);
      if (existing) {
        throw new Error(
          `комбинация ${formatCombo(combo)} назначена двум действиям: ${existing.action.id} и ${action.id}`,
        );
      }
      const binding: HotkeyBinding = { id, combo, action };
      byId.set(id, binding);
      bindings.push(binding);
    }
  }
  return { bindings, byId };
}

export const HOTKEYS: HotkeyRegistry = createHotkeyRegistry();

export function findHotkey(
  combo: KeyCombo,
  registry: HotkeyRegistry = HOTKEYS,
): HotkeyBinding | null {
  return registry.byId.get(comboId(combo)) ?? null;
}

export function hotkeyLabel(actionId: string, registry: HotkeyRegistry = HOTKEYS): string {
  return registry.bindings
    .filter((binding) => binding.action.id === actionId)
    .map((binding) => formatCombo(binding.combo))
    .join(', ');
}

export function hotkeyHint(actionId: string, title: string): string {
  const label = hotkeyLabel(actionId);
  return label ? `${title} (${label})` : title;
}
