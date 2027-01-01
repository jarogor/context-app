import { invokeCommand } from '../../shared/app-bridge';
import { INTERFACE_SETTINGS_SECTION } from './theme';

export type InterfaceMode = 'auto' | 'tablet' | 'desktop';

export type ResolvedInterfaceMode = 'tablet' | 'desktop';

export const INTERFACE_MODE_SETTING_KEY = 'interface.mode';

export const INTERFACE_SCALE_SETTING_KEY = 'interface.scale';

export const DEFAULT_INTERFACE_MODE: InterfaceMode = 'auto';

export const DEFAULT_INTERFACE_SCALE = 100;

export const INTERFACE_SCALE_STEPS = [70, 80, 90, 100, 110, 125, 150, 175, 200] as const;

export function normalizeInterfaceMode(value: unknown): InterfaceMode {
  return value === 'tablet' || value === 'desktop' ? value : DEFAULT_INTERFACE_MODE;
}

export function normalizeInterfaceScale(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(parsed)) {
    return DEFAULT_INTERFACE_SCALE;
  }
  return INTERFACE_SCALE_STEPS.reduce((nearest, step) =>
    Math.abs(step - parsed) < Math.abs(nearest - parsed) ? step : nearest,
  );
}

export function interfaceScaleFactor(percent: number): number {
  return normalizeInterfaceScale(percent) / 100;
}

export async function loadInterfaceMode(): Promise<InterfaceMode> {
  const value = await invokeCommand('interface_mode', {});
  return normalizeInterfaceMode(value);
}

export async function loadInterfaceScale(): Promise<number> {
  const value = await invokeCommand('interface_scale', {});
  return normalizeInterfaceScale(value);
}

export function interfaceModeFromSettingsEvent(payload: unknown): InterfaceMode | null {
  const values = settingsValues(payload);
  if (!values) {
    return null;
  }
  const value = values[INTERFACE_MODE_SETTING_KEY];
  return value === undefined ? null : normalizeInterfaceMode(value);
}

export function interfaceScaleFromSettingsEvent(payload: unknown): number | null {
  const values = settingsValues(payload);
  if (!values) {
    return null;
  }
  const value = values[INTERFACE_SCALE_SETTING_KEY];
  return value === undefined ? null : normalizeInterfaceScale(value);
}

function settingsValues(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const event = payload as { section?: unknown; values?: Record<string, unknown> };
  if (event.section !== INTERFACE_SETTINGS_SECTION) {
    return null;
  }
  return event.values ?? null;
}

export function applyInterfaceMode(
  mode: ResolvedInterfaceMode,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.uiMode = mode;
}

export function applyInterfaceScale(
  percent: number,
  root: HTMLElement = document.documentElement,
): void {
  root.style.setProperty('--ui-scale', String(interfaceScaleFactor(percent)));
}
