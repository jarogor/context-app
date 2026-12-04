import { expect, test } from '@playwright/test';
import { booksPanel, openProjectArea } from './project-area';

/**
 * Мок активной библиотеки: демо-библиотека с тремя книгами из общих фикстур.
 *
 * Сценарий проверяет простой путь добавления книги — панель в проекте без
 * ухода в раздел библиотек.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
});

/** Открытие пустого проекта и панели добавления книги. */
async function openAddPanel(page: import('@playwright/test').Page) {
  await page.goto('/');
  await openProjectArea(page);
  const open = page.getByTestId('project-open').first();
  if (await open.isVisible().catch(() => false)) {
    await open.click();
    await page.getByTestId('project-panel-open').click();
  }
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  // Панели закрыты по умолчанию: добавление живёт в панели вкладок.
  await page.getByTestId('project-books-toggle').click();
  await expect(booksPanel(page)).toBeVisible();
  await page.getByLabel('Добавить книгу').click();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
}

test('панель добавления показывает книги активной библиотеки в проекте', async ({ page }) => {
  await openAddPanel(page);

  // Проект никуда не ушёл: читаемый раздел остался на месте.
  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('add-book-item').first()).toBeVisible();
  await expect(page.getByTestId('add-book-title').first()).not.toBeEmpty();
});

test('поиск в панели сужает список книг', async ({ page }) => {
  await openAddPanel(page);

  await page.getByTestId('add-book-panel').getByRole('textbox').fill('Третья');
  await expect(page.getByTestId('add-book-item')).toHaveCount(1);
  await expect(page.getByTestId('add-book-title').first()).toContainText('Третья');
  // Заведомо отсутствующее название даёт честную пустоту.
  await page.getByTestId('add-book-panel').getByRole('textbox').fill('Нет такой книги');
  await expect(page.getByTestId('add-book-empty')).toBeVisible();
});

test('книга добавляется вкладкой, а панель остаётся для следующей', async ({ page }) => {
  await openAddPanel(page);

  await page.getByTestId('add-book-add').first().click();

  // Книга открылась справа, панель осталась: под рукой поиск для следующей.
  await expect(page.getByTestId('project-tab').first()).not.toBeEmpty();
  await expect(page.getByTestId('project-reading')).toBeVisible();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
});

test('уже открытая книга помечена номером вкладки', async ({ page }) => {
  await openAddPanel(page);
  await page.getByTestId('add-book-add').first().click();

  // Книга уже вкладкой 1, и это видно до повторного добавления.
  await expect(page.getByTestId('add-book-open-number').first()).toBeVisible();
  await expect(page.getByTestId('add-book-open-number').first()).toContainText('№1');
  // Повторное добавление разрешено: одна книга может быть во многих вкладках.
  await expect(page.getByTestId('add-book-add').first()).toBeEnabled();
});

test('из панели можно уйти в полный каталог библиотеки', async ({ page }) => {
  await openAddPanel(page);

  await page.getByText('Открыть библиотеку и выбрать…').click();

  // Активная библиотека загружена, поэтому каталог открывается сразу списком книг.
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('add-book-panel')).toHaveCount(0);
});
