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

test('шапка раздела: название библиотеки открывает свойства и возврат с книги', async ({
  page,
}) => {
  // Отдельной кнопки свойств в шапке больше нет: название библиотеки само
  // открывает её свойства. Список стоит панелью слева постоянно.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const name = page.getByTestId('app-bar').getByTestId('app-context-name');
    await expect(name).toBeVisible();
    await expect(name).toContainText('demo-library');
    await expect(name).toHaveAttribute('title', 'Свойства библиотеки');
    await expect(name).toHaveAttribute('aria-label', 'Свойства библиотеки');
    // Отдельной кнопки свойств нет ни в шапке, ни в полосе постраничности.
    await expect(page.getByTestId('library-properties')).toHaveCount(0);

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

test('клавиша панели и название библиотеки стоят в шапке друг за другом', async ({ page }) => {
  // Самый левый участок шапки — переключатель панели библиотек, сразу за ним
  // название библиотеки: оно само открывает свойства, отдельной кнопки свойств
  // больше нет. Панель во всю высоту шапки читается её участком; название —
  // клавиша шапки со значком в цвете библиотеки.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const result = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="library-switcher-open"]') as HTMLElement;
      const name = document.querySelector('[data-testid="app-context-name"]') as HTMLElement;
      const slot = document.querySelector('[data-testid="app-bar-leading"]') as HTMLElement;
      const bar = document.querySelector('[data-testid="app-bar"]') as HTMLElement;
      const panelBox = panel.getBoundingClientRect();
      const nameBox = name.getBoundingClientRect();
      const slotBox = slot.getBoundingClientRect();
      const barBox = bar.getBoundingClientRect();
      return {
        panelSlotIndent: Math.round(panelBox.x - slotBox.x),
        panelBarIndent: Math.round(panelBox.x - barBox.x),
        nameIndent: Math.round(nameBox.x - panelBox.x - panelBox.width),
        panelHeight: Math.round(panelBox.height),
        barHeight: Math.round(barBox.height),
        propertiesButton: document.querySelector('[data-testid="library-properties"]'),
      };
    });

    expect(result.panelSlotIndent, `окно ${width}: панель открывает слот шапки`).toBe(0);
    // Название идёт сразу за панелью: между ними только зазор шапки.
    expect(result.nameIndent, `окно ${width}: название сразу за панелью`).toBeLessThanOrEqual(16);
    expect(result.panelHeight, `окно ${width}: панель во всю высоту шапки`).toBe(result.barHeight);
    // Отдельной кнопки свойств нет: свойства открывает само название.
    expect(result.propertiesButton, `окно ${width}: кнопки свойств нет`).toBeNull();
    if (width >= 1024) {
      expect(result.panelBarIndent, `окно ${width}: панель у края шапки`).toBe(0);
    }
  }
});

test('название библиотеки показывает её оформление и открывает свойства', async ({ page }) => {
  // Дефект: в шапке стояло имя каталога и отдельная кнопка свойств. Название
  // библиотеки — клавиша шапки: пользовательское имя, значок и цвет записи
  // истории, а нажатие открывает свойства активной библиотеки.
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
  await expect(name).toHaveAttribute('title', 'Свойства библиотеки');
  // Значок окрашен цветом библиотеки, без плашки под ним: цвет — на самой
  // иконке, как у значка свойств в списке панели.
  const icon = name.locator('svg').first();
  await expect(icon).toBeVisible();
  const color = await icon.evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe('rgb(0, 124, 228)');
  const box = await icon.evaluate((el) => getComputedStyle(el.parentElement as Element).backgroundColor);
  expect(box).toBe('rgba(0, 0, 0, 0)');

  await name.click();
  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});
