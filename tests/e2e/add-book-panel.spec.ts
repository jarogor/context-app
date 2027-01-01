import { expect, test } from '@playwright/test';
import { booksPanel, openCurrentProject } from './project-area';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
});

async function openAddPanel(page: import('@playwright/test').Page) {
  await page.goto('/');
  await openCurrentProject(page);
  await expect(booksPanel(page)).toBeVisible();
  await page.getByLabel('Добавить книгу').click();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
}

test('панель добавления показывает книги активной библиотеки в проекте', async ({ page }) => {
  await openAddPanel(page);

  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('add-book-item').first()).toBeVisible();
  await expect(page.getByTestId('add-book-title').first()).not.toBeEmpty();
});

test('поиск в панели сужает список книг', async ({ page }) => {
  await openAddPanel(page);

  await page.getByTestId('add-book-panel').getByRole('textbox').fill('Третья');
  await expect(page.getByTestId('add-book-item')).toHaveCount(1);
  await expect(page.getByTestId('add-book-title').first()).toContainText('Третья');
  await page.getByTestId('add-book-panel').getByRole('textbox').fill('Нет такой книги');
  await expect(page.getByTestId('add-book-empty')).toBeVisible();
});

test('книга добавляется вкладкой, а панель остаётся для следующей', async ({ page }) => {
  await openAddPanel(page);

  await page.getByTestId('add-book-add').first().click();

  await expect(page.getByTestId('project-tab').first()).not.toBeEmpty();
  await expect(page.getByTestId('project-reading')).toBeVisible();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
});

test('уже открытая книга помечена номером вкладки', async ({ page }) => {
  await openAddPanel(page);
  await page.getByTestId('add-book-add').first().click();

  await expect(page.getByTestId('add-book-open-number').first()).toBeVisible();
  await expect(page.getByTestId('add-book-open-number').first()).toContainText('№1');
  await expect(page.getByTestId('add-book-add').first()).toBeEnabled();
});

test('из панели можно уйти в полный каталог библиотеки', async ({ page }) => {
  await openAddPanel(page);

  await page.getByText('Открыть библиотеку и выбрать…').click();

  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('add-book-panel')).toHaveCount(0);
});
