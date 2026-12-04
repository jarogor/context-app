import { expect, test } from '@playwright/test';

/**
 * Подборки на странице книги.
 *
 * Подборка — пользовательский набор книг: страница книги показывает, в каких
 * подборках она есть, и позволяет добавить её ещё куда-нибудь.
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

/** Открытие страницы первой книги каталога. */
async function openBookPage(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await page.locator('main').getByRole('button', { name: /Демо-книга/ }).first().click();
  await expect(page.getByTestId('book-title')).toBeVisible();
}

test('страница книги показывает подборки и позволяет добавить книгу', async ({ page }) => {
  await openBookPage(page);

  const collections = page.getByTestId('book-collections');
  await expect(collections).toBeVisible();
  await expect(collections).toContainText('Избранное');

  await page.getByTestId('book-collection-add').first().click();

  // Книга попала в подборку: кнопка добавления сменилась отметкой.
  await expect(page.getByTestId('book-collection')).toContainText('Избранное');
  await expect(page.getByTestId('book-collection-add')).toHaveCount(0);
});

test('книгу можно убрать из подборки', async ({ page }) => {
  await openBookPage(page);
  await page.getByTestId('book-collection-add').first().click();
  await expect(page.getByTestId('book-collection')).toBeVisible();

  await page.getByTestId('book-collection').first().click();

  await expect(page.getByTestId('book-collection')).toHaveCount(0);
  await expect(page.getByTestId('book-collection-add')).toBeVisible();
});
