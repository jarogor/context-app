import { expect, test } from '@playwright/test';
import { clickAddBook } from './project-area';

/** Простейший модуль рисования плагина проекта для браузерного теста. */
const VIEWER_HTML = `<!doctype html><html lang="ru"><body>
  <div id="out">Ожидание книги</div>
  <script>
    (function () {
      var C = 'context-project';
      function post(message) { message.channel = C; parent.postMessage(message, '*'); }
      addEventListener('message', function (event) {
        var message = event.data;
        if (!message || message.channel !== C) { return; }
        if (message.type === 'open') {
          document.getElementById('out').textContent = 'Книга открыта';
        }
      });
      post({ type: 'ready' });
    })();
  </script>
</body></html>`;

/** Каталог с книгой формата demo, обслуживаемого плагином проекта. */
const DEMO_BOOKS = {
  catalog: {
    books: [
      {
        id: 'demo-project',
        title: 'Демо-планшет',
        authors: [],
        tags: [],
        series: [],
        files: [{ kind: 'book', path: 'demo-project.demo', format: 'demo' }],
      },
    ],
  },
};

declare global {
  interface Window {
    /** Число порций книги, прочитанных ядром в этом сценарии. */
    __BOOK_CHUNKS__?: number;
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (payload: { viewer: string; books: unknown }) => {
      window.__BOOK_CHUNKS__ = 0;
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['demo'],
          reader_plugin_for_format: () => 'format-mock',
          reader_viewer: () => payload.viewer,
          reader_book_chunk: () => {
            window.__BOOK_CHUNKS__ = (window.__BOOK_CHUNKS__ ?? 0) + 1;
            return { chunk: 'AA==', next: 1, total: 1, done: true };
          },
          invoke_plugin_operation: () => payload.books,
          get_projects: () => {
            const raw = window.localStorage.getItem('projects');
            return raw
              ? JSON.parse(raw)
              : {
                  projects: [
                    {
                      id: 'ws-1',
                      name: 'Проект',
                      created_at_millis: 1_700_000_000_000,
                      opened_at_millis: 1_700_000_000_000,
                      tabs: [],
                      active_tab_id: null,
                    },
                  ],
                  active_project_id: 'ws-1',
                };
          },
          save_projects: (value: unknown) => {
            const registry = (value as { projects?: unknown })?.projects;
            window.localStorage.setItem('projects', JSON.stringify(registry));
            return { ok: true };
          },
        },
      };
    },
    { viewer: VIEWER_HTML, books: DEMO_BOOKS },
  );
});

/** Открытие текущего проекта из списка. */
async function openCurrentProject(page: import('@playwright/test').Page) {
  const list = page.getByTestId('projects-page');
  const tabs = page.getByTestId('project-tabs');
  // Ждём, пока раздел определится с видом: список проектов или уже
  // открытые вкладки. Без ожидания проверка видимости списка могла пройти до
  // его появления, и клик по месту не выполнялся.
  await Promise.race([
    list.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined),
    tabs.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined),
  ]);
  if (await list.isVisible().catch(() => false)) {
    const open = page.getByTestId('project-open').first();
    await open.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
    if (await open.isVisible().catch(() => false)) {
      await open.click();
      await page.getByTestId('project-panel-open').click();
    }
  }
  await expect(tabs).toBeVisible();
}

/** Добавление книги вкладкой в текущий проект. */
async function addBook(page: import('@playwright/test').Page) {
  await openCurrentProject(page);
  await clickAddBook(page);
  const library = page.locator('main');
  const back = page.getByTestId('library-book-back');
  if ((await back.count()) > 0) {
    await back.click();
  }
  await library.getByRole('button', { name: /Демо-планшет/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-планшет');
  // Книга действительно прочитана: одна порция содержимого.
  await expect.poll(() => page.evaluate(() => window.__BOOK_CHUNKS__ ?? 0)).toBe(1);
}

/** Число прочитанных порций книги. */
function bookChunks(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__BOOK_CHUNKS__ ?? 0);
}

test('уход в «Библиотеки» и возврат не перечитывает книгу', async ({ page }) => {
  await page.goto('/');
  await addBook(page);

  // Уходим в раздел «Библиотека» и возвращаемся кнопкой проекта.
  await page.getByTestId('nav-library').click();
  // Шапка называет открытую библиотеку её именем.
  await expect(page.getByTestId('app-context')).toContainText('demo-library', { timeout: 10000 });
  await page.getByRole('button', { name: 'Проекты', exact: true }).click();

  // Возврат показывает список проектов, а вкладки остаются смонтированными.
  await expect(page.getByTestId('projects-page')).toBeVisible();
  await expect(page.getByTestId('project-tabs-layer')).toHaveAttribute('data-shown', 'false');
  await expect(page.getByTestId('project-tab-page')).toBeAttached();
  // Книга не перечитана: новых порций не появилось.
  expect(await bookChunks(page)).toBe(1);

  // Открытие текущего проекта показывает уже загруженную книгу без индикатора.
  await page.getByTestId('project-open').first().click();
  await page.getByTestId('project-panel-open').click();
  await expect(page.getByTestId('project-tabs-layer')).toHaveAttribute('data-shown', 'true');
  await expect(page.getByTestId('reader-loading')).toHaveCount(0);
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Книга открыта'),
  ).toBeVisible();
  expect(await bookChunks(page)).toBe(1);
});

test('уход в «Заметки» и возврат не перечитывает книгу', async ({ page }) => {
  await page.goto('/');
  await addBook(page);

  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('notes-library')).toBeVisible();

  // Возврат к проекту: раздел «Заметки» больше не переключается.
  await page.getByTestId('nav-project').click();

  await expect(page.getByTestId('projects-page')).toBeVisible();
  await expect(page.getByTestId('project-tab-page')).toBeAttached();
  expect(await bookChunks(page)).toBe(1);

  await page.getByTestId('project-open').first().click();
  await page.getByTestId('project-panel-open').click();
  await expect(page.getByTestId('reader-loading')).toHaveCount(0);
  expect(await bookChunks(page)).toBe(1);
});
