import type { IconName } from './components/Icon.svelte';

export const MENU_ACTION_ICONS: Record<string, IconName> = {
  rename: 'pencil',
  describe: 'text',
  reset: 'refresh',
  delete: 'trash',
  forget: 'trash',
  duplicate: 'duplicate',
  external: 'external-link',
  copyPath: 'copy',
  close: 'close',
  export: 'upload',
  bind: 'book',
  toggle: 'show',
  edit: 'pencil',
  create: 'plus',
};

export function menuActionIcon(id: string, fallback?: IconName): IconName | undefined {
  return MENU_ACTION_ICONS[id] ?? fallback;
}
