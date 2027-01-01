import {
  ACCENT_COLORS,
  ACCENT_COLOR_SWATCHES,
  accentFill,
  accentMark,
  accentText,
  TAB_ICON_NAMES,
} from '@context/ui';
import type { AccentMarkStyle, AccentStrength } from '@context/ui';
import type { AccentColor } from '@context/ui';

export type EntityIcon = (typeof TAB_ICON_NAMES)[number];

export type EntityColor = AccentColor;

export const ENTITY_ICONS = TAB_ICON_NAMES;

export const ENTITY_COLORS = ACCENT_COLORS;

export const ENTITY_COLOR_SWATCHES = ACCENT_COLOR_SWATCHES;

export function normalizeEntityIcon(value: unknown): EntityIcon | undefined {
  const candidate = String(value ?? '').trim();
  return (ENTITY_ICONS as readonly string[]).includes(candidate)
    ? (candidate as EntityIcon)
    : undefined;
}

export function normalizeEntityColor(value: unknown): EntityColor | undefined {
  const candidate = String(value ?? '').trim();
  return (ENTITY_COLORS as readonly string[]).includes(candidate)
    ? (candidate as EntityColor)
    : undefined;
}

export function optionalEntityText(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  return text ? text : undefined;
}

export function entityColorMark(color: EntityColor | undefined): AccentMarkStyle | undefined {
  return accentMark(color);
}

export function entityColorFill(
  color: EntityColor | undefined,
  options: { strength?: AccentStrength; selected?: boolean } = {},
): string | undefined {
  return accentFill(color, {
    strength: options.strength ?? (options.selected ? 'active' : 'tint'),
  });
}

export function entityColorText(
  color: EntityColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  return accentText(color, options);
}

export function entityPanelStyle(color: EntityColor | undefined): string {
  if (!color) {
    return '';
  }
  const fill = entityColorFill(color);
  const selected = entityColorFill(color, { selected: true });
  const hover = entityColorFill(color, { strength: 'soft' });
  const ink = entityColorText(color, { strength: 'tint' });
  const inkSelected = entityColorText(color, { strength: 'active' });
  const inkHover = entityColorText(color, { strength: 'soft' });
  return `--row-fill: ${fill}; --row-fill-selected: ${selected}; --row-fill-hover: ${hover}; --row-ink: ${ink}; --row-ink-selected: ${inkSelected}; --row-ink-hover: ${inkHover}; --meta-ink: ${ink}; --meta-strong-ink: ${ink};`;
}
