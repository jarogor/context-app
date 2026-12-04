import { expect, test } from '@playwright/test';

/**
 * Рейка библиотек в каталоге книг.
 *
 * Переключение между папками — внутри книг, без ухода в раздел библиотек.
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

test('рейка открывается кнопкой и показывает библиотеки с числом книг', async ({ page }) => {
  await openCatalog(page);

  await page.getByTestId('library-rail-open').click();

  const rail = page.getByTestId('library-rail');
  await expect(rail).toBeVisible();
  await expect(rail.getByTestId('library-rail-item').first()).toContainText('3 книги');
});

test('рейка стоит слева от книг, а не поверх них', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await page.getByTestId('library-rail-open').click();

  const rail = await page.getByTestId('library-rail').boundingBox();
  const grid = await page.getByTestId('library-grid').boundingBox();
  expect(rail).not.toBeNull();
  expect(grid).not.toBeNull();
  // Книги начинаются правее рейки: на десктопе панель не накрывает текст.
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(grid!.x + 1);
});

test('рейка и фильтры занимают одно место', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('library-rail-open').click();
  await expect(page.getByTestId('library-rail')).toBeVisible();

  await page.getByTestId('library-filters-open').click();

  await expect(page.getByTestId('library-filters')).toBeVisible();
  await expect(page.getByTestId('library-rail')).toHaveCount(0);
});

test('поиск в рейке сужает список библиотек', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('library-rail-open').click();

  await page.getByTestId('library-rail').getByRole('textbox').fill('нет такой');

  await expect(page.getByTestId('library-rail-item')).toHaveCount(0);
});
