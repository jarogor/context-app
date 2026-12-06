import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/** Оформленная библиотека в истории: название, описание, иконка и цвет. */
const DECORATED_LIBRARY = {
  path: '/demo-library',
  provider: 'books-source',
  provider_name: 'books-source',
  added_at_millis: 1_700_000_000_000,
  available: true,
  name: 'Домашняя',
  description: 'Книги для чтения вечером.',
  icon: 'star',
  color: 'blue',
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript((entry) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => null,
        library_history_list: () => ({ entries: [entry] }),
      },
    };
  }, DECORATED_LIBRARY);
});

/** Открытие свойств библиотеки в панели слева. */
async function showLibraryCard(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);
  await page
    .getByTestId('library-switcher-item')
    .first()
    .getByTestId('library-properties-open')
    .click();
  await expect(page.getByTestId('library-card')).toBeVisible();
}

test('свойства библиотеки открываются в панели поверх списка, а не отдельной страницей', async ({
  page,
}) => {
  await showLibraryCard(page);

  // Свойства стоят внутри той же панели: список заменён, каталог справа остаётся.
  const rail = page.getByTestId('library-switcher');
  await expect(rail.getByTestId('library-card')).toBeVisible();
  await expect(rail.getByTestId('library-switcher-list')).toHaveCount(0);
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Название и описание видны в свойствах.
  await expect(rail.getByTestId('library-card')).toContainText('Домашняя');
  await expect(rail.getByTestId('library-card-description')).toContainText('вечером');

  // Возврат к списку — кнопкой вверху панели.
  await rail.getByTestId('library-details-back').click();
  await expect(rail.getByTestId('library-switcher-list')).toBeVisible();
  await expect(rail.getByTestId('library-card')).toHaveCount(0);
});

test('название библиотеки в шапке открывает свойства активной библиотеки', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Название библиотеки стоит в шапке на месте прежней кнопки свойств и само
  // открывает свойства активной библиотеки.
  const name = page.getByTestId('app-bar').getByTestId('app-context-name');
  await expect(name).toBeVisible();
  await expect(name).toHaveAttribute('title', 'Свойства библиотеки');
  await name.click();

  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});

test('меню свойств стоит в верхнем правом углу шапки панели', async ({ page }) => {
  await showLibraryCard(page);

  const gaps = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="library-card"]');
    const menu = document.querySelector(
      '[data-testid="library-card"] button[aria-label="Действия с библиотекой"]',
    );
    if (!card || !menu) {
      return null;
    }
    const cardBox = card.getBoundingClientRect();
    const menuBox = menu.getBoundingClientRect();
    return {
      top: Math.round(menuBox.top - cardBox.top),
      right: Math.round(cardBox.right - menuBox.right),
      height: Math.round(cardBox.height),
    };
  });

  expect(gaps).not.toBeNull();
  // Меню — у верхнего правого края, а не по центру текста.
  expect(Math.abs(gaps!.top - gaps!.right)).toBeLessThanOrEqual(2);
  expect(gaps!.top).toBeLessThanOrEqual(20);
  // Шапка держит общую высоту панелей, даже с одним названием.
  expect(gaps!.height).toBeGreaterThanOrEqual(56);
});
