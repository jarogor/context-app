import { expect, test } from '@playwright/test';

import { bottomReachable } from './scroll';
import { showLibraryBookList } from './workplace-area';

/** Ответ активной библиотеки для сценариев библиотечного UI. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { active_library: () => active },
    };
  }, ACTIVE_LIBRARY);
});

test('в узком окне список книг прокручивается до нижнего края', async ({ page }) => {
  // Малая высота окна: карточки книг выше области. Нижний край списка должен
  // быть достижим прокруткой, а не обрезан.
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

  // Обложка одной книги извлечена, у другой — заглушка.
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

test('шапка показывает имя открытой библиотеки', async ({ page }) => {
  await page.goto('/');
  await showLibraryBookList(page);

  // Навигационный текст в шапке: раздел и имя открытой библиотеки.
  await expect(page.getByTestId('app-context')).toContainText('Библиотека · demo-library');
});

test('возврат к библиотекам — стрелка на десктопе и подпись на планшете', async ({ page }) => {
  // На десктопе клавиша возврата стоит в полосе, где и без неё тесно: подписи
  // нет, название остаётся подсказкой. На планшете подпись помещается и нужна.
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await showLibraryBookList(page);

  const desktop = page.getByTestId('library-choose-top');
  await expect(desktop).toBeVisible();
  await expect(desktop).toHaveText('');
  await expect(desktop).toHaveAttribute('title', 'Библиотеки');
  await expect(desktop).toHaveAttribute('aria-label', 'Библиотеки');

  await page.setViewportSize({ width: 900, height: 800 });
  const tablet = page.getByTestId('library-choose');
  await expect(tablet).toBeVisible();
  await expect(tablet).toContainText('Библиотеки');
});

test('клавиша возврата стоит вплотную к краю полосы, как «К списку книг»', async ({ page }) => {
  // Поля полосы снимаются отрицательным отступом клавиши. Если отступ не
  // совпадает с полем полосы, клавиша отходит от края и выглядит сбоку от
  // полосы, а не её участком. Ширины взяты по режимам: планшет, крупный
  // планшет, десктоп.
  for (const width of [900, 1100, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const result = await page.evaluate(() => {
      const strip = (id: string) => document.querySelector(`[data-testid="${id}"]`);
      const visible = (id: string) => {
        const el = strip(id);
        return el instanceof HTMLElement && el.getBoundingClientRect().width > 0;
      };
      const check = (id: string, stripId: string) => {
        const el = strip(id) as HTMLElement;
        const parent = strip(stripId) as HTMLElement;
        const box = el.getBoundingClientRect();
        const parentBox = parent.getBoundingClientRect();
        return {
          indent: Math.round(box.x - parentBox.x),
          height: Math.round(box.height),
          stripHeight: Math.round(parentBox.height),
        };
      };
      if (visible('library-choose-top')) {
        return check('library-choose-top', 'library-controls');
      }
      return check('library-choose', 'library-pagination');
    });

    expect(result.indent, `окно ${width}: клавиша прижата к краю полосы`).toBe(0);
    expect(result.height, `окно ${width}: клавиша во всю высоту полосы`).toBe(result.stripHeight);
  }
});
