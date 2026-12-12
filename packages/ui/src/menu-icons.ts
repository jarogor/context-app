import type { IconName } from './components/Icon.svelte';

/**
 * Иконки пунктов контекстного меню.
 *
 * Меню собираются в разных областях (проекты, библиотеки, вкладки, заметки), но
 * одинаковые по смыслу действия должны выглядеть одинаково. Иконка берётся не по
 * месту, а по смыслу действия: «переименовать» — карандаш, «описание» — текст,
 * «удалить» — корзина. Новое действие получает иконку здесь, а не по месту
 * использования, поэтому меню не расходятся.
 */
export const MENU_ACTION_ICONS: Record<string, IconName> = {
  // Правка оформления.
  rename: 'pencil',
  describe: 'text',
  reset: 'refresh',
  'reset-name': 'refresh',
  'reset-description': 'refresh',
  // Действия над сущностью.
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

/**
 * Иконка пункта меню по его идентификатору.
 *
 * @param id Идентификатор действия.
 * @param fallback Иконка, если для действия нет записи в каталоге.
 */
export function menuActionIcon(id: string, fallback?: IconName): IconName | undefined {
  return MENU_ACTION_ICONS[id] ?? fallback;
}
