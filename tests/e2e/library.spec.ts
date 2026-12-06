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

test('клавиша панели библиотек остаётся клавишей шапки и открытой', async ({ page }) => {
  // Дефект: открытая панель переключала клавишу на обычную кнопку — она
  // получала акцентную заливку и скругление и выбивалась из шапки. Клавиша
  // панели во всех состояниях остаётся участком шапки.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await showLibraryBookList(page);

  const toggle = page.getByTestId('library-switcher-open');
  const closed = await toggle.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
    pressed: el.getAttribute('aria-pressed'),
  }));
  expect(closed.pressed).toBe('false');
  expect(closed.radius).toBe('0px');

  await toggle.click();
  await expect(page.getByTestId('library-switcher')).toBeVisible();

  const open = await toggle.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
    pressed: el.getAttribute('aria-pressed'),
  }));
  expect(open.pressed).toBe('true');
  expect(open.radius).toBe('0px');
});

test('клавиши панели и свойств стоят в шапке вплотную к своему месту', async ({ page }) => {
  // Самый левый участок шапки — переключатель панели библиотек, за ним клавиша
  // свойств: обе во всю высоту шапки и читаются участками панели, а не плашками
  // внутри неё. Ширины взяты по режимам: на узком окне в шапке есть знак
  // приложения, и клавиши стоят за ним; на широком — у самого края шапки.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const result = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="library-switcher-open"]') as HTMLElement;
      const properties = document.querySelector(
        '[data-testid="library-properties"]',
      ) as HTMLElement;
      const slot = document.querySelector('[data-testid="app-bar-leading"]') as HTMLElement;
      const bar = document.querySelector('[data-testid="app-bar"]') as HTMLElement;
      const panelBox = panel.getBoundingClientRect();
      const propertiesBox = properties.getBoundingClientRect();
      const slotBox = slot.getBoundingClientRect();
      const barBox = bar.getBoundingClientRect();
      return {
        panelSlotIndent: Math.round(panelBox.x - slotBox.x),
        panelBarIndent: Math.round(panelBox.x - barBox.x),
        propertiesIndent: Math.round(propertiesBox.x - panelBox.x - panelBox.width),
        panelHeight: Math.round(panelBox.height),
        propertiesHeight: Math.round(propertiesBox.height),
        barHeight: Math.round(barBox.height),
      };
    });

    expect(result.panelSlotIndent, `окно ${width}: панель открывает слот шапки`).toBe(0);
    expect(result.propertiesIndent, `окно ${width}: свойства стоят сразу за панелью`).toBe(0);
    expect(result.panelHeight, `окно ${width}: панель во всю высоту шапки`).toBe(result.barHeight);
    expect(result.propertiesHeight, `окно ${width}: свойства во всю высоту шапки`).toBe(
      result.barHeight,
    );
    if (width >= 1024) {
      expect(result.panelBarIndent, `окно ${width}: панель у края шапки`).toBe(0);
    }
  }
});
