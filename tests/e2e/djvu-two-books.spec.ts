import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addBookToProject, booksPanel, ensureBooksPanel } from './project-area';

/** Корень репозитория. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Файлы модуля рисования плагина DjVu из развёрнутых ресурсов. */
function viewerFiles(): Array<{ path: string; mime: string; data: string }> {
  const dir = resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-djvu', 'viewer');
  return readdirSync(dir)
    .sort()
    .map((name) => ({
      path: name,
      mime: name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
      data: readFileSync(resolve(dir, name)).toString('base64'),
    }));
}

/** Мок проекта с двумя книгами DjVu. */
async function installTwoBooks(page: Page) {
  const files = viewerFiles();
  const entry = readFileSync(
    resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-djvu', 'viewer', 'index.html'),
    'utf8',
  );
  const first = readFileSync(resolve(ROOT, 'tests', 'fixtures', 'carte.djvu')).toString('base64');
  const second = readFileSync(resolve(ROOT, 'tests', 'fixtures', 'djvu3spec.djvu')).toString(
    'base64',
  );
  await page.addInitScript(
    (payload: { first: string; second: string; entry: string; files: unknown }) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['djvu'],
          reader_plugin_for_format: () => 'format-djvu',
          reader_viewer: () => payload.entry,
          reader_viewer_files: () => payload.files,
          reader_viewer_file: (input: unknown) => {
            const path = (input as { path?: string }).path ?? '';
            const file = (payload.files as Array<{ path: string; data: string }>).find(
              (item) => item.path === path,
            );
            return { path, data: file?.data ?? '' };
          },
          reader_book_chunk: (input: unknown) => {
            const request = (input ?? {}) as {
              path?: string;
              offset?: number;
              length?: number;
            };
            const raw = String(request.path ?? '').includes('second')
              ? payload.second
              : payload.first;
            const bytes = atob(raw);
            const offset = request.offset ?? 0;
            // Порции выровнены по границе base64: иначе паддинг
            // промежуточной порции ломает склейку и `atob`.
            const requested = request.length ?? 262144;
            const length = Math.max(3, requested - (requested % 3));
            const slice = bytes.slice(offset, offset + length);
            const next = offset + slice.length;
            return {
              chunk: btoa(slice),
              next,
              total: bytes.length,
              done: next >= bytes.length,
            };
          },
          invoke_plugin_operation: () => ({
            catalog: {
              books: [
                {
                  id: 'first',
                  title: 'Первая книга',
                  authors: [],
                  series: [],
                  tags: [],
                  files: [{ kind: 'book', path: 'first.djvu', format: 'djvu' }],
                },
                {
                  id: 'second',
                  title: 'Вторая книга',
                  authors: [],
                  series: [],
                  tags: [],
                  files: [{ kind: 'book', path: 'second.djvu', format: 'djvu' }],
                },
              ],
            },
          }),
          get_projects: () => ({
            projects: [
              {
                id: 'ws-1',
                name: 'foo',
                created_at_millis: 1,
                opened_at_millis: 1,
                tabs: [],
                active_tab_id: null,
              },
            ],
            active_project_id: 'ws-1',
          }),
          save_projects: (value: unknown) => {
            const registry = (value as { projects?: unknown })?.projects;
            window.localStorage.setItem('projects', JSON.stringify(registry));
            return { ok: true };
          },
        },
      };
    },
    { first, second, entry, files },
  );
}

test('вторая книга DjVu открывается в том же проекте', async ({ page }) => {
  await installTwoBooks(page);
  await page.goto('/');
  await addBookToProject(page, /Первая книга/);
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').locator('.page canvas').first(),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('reader-page-count')).toContainText('/ 1');

  // Вторая книга: панель добавления, поиск и «Вкладкой».
  await addBookToProject(page, 'Вторая книга');
  await expect(page.getByTestId('project-tab')).toHaveText('Вторая книга');

  // Регрессия: открытие второй книги не должно оставлять пустые страницы.
  const content = page.frameLocator('iframe[title="Содержимое книги"]').last();
  await expect(content.locator('.page canvas').first()).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('reader-page-count')).toContainText('/ 71');
});

