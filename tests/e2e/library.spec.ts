import { expect, test } from '@playwright/test';

import { bottomReachable } from './scroll';
import { showLibraryBookList } from './project-area';

const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { active_library: () => active },
    };
  }, ACTIVE_LIBRARY);
});

test('в узком окне список книг прокручивается до нижнего края', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 260 });
  await page.goto('/');
  await showLibraryBookList(page);
  const library = page.locator('main');
  await library.getByText('Демо-книга').waitFor();

  const result = await bottomReachable(page, '[data-testid="library-page"]');
  expect(result.reason ?? '').toBe('');
  expect(result.ok).toBe(true);
  expect(result.scrollTop!).toBeGreaterThan(0);
  expect(result.lastBottom!).toBeLessThanOrEqual(result.scrollerBottom! + 1);
});

test('библиотека показывает книги, поиск и обложки', async ({ page }) => {
  await page.goto('/');
  await showLibraryBookList(page);
  const library = page.locator('main');

  await expect(library.getByText('Демо-книга')).toBeVisible();
  await expect(library.getByText('Вторая книга')).toBeVisible();
  await expect(library.getByText('Тестовый автор')).toBeVisible();

  await expect(library.locator('img')).toHaveCount(1);
  await expect(library.locator('svg')).not.toHaveCount(0);
});

test('поиск фильтрует список и показывает пустое состояние', async ({ page }) => {
  await page.goto('/');
  await showLibraryBookList(page);
  const library = page.locator('main');
  const search = library.getByPlaceholder('Название или автор');

  await search.fill('Вторая');
  await expect(library.getByText('Вторая книга')).toBeVisible();
  await expect(library.getByText('Демо-книга')).toBeHidden();

  await search.fill('нет такой книги');
  await expect(library.getByTestId('library-empty')).toBeVisible();
});

test('шапка называет активную библиотеку на её странице', async ({ page }) => {
  await page.goto('/');
  await showLibraryBookList(page);

  await expect(page.getByTestId('app-context')).toHaveText('demo-library');
});

test('шапка раздела: название библиотеки открывает свойства и возврат с книги', async ({
  page,
}) => {
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const name = page.getByTestId('app-bar').getByTestId('app-context-name');
    await expect(name).toBeVisible();
    await expect(name).toContainText('demo-library');
    await expect(name).toHaveAttribute('title', 'demo-library');
    await expect(name).toHaveAttribute('aria-label', 'Открыть список библиотек');
    await expect(page.getByTestId('library-properties')).toHaveCount(0);

    await page
      .locator('main')
      .getByRole('button', { name: /Демо-книга/ })
      .first()
      .click();
    await expect(page.getByTestId('book-page')).toBeVisible();

    const back = page.getByTestId('library-book-back');
    await expect(back).toBeVisible();
    await expect(back).toHaveText('');
    await expect(back).toHaveAttribute('title', 'К списку книг');
    expect(await page.getByTestId('app-bar').getByTestId('library-book-back').count()).toBe(1);
    await expect(page.getByTestId('app-context')).toContainText('demo-library');
    await expect(page.getByTestId('app-context')).toContainText('Демо-книга');
    await expect(page.getByTestId('app-context')).not.toContainText('Библиотека');

    await back.click();
    await expect(page.getByTestId('book-page')).toHaveCount(0);
    await expect(page.getByTestId('app-context')).not.toContainText('Демо-книга');
  }
});

test('название библиотеки — клавиша шапки в покое и при открытом окне', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await showLibraryBookList(page);

  const name = page.getByTestId('app-bar').getByTestId('app-context-name');
  const closed = await name.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
  }));
  expect(closed.radius).toBe('9999px');

  await name.click();
  await expect(page.getByTestId('library-switcher')).toBeVisible();

  const open = await name.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
  }));
  expect(open.radius).toBe('9999px');
});

test('кнопок открытия панелей в шапке больше нет', async ({ page }) => {
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    await expect(page.getByTestId('library-switcher-open')).toHaveCount(0);
    await expect(page.getByTestId('library-properties')).toHaveCount(0);

    const first = await page
      .getByTestId('app-context')
      .evaluate((el) => el.firstElementChild?.getAttribute('data-testid'));
    expect(first).toBe('app-context-name');
  }
});

test('название библиотеки показывает её оформление, а рядом кнопка свойств', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
        library_history_list: () => ({
          entries: [
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: true,
              book_count: 3,
              name: 'Домашняя',
              icon: 'star',
              color: 'blue',
            },
          ],
        }),
      },
    };
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await showLibraryBookList(page);

  const name = page.getByTestId('app-bar').getByTestId('app-context-name');
  await expect(name).toBeVisible();
  await expect(name).toContainText('Домашняя');
  await expect(name).toHaveAttribute('aria-label', 'Открыть список библиотек');
  const icon = name.locator('svg').first();
  await expect(icon).toBeVisible();
  const color = await icon.evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe('rgb(0, 124, 228)');
  const box = await icon.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).backgroundColor,
  );
  expect(box).toBe('rgba(0, 0, 0, 0)');

  await page.getByTestId('app-context-name').click();
  await page.getByTestId('library-properties-open').click();
  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});
