import { expect, test } from '@playwright/test';

/**
 * Список библиотек в каталоге книг.
 *
 * Переключение между папками — внутри книг, без ухода в раздел: список стоит
 * постоянной колонкой слева, а фильтры — панелью справа.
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

/** Открытие каталога активной библиотеки. */
async function openCatalog(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
}

test('список библиотек стоит колонкой и показывает число книг', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  const rail = page.getByTestId('library-switcher');
  await expect(rail).toBeVisible();
  await expect(rail).toHaveAttribute('data-docked', 'true');
  await expect(rail.getByTestId('library-switcher-item').first()).toContainText('3 книги');
});

test('список стоит слева от книг, а не поверх них', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  const rail = await page.getByTestId('library-switcher').boundingBox();
  const grid = await page.getByTestId('library-grid').boundingBox();
  expect(rail).not.toBeNull();
  expect(grid).not.toBeNull();
  // Книги начинаются правее списка: список не накрывает каталог.
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(grid!.x + 1);
});

test('фильтры открываются справа и не закрывают список библиотек', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  await page.getByTestId('library-filters-open').click();

  const filters = page.getByTestId('library-filters');
  await expect(filters).toBeVisible();
  await expect(page.getByTestId('library-switcher')).toBeVisible();

  const grid = await page.getByTestId('library-grid').boundingBox();
  const panel = await filters.boundingBox();
  expect(grid).not.toBeNull();
  expect(panel).not.toBeNull();
  // Панель справа от каталога, а книги остаются на месте.
  expect(panel!.x).toBeGreaterThanOrEqual(grid!.x + grid!.width - 1);
});

test('поиск в списке библиотек сужает список библиотек', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  await page.getByTestId('library-switcher').getByRole('textbox').fill('нет такой');

  await expect(page.getByTestId('library-switcher-item')).toHaveCount(0);
});

test('обложка книги подписана форматом файла', async ({ page }) => {
  await openCatalog(page);

  const format = page.getByTestId('library-book-format').first();
  await expect(format).toHaveText(/EPUB|FB2|PDF|DJVU/);
});