test('у каждой области свой инструмент заметок', async ({ page }) => {
  await installTwoBooks(page);
  await page.goto('/');
  await addBookToProject(page, /Первая книга/);
  await addBookToProject(page, 'Вторая книга');
  await page.getByTestId('project-layout-columns').click();
  await ensureBooksPanel(page);
  await booksPanel(page)
    .locator('[data-testid="open-books-item"]', { hasText: 'Первая книга' })
    .getByTestId('open-books-pane-after')
    .click();

  const panes = page.getByTestId('project-pane');
  await expect(panes).toHaveCount(2);
  // Кнопка инструмента есть у каждой области: она принадлежит книге, а не
  // проекту, иначе одна кнопка правила бы всеми вкладками сразу.
  await expect(page.getByTestId('note-tool')).toHaveCount(2);

  const first = panes.first();
  const second = panes.nth(1);
  const currentType = (pane: typeof first) =>
    pane.getByTestId('note-tool-menu').locator('[aria-current="page"]');

  await first.getByTestId('note-tool-toggle').click();
  await first.getByTestId('note-tool-menu').getByRole('button', { name: 'Текст' }).click();
  await expect(currentType(first)).toHaveText('Текст');

  // Переход в соседнюю область закрывает меню первой вкладки: оно принадлежит
  // ей, а не проекту. У второй области свой инструмент и своё меню.
  await second.getByTestId('note-tool-toggle').click();
  await expect(currentType(second)).toHaveText('Цитата');
  await expect(first.getByTestId('note-tool-menu')).toHaveCount(0);
});

test('клик по инструменту в неактивной области делает её вкладку активной', async ({ page }) => {
  await installTwoBooks(page);
  await page.goto('/');
  await addBookToProject(page, /Первая книга/);
  await addBookToProject(page, 'Вторая книга');
  await page.getByTestId('project-layout-columns').click();
  await ensureBooksPanel(page);
  await booksPanel(page)
    .locator('[data-testid="open-books-item"]', { hasText: 'Первая книга' })
    .getByTestId('open-books-pane-after')
    .click();

  const panes = page.getByTestId('project-pane');
  await expect(panes).toHaveCount(2);
  // Одна область активна, вторая — нет.
  await expect(panes.nth(0)).toHaveAttribute('data-active', 'true');
  await expect(panes.nth(1)).toHaveAttribute('data-active', 'false');

  // Инструмент второй вкладки нажимают, когда она не активна: действие должно
  // относиться к вкладке под пальцем, а не к прежней активной.
  await panes.nth(1).getByTestId('note-tool-toggle').click();
  await expect(panes.nth(1)).toHaveAttribute('data-active', 'true');
  await expect(panes.nth(0)).toHaveAttribute('data-active', 'false');

  // Клик по самой книге неактивной вкладки активирует её: книга в `<iframe>`,
  // и нажатие не доходит до оболочки, поэтому вкладку накрывает слой
  // активации.
  await panes.nth(1).locator('iframe').first().waitFor({ timeout: 30000 });
  const activate = panes.nth(0).getByTestId('project-pane-activate');
  await expect(activate).toBeVisible();
  await activate.click();
  await expect(panes.nth(0)).toHaveAttribute('data-active', 'true');
  await expect(panes.nth(1)).toHaveAttribute('data-active', 'false');
  // Слой снят: книга снова принимает нажатия.
  await expect(panes.nth(0).getByTestId('project-pane-activate')).toHaveCount(0);

  // Открытое меню инструмента принадлежит вкладке: при переходе в другую оно
  // закрывается, а не висит над чужой книгой.
  await panes.nth(0).getByTestId('note-tool-toggle').click();
  await expect(page.getByTestId('note-tool-menu')).toHaveCount(1);
  await panes.nth(1).getByTestId('project-pane-head').click();
  await expect(panes.nth(1)).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('note-tool-menu')).toHaveCount(0);
});
