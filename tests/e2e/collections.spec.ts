import { expect, test } from '@playwright/test';

/**
 * Подборки книг: список, создание и просмотр книг подборки.
 *
 * Подборка — пользовательский набор книг поверх библиотеки. Книги добавляются
 * со страницы книги, а подборка открывается в каталоге.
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

/** Открытие списка подборок. */
async function openCollections(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await page.getByTestId('nav-collections').click();
  await expect(page.getByTestId('collections-page')).toBeVisible();
}

test('подборки открываются из шапки раздела библиотек', async ({ page }) => {
  await openCollections(page);

  await expect(page.getByTestId('collection-item').first()).toBeVisible();
});

test('подборка создаётся из списка', async ({ page }) => {
  await openCollections(page);
  const before = await page.getByTestId('collection-item').count();

  await page
    .getByTestId('collections-page')
    .getByRole('textbox')
    .fill('Наука логики · 3 тома');
  await page.getByTestId('collection-create').click();

  await expect(page.getByTestId('collection-item')).toHaveCount(before + 1);
  await expect(page.getByTestId('collection-item').last()).toContainText('Наука логики');
});

test('книга, добавленная со страницы книги, видна в подборке', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Добавляем книгу в подборку со страницы книги.
  await page.locator('main').getByRole('button', { name: /Демо-книга/ }).first().click();
  await expect(page.getByTestId('book-title')).toBeVisible();
  await page.getByTestId('book-collection-add').first().click();
  await expect(page.getByTestId('book-collection')).toHaveCount(1);

  await page.getByTestId('nav-collections').click();
  await expect(page.getByTestId('collection-count').first()).toContainText('1 книга');

  await page.getByTestId('collection-open').first().click();

  // Каталог показывает только книги подборки и говорит, что это подборка.
  await expect(page.getByTestId('library-collection-scope')).toContainText('Избранное');
  await expect(page.getByTestId('library-counter')).toContainText('1 из 1');
});

test('из подборки можно выйти к полной библиотеке', async ({ page }) => {
  await openCollections(page);
  await page.getByTestId('collection-open').first().click();
  await expect(page.getByTestId('library-collection-scope')).toBeVisible();

  await page.getByTestId('collection-scope-exit').click();

  await expect(page.getByTestId('library-collection-scope')).toHaveCount(0);
  await expect(page.getByTestId('library-counter')).toContainText('3 из 3');
});

test('пустая подборка объясняет, что книг в ней ещё нет', async ({ page }) => {
  await openCollections(page);
  await page.getByTestId('collection-open').first().click();

  await expect(page.getByTestId('collection-empty')).toBeVisible();
});
