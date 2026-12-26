import { expect, test } from '@playwright/test';

/**
 * Заметки на странице книги.
 *
 * Страница книги показывает, что книга размечена: число заметок и наборов.
 * Редактор остаётся в проекте — здесь только подпись.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
    // Набор заметок книги с двумя заметками: страница должна это показать.
    window.localStorage.setItem(
      'context-notes',
      JSON.stringify([
        {
          id: 'ns-mock-1',
          bookKey: '/demo-library/demo-1.epub',
          bookTitle: 'Демо-книга',
          name: 'Основное',
          notes: [
            { id: 'n1', quote: 'Первый абзац', createdAtMillis: 1, updatedAtMillis: 1 },
            { id: 'n2', quote: 'Второй абзац', createdAtMillis: 2, updatedAtMillis: 2 },
          ],
        },
      ]),
    );
  });
});

test('страница книги показывает число заметок книги', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  await page
    .locator('main')
    .getByRole('button', { name: /Демо-книга/ })
    .first()
    .click();

  const notes = page.getByTestId('book-notes');
  await expect(notes).toBeVisible();
  await expect(notes).toContainText('2 заметки');
});

test('у книги без заметок подписи нет', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  await page
    .locator('main')
    .getByRole('button', { name: /Вторая книга/ })
    .first()
    .click();
  await expect(page.getByTestId('book-title')).toBeVisible();

  await expect(page.getByTestId('book-notes')).toHaveCount(0);
});
