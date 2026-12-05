import { expect, test } from '@playwright/test';

import { bottomReachable } from './scroll';
import { showLibraryBookList } from './project-area';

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

test('шапка называет активную библиотеку на её странице', async ({ page }) => {
  await page.goto('/');
  await showLibraryBookList(page);

  // Страница книг называется именем библиотеки: раздел там уже показан.
  await expect(page.getByTestId('app-context')).toHaveText('demo-library');
});

test('шапка раздела: свойства библиотеки рядом с названием и возврат с книги', async ({ page }) => {
  // Свойства библиотеки открываются кнопкой в шапке рядом с её названием:
  // отдельной страницы списка библиотек больше нет.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const properties = page.getByTestId('library-properties');
    await expect(properties).toBeVisible();
    // У клавиши только значок: название — в подсказке.
    await expect(properties).toHaveText('');
    await expect(properties).toHaveAttribute('title', 'Свойства библиотеки');
    await expect(properties).toHaveAttribute('aria-label', 'Свойства библиотеки');
    // Клавиша принадлежит шапке и стоит её участком.
    expect(await page.getByTestId('app-bar').getByTestId('library-properties').count()).toBe(1);

    // В полосе постраничности свойств нет: там только листание.
    await expect(
      page.getByTestId('library-pagination').getByTestId('library-properties'),
    ).toHaveCount(0);

    // Страница книги: возврат ведёт к книгам библиотеки, название в шапке
    // называет и библиотеку, и книгу.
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

test('клавиша свойств в шапке стоит вплотную к своему месту', async ({ page }) => {
  // Клавиша свойств занимает слот целиком и во всю высоту шапки: она читается
  // участком панели, а не плашкой внутри неё. Ширины взяты по режимам: на узком
  // окне в шапке есть знак приложения, и клавиша стоит за ним; на широком —
  // у самого края шапки.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const result = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="library-properties"]') as HTMLElement;
      const slot = document.querySelector('[data-testid="app-bar-leading"]') as HTMLElement;
      const bar = document.querySelector('[data-testid="app-bar"]') as HTMLElement;
      const box = el.getBoundingClientRect();
      const slotBox = slot.getBoundingClientRect();
      const barBox = bar.getBoundingClientRect();
      return {
        slotIndent: Math.round(box.x - slotBox.x),
        barIndent: Math.round(box.x - barBox.x),
        height: Math.round(box.height),
        barHeight: Math.round(barBox.height),
      };
    });

    expect(result.slotIndent, `окно ${width}: клавиша занимает слот шапки`).toBe(0);
    expect(result.height, `окно ${width}: клавиша во всю высоту шапки`).toBe(result.barHeight);
    if (width >= 1024) {
      expect(result.barIndent, `окно ${width}: клавиша у края шапки`).toBe(0);
    }
  }
});
