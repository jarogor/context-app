import {
  ENTITY_COLORS,
  ENTITY_COLOR_SWATCHES,
  ENTITY_ICONS,
  normalizeEntityColor,
  normalizeEntityIcon,
  optionalEntityText,
  type EntityColor,
  type EntityIcon,
} from '../../shared/entity-appearance';

export type LibraryIcon = EntityIcon;

export type LibraryColor = EntityColor;

export const LIBRARY_ICONS = ENTITY_ICONS;

export const LIBRARY_COLORS = ENTITY_COLORS;

export const LIBRARY_COLOR_SWATCHES = ENTITY_COLOR_SWATCHES;

export function normalizeLibraryIcon(value: unknown): LibraryIcon | undefined {
  return normalizeEntityIcon(value);
}

export function normalizeLibraryColor(value: unknown): LibraryColor | undefined {
  return normalizeEntityColor(value);
}

export function optionalLibraryText(value: unknown): string | undefined {
  return optionalEntityText(value);
}
