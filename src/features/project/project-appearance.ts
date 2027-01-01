import {
  ENTITY_COLORS,
  ENTITY_COLOR_SWATCHES,
  ENTITY_ICONS,
  entityPanelStyle,
  normalizeEntityColor,
  normalizeEntityIcon,
  optionalEntityText,
  type EntityColor,
  type EntityIcon,
} from '../../shared/entity-appearance';

export type ProjectIcon = EntityIcon;

export type ProjectColor = EntityColor;

export const PROJECT_ICONS = ENTITY_ICONS;

export const PROJECT_COLORS = ENTITY_COLORS;

export const PROJECT_COLOR_SWATCHES = ENTITY_COLOR_SWATCHES;

export function normalizeProjectIcon(value: unknown): ProjectIcon | undefined {
  return normalizeEntityIcon(value);
}

export function normalizeProjectColor(value: unknown): ProjectColor | undefined {
  return normalizeEntityColor(value);
}

export function optionalProjectText(value: unknown): string | undefined {
  return optionalEntityText(value);
}

export function projectPanelStyle(color: ProjectColor | undefined): string {
  return entityPanelStyle(color);
}
