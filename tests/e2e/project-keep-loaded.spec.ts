import { expect, test } from '@playwright/test';
import { addBookToProject, openCurrentProject } from './project-area';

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

async function addBook(page: import('@playwright/test').Page) {
  await openCurrentProject(page);
  await addBookToProject(page, 'Демо-планшет');
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-планшет');
  await expect.poll(() => page.evaluate(() => window.__BOOK_CHUNKS__ ?? 0)).toBe(1);
}

function bookChunks(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__BOOK_CHUNKS__ ?? 0);
}

test('уход в «Библиотеки» и возврат не перечитывает книгу', async ({ page }) => {
  await page.goto('/');
  await addBook(page);

  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('app-context')).toContainText('demo-library', { timeout: 10000 });
  await page.getByRole('button', { name: 'Проекты', exact: true }).click();

  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-tabs-layer')).toHaveAttribute('data-shown', 'true');
  await expect(page.getByTestId('project-tab-page')).toBeAttached();
  expect(await bookChunks(page)).toBe(1);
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

  await page.getByTestId('nav-project').click();

  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-tab-page')).toBeAttached();
  expect(await bookChunks(page)).toBe(1);
  await expect(page.getByTestId('reader-loading')).toHaveCount(0);
});
