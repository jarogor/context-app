import type { InterfaceMode, ResolvedInterfaceMode } from '../features/appearance/interface-mode';

export const PHONE_MAX_WIDTH = '(max-width: 29.99rem)';

export const NARROW_MAX_WIDTH = '(max-width: 63.99rem)';

export const WIDE_MIN_WIDTH = '(min-width: 64rem)';

export function modeForWidth(narrow: boolean): ResolvedInterfaceMode {
  return narrow ? 'tablet' : 'desktop';
}

export function resolveInterfaceMode(
  preference: InterfaceMode,
  windowMode: ResolvedInterfaceMode,
): ResolvedInterfaceMode {
  return preference === 'auto' ? windowMode : preference;
}
