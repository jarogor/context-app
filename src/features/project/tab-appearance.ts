import { accentMark, type AccentMarkStyle } from '@context/ui';
import type { TabColor, ProjectTab } from './project';

export const TAB_NAME_SEPARATOR = ' · ';

export function tabLabel(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  return tab.name?.trim() || tab.title;
}

export function tabStripLabel(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tabCustomName(tab);
  const book = tabBookTitle(tab);
  if (name && book) {
    return `${name}${TAB_NAME_SEPARATOR}${book}`;
  }
  return book || name;
}

export function tabBookTitle(tab: Pick<ProjectTab, 'title'>): string {
  return tab.title?.trim() ?? '';
}

export function tabCustomName(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tab.name?.trim() ?? '';
  return name && name !== tabBookTitle(tab) ? name : '';
}

export function tabFormatLabel(tab: { format?: string }): string | undefined {
  const format = tab.format?.trim();
  return format ? format.toUpperCase() : undefined;
}

export function tabColorMark(
  color: TabColor | undefined,
  options: { active?: boolean } = {},
): AccentMarkStyle | undefined {
  return accentMark(color, { strength: options.active ? 'soft' : 'tint' });
}

export function tabTooltip(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tabCustomName(tab);
  const book = tabBookTitle(tab);
  if (name && book) {
    return `${name}${TAB_NAME_SEPARATOR}${book}`;
  }
  return book || name;
}
