import { expect, test } from '@playwright/test';

/**
 * Список библиотек в каталоге книг.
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

test('список открывается кнопкой и показывает библиотеки с числом книг', async ({ page }) => {
  await openCatalog(page);

  await page.getByTestId('library-switcher-open').click();

  const rail = page.getByTestId('library-switcher');
  await expect(rail).toBeVisible();
  await expect(rail.getByTestId('library-switcher-item').first()).toContainText('3 книги');
});

test('список стоит слева от книг, а не поверх них', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await page.getByTestId('library-switcher-open').click();

  const rail = await page.getByTestId('library-switcher').boundingBox();
  const grid = await page.getByTestId('library-grid').boundingBox();
  expect(rail).not.toBeNull();
  expect(grid).not.toBeNull();
  // Книги начинаются правее списка: на десктопе панель не накрывает текст.
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(grid!.x + 1);
});

test('список библиотек и фильтры занимают одно место', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('library-switcher-open').click();
  await expect(page.getByTestId('library-switcher')).toBeVisible();

  await page.getByTestId('library-filters-open').click();

  await expect(page.getByTestId('library-filters')).toBeVisible();
  await expect(page.getByTestId('library-switcher')).toHaveCount(0);
});

test('поиск в списке библиотек сужает список библиотек', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('library-switcher-open').click();

  await page.getByTestId('library-switcher').getByRole('textbox').fill('нет такой');

  await expect(page.getByTestId('library-switcher-item')).toHaveCount(0);
});
