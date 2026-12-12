import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/**
 * Окно библиотек в разделе.
 *
 * Список библиотек — окно по центру: постоянной колонки нет, каталог занимает
 * всю ширину раздела.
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

test('список библиотек стоит окном по центру и показывает число книг', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const dialog = page.getByTestId('library-switcher');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('library-switcher-item').first()).toContainText('3 книги');

  // Окно стоит по центру области раздела, а каталог под ним не сужается.
  const center = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const area = (el.parentElement as HTMLElement).getBoundingClientRect();
    return {
      dialog: box.x + box.width / 2,
      area: area.x + area.width / 2,
    };
  });
  expect(Math.abs(center.dialog - center.area)).toBeLessThanOrEqual(2);
});

test('окно библиотек не перекрывает каталог насовсем и закрывается мимо', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);
  await ensureLibraryRail(page);

  const dialog = page.getByTestId('library-switcher');
  await expect(dialog).toBeVisible();

  // Нажатие мимо окна закрывает его: каталог остаётся открытым.
  await page.mouse.click(5, 500);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-not-selected')).toHaveCount(0);
});

test('фильтры и книги занимают всю ширину раздела', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  // Постоянной колонки списка больше нет: полоса управления стоит у левого
  // края раздела, а не справа от панели.
  const controls = await page.getByTestId('library-controls').boundingBox();
  const pageBox = await page.getByTestId('library-page').boundingBox();
  expect(controls).not.toBeNull();
  expect(pageBox).not.toBeNull();
  expect(Math.abs(controls!.x - pageBox!.x)).toBeLessThanOrEqual(24);

  await page.getByTestId('library-filters-open').click();
  const filters = page.getByTestId('library-filters');
  await expect(filters).toBeVisible();
  const panel = await filters.boundingBox();
  expect(panel!.x).toBeLessThanOrEqual(controls!.x + 1);
});

test('окно библиотек открывается названием и закрывается мимо', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  const dialog = page.getByTestId('library-switcher');

  // Список библиотек открывает название в шапке.
  await page.getByTestId('app-context-name').click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('library-switcher-item').first()).toBeVisible();

  // Мимо окна — закрытие, выбранная библиотека остаётся.
  await page.mouse.click(5, 500);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('app-context-name')).toContainText('demo-library');
});

test('свойства библиотеки открываются значком внутри окна', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCatalog(page);

  await page.getByTestId('app-context-name').click();
  await page.getByTestId('library-properties-open').click();
  await expect(page.getByTestId('library-card')).toBeVisible();
  // Списка нет: окно открылось сразу на свойствах текущей библиотеки.
  await expect(page.getByTestId('library-switcher-list')).toHaveCount(0);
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
