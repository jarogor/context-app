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
          document.getElementById('out').textContent = 'Получено ' + String(message.data || '').length + ' байт';
          post({ type: 'progress', value: 42 });
        } else if (message.type === 'zoom') {
          document.documentElement.style.fontSize = message.value + '%';
        }
      });
      post({ type: 'capabilities', value: { zoom: true } });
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

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (payload: { viewer: string; books: unknown }) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['demo'],
          reader_plugin_for_format: () => 'format-mock',
          reader_viewer: () => payload.viewer,
          reader_book_chunk: () => ({ chunk: 'AA==', next: 1, total: 1, done: true }),
          invoke_plugin_operation: () => payload.books,
        },
      };
    },
    { viewer: VIEWER_HTML, books: DEMO_BOOKS },
  );
});

async function openProject(page: import('@playwright/test').Page) {
  await page.goto('/');
  await openCurrentProject(page);
  await addBookToProject(page, 'Демо-планшет');
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-планшет');
}

test('книга рисующего формата открывается плагином проекта', async ({ page }) => {
  await openProject(page);

  const content = page.locator('iframe[title="Содержимое книги"]');
  await expect(content).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(page.getByTestId('project-content')).toBeVisible();
  await expect(content.contentFrame().getByText(/Получено/)).toBeVisible();
});

test('плагин проекта сообщает прогресс и получает масштаб', async ({ page }) => {
  await openProject(page);

  await expect(page.getByTestId('reader-progress')).toHaveText('42%');

  const html = page.frameLocator('iframe[title="Содержимое книги"]').locator('html');
  const before = await html.evaluate((element) => getComputedStyle(element).fontSize);
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  await expect(page.getByTestId('reader-zoom')).toHaveText('110%');
  await expect(page.getByTestId('book-bar').getByTestId('reader-zoom')).toBeVisible();
  await expect
    .poll(async () => html.evaluate((element) => getComputedStyle(element).fontSize))
    .not.toBe(before);
});

test('сосредоточенное чтение скрывает хром и возвращает его без потери состояния', async ({
  page,
}) => {
  await openProject(page);

  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('book-bar')).toBeVisible();

  await page.getByRole('button', { name: 'Сосредоточенное чтение' }).click();

  await expect(page.getByTestId('section-nav')).toHaveCount(0);
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-header-name')).toBeVisible();
  await expect(page.getByTestId('book-bar')).toHaveCount(0);
  await expect(page.getByTestId('project-focus-exit')).toBeVisible();
  await expect(page.getByTestId('project-notes-toggle')).toHaveCount(0);
  await expect(page.getByTestId('project-properties-toggle')).toHaveCount(0);
  await expect(page.getByTestId('project-books-toggle')).toHaveCount(0);
  await expect(page.getByTestId('reader-search-toggle')).toHaveCount(0);
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Получено'),
  ).toBeVisible();

  await page.getByTestId('project-focus-exit').click();
  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('book-bar')).toBeVisible();
  await expect(page.getByTestId('reader-progress')).toHaveText('42%');
});
