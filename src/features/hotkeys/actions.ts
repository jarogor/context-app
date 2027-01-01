import { t } from '@context/i18n';

export type HotkeyScope = 'app' | 'project' | 'reader';

export type HotkeyGroup = 'sections' | 'project' | 'reading' | 'layers';

export interface HotkeyAction {
  id: string;
  title: string;
  description?: string;
  group: HotkeyGroup;
  scope: HotkeyScope;
  bindings: readonly string[];
  allowInTextInput?: boolean;
}

export const HOTKEY_GROUP_TITLES: Record<HotkeyGroup, string> = {
  get sections() {
    return t('app.hotkey.sections');
  },
  get project() {
    return t('app.hotkey.project');
  },
  get reading() {
    return t('app.hotkey.reading');
  },
  get layers() {
    return t('app.hotkey.layers');
  },
};

export const HOTKEY_ACTIONS: readonly HotkeyAction[] = [
  {
    id: 'app.section.project',
    title: 'app.hotkey.app.section.project.title',
    description: 'app.hotkey.app.section.project.description',
    group: 'sections',
    scope: 'app',
    bindings: ['Ctrl+1'],
  },
  {
    id: 'app.section.library',
    title: 'app.hotkey.app.section.library.title',
    description: 'app.hotkey.app.section.library.description',
    group: 'sections',
    scope: 'app',
    bindings: ['Ctrl+2'],
  },
  {
    id: 'app.section.notes',
    title: 'app.hotkey.app.section.notes.title',
    description: 'app.hotkey.app.section.notes.description',
    group: 'sections',
    scope: 'app',
    bindings: ['Ctrl+3'],
  },
  {
    id: 'app.settings',
    title: 'app.hotkey.app.settings.title',
    description: 'app.hotkey.app.settings.description',
    group: 'sections',
    scope: 'app',
    bindings: ['Ctrl+Comma'],
  },
  {
    id: 'app.theme',
    title: 'app.hotkey.app.theme.title',
    description: 'app.hotkey.app.theme.description',
    group: 'sections',
    scope: 'app',
    bindings: ['Ctrl+Alt+T'],
  },
  {
    id: 'project.books',
    title: 'app.hotkey.project.books.title',
    description: 'app.hotkey.project.books.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+B'],
  },
  {
    id: 'project.notes',
    title: 'app.hotkey.project.notes.title',
    description: 'app.hotkey.project.notes.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+J'],
  },
  {
    id: 'project.properties',
    title: 'app.hotkey.project.properties.title',
    description: 'app.hotkey.project.properties.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+Shift+I'],
  },
  {
    id: 'project.focus',
    title: 'app.hotkey.project.focus.title',
    description: 'app.hotkey.project.focus.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+Shift+F'],
  },
  {
    id: 'project.tab.next',
    title: 'app.hotkey.project.tab.next.title',
    description: 'app.hotkey.project.tab.next.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+Tab'],
  },
  {
    id: 'project.tab.prev',
    title: 'app.hotkey.project.tab.prev.title',
    description: 'app.hotkey.project.tab.prev.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+Shift+Tab'],
  },
  {
    id: 'project.add.book',
    title: 'app.hotkey.project.add.book.title',
    description: 'app.hotkey.project.add.book.description',
    group: 'project',
    scope: 'project',
    bindings: ['Ctrl+O'],
  },
  {
    id: 'reader.search',
    title: 'app.hotkey.reader.search.title',
    description: 'app.hotkey.reader.search.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['Ctrl+F'],
  },
  {
    id: 'reader.search.next',
    title: 'app.hotkey.reader.search.next.title',
    description: 'app.hotkey.reader.search.next.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['F3'],
    allowInTextInput: true,
  },
  {
    id: 'reader.search.prev',
    title: 'app.hotkey.reader.search.prev.title',
    description: 'app.hotkey.reader.search.prev.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['Shift+F3'],
    allowInTextInput: true,
  },
  {
    id: 'reader.zoom.in',
    title: 'app.hotkey.reader.zoom.in.title',
    description: 'app.hotkey.reader.zoom.in.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['Ctrl+Equal', 'Ctrl+NumpadAdd'],
  },
  {
    id: 'reader.zoom.out',
    title: 'app.hotkey.reader.zoom.out.title',
    description: 'app.hotkey.reader.zoom.out.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['Ctrl+Minus', 'Ctrl+NumpadSubtract'],
  },
  {
    id: 'reader.screen.next',
    title: 'app.hotkey.reader.screen.next.title',
    description: 'app.hotkey.reader.screen.next.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['PageDown'],
  },
  {
    id: 'reader.screen.prev',
    title: 'app.hotkey.reader.screen.prev.title',
    description: 'app.hotkey.reader.screen.prev.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['PageUp'],
  },
  {
    id: 'reader.book.start',
    title: 'app.hotkey.reader.book.start.title',
    description: 'app.hotkey.reader.book.start.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['Home'],
  },
  {
    id: 'reader.book.end',
    title: 'app.hotkey.reader.book.end.title',
    description: 'app.hotkey.reader.book.end.description',
    group: 'reading',
    scope: 'reader',
    bindings: ['End'],
  },
  {
    id: 'app.dismiss',
    title: 'app.hotkey.app.dismiss.title',
    description: 'app.hotkey.app.dismiss.description',
    group: 'layers',
    scope: 'app',
    bindings: ['Escape'],
    allowInTextInput: true,
  },
];

export const HOTKEY_ACTIONS_BY_ID: ReadonlyMap<string, HotkeyAction> = new Map(
  HOTKEY_ACTIONS.map((action) => [action.id, action]),
);
