import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/**
 * Панель библиотек в разделе.
 *
 * Открытый список библиотек — колонка слева на всю высоту раздела; книги,
 * фильтры и постраничность стоят справа от неё.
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

test('список библиотек стоит колонкой и тянется на всю высоту раздела', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const rail = page.getByTestId('library-switcher');
  await expect(rail).toBeVisible();
  await expect(rail).toHaveAttribute('data-docked', 'true');
  await expect(rail.getByTestId('library-switcher-item').first()).toContainText('3 книги');

  // Панель занимает высоту раздела от верхней полосы до нижнего края.
  const railBox = await rail.boundingBox();
  const pageBox = await page.getByTestId('library-page').boundingBox();
  expect(railBox).not.toBeNull();
  expect(pageBox).not.toBeNull();
  expect(railBox!.y).toBeLessThanOrEqual(pageBox!.y + 1);
  expect(railBox!.y + railBox!.height).toBeGreaterThanOrEqual(pageBox!.y + pageBox!.height - 1);
});

test('список стоит слева от книг, а не поверх них', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const rail = await page.getByTestId('library-switcher').boundingBox();
  const grid = await page.getByTestId('library-grid').boundingBox();
  expect(rail).not.toBeNull();
  expect(grid).not.toBeNull();
  // Книги начинаются правее списка: список не накрывает каталог.
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(grid!.x + 1);
});

test('фильтры стоят слева, постраничность — справа от панели', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const rail = await page.getByTestId('library-switcher').boundingBox();
  const controls = await page.getByTestId('library-controls').boundingBox();
  expect(rail).not.toBeNull();
  expect(controls).not.toBeNull();
  expect(controls!.x).toBeGreaterThanOrEqual(rail!.x + rail!.width - 1);

  await page.getByTestId('library-filters-open').click();
  const filters = page.getByTestId('library-filters');
  await expect(filters).toBeVisible();
  const panel = await filters.boundingBox();
  // Панель фильтров — слева от списка книг.
  expect(panel!.x).toBeLessThanOrEqual(controls!.x + 1);
});

test('панель библиотек открывается и закрывается кнопкой', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const rail = page.getByTestId('library-switcher');
  const toggle = page.getByTestId('library-switcher-open');

  // Закрытие убирает панель и отдаёт место каталогу.
  await rail.getByTestId('library-switcher-close').click();
  await expect(rail).toHaveCount(0);

  // Открытие возвращает список библиотек рядом с каталогом.
  await toggle.click();
  await expect(rail).toBeVisible();
  await expect(rail.getByTestId('library-switcher-item').first()).toBeVisible();
});

test('поиск в списке библиотек сужает список библиотек', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  await page.getByTestId('library-switcher').getByRole('textbox').fill('нет такой');

  await expect(page.getByTestId('library-switcher-item')).toHaveCount(0);
});

test('карточка книги не подписана одним форматом', async ({ page }) => {
  await openCatalog(page);
  await ensureLibraryRail(page);

  // У книги бывает несколько форматов, поэтому метки одного формата на
  // обложке нет: она была бы ложной.
  await expect(page.getByTestId('library-book-format')).toHaveCount(0);
});
