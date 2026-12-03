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

test('возврат раздела стоит в шапке: к списку библиотек и к списку книг', async ({ page }) => {
  // Возврат — действие над разделом, поэтому он стоит в шапке рядом с её
  // названием: сверху всегда есть выход на уровень выше, а полосы содержимого
  // остаются для содержимого.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const toLibraries = page.getByTestId('library-choose');
    await expect(toLibraries).toBeVisible();
    // У клавиши только стрелка: название — в подсказке, чтобы не занимать
    // полосу шапки повторением названия библиотеки.
    await expect(toLibraries).toHaveText('');
    await expect(toLibraries).toHaveAttribute('title', 'Библиотеки');
    await expect(toLibraries).toHaveAttribute('aria-label', 'Библиотеки');
    // Клавиша принадлежит шапке и стоит её участком.
    expect(await page.getByTestId('app-bar').getByTestId('library-choose').count()).toBe(1);

    // В полосе постраничности возврата нет: там только листание.
    await expect(page.getByTestId('library-pagination').getByTestId('library-choose')).toHaveCount(
      0,
    );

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

test('панель раздела стоит справа отдельной колонкой на всю высоту', async ({ page }) => {
  // Панель выбранной библиотеки — не карточка внутри списка, а отдельная
  // колонка справа: полоса управления остаётся слева от неё, а сама панель
  // занимает высоту раздела от края до края.
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await showLibraryBookList(page);
  await page.getByTestId('library-choose').click();
  await page.getByTestId('library-card').waitFor();
  await expect(
    page.getByTestId('libraries-grid').or(page.getByTestId('libraries-view')),
  ).toBeVisible();

  const geometry = await page.evaluate(() => {
    const page_ = document.querySelector('[data-testid="libraries-page"]') as HTMLElement;
    const content = document.querySelector('[data-testid="page-content"]') as HTMLElement;
    const controls = document.querySelector('[data-testid="page-controls"]') as HTMLElement;
    const panel = document.querySelector('[data-testid="library-card"]') as HTMLElement;
    if (!page_ || !content || !controls || !panel) {
      return null;
    }
    const pageBox = page_.getBoundingClientRect();
    const contentBox = content.getBoundingClientRect();
    const controlsBox = controls.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();
    return {
      panelRight: Math.round(pageBox.right - panelBox.right),
      panelWidth: Math.round(panelBox.width),
      pageWidth: Math.round(pageBox.width),
      panelTop: Math.round(panelBox.top - pageBox.top),
      contentRight: Math.round(contentBox.right),
      panelLeft: Math.round(panelBox.left),
      controlsRight: Math.round(controlsBox.right),
      contentLeft: Math.round(contentBox.left),
      controlsLeft: Math.round(controlsBox.left),
    };
  });

  expect(geometry).not.toBeNull();
  // Панель прижата к правому краю раздела и начинается от его верха.
  expect(geometry!.panelRight).toBeLessThanOrEqual(1);
  expect(geometry!.panelTop).toBeLessThanOrEqual(1);
  // Ширина панели — около трети раздела, но не больше трети и не уже пятой.
  expect(geometry!.panelWidth / geometry!.pageWidth).toBeGreaterThan(0.2);
  expect(geometry!.panelWidth / geometry!.pageWidth).toBeLessThan(0.4);
  // Полоса управления и список остались слева от панели, а не над ней.
  expect(geometry!.controlsRight).toBeLessThanOrEqual(geometry!.panelLeft + 1);
  expect(geometry!.contentRight).toBeLessThanOrEqual(geometry!.panelLeft + 1);
  expect(geometry!.contentLeft).toBe(geometry!.controlsLeft);
});

test('клавиша возврата в шапке стоит вплотную к своему месту', async ({ page }) => {
  // Клавиша занимает слот возврата целиком и во всю высоту шапки: она читается
  // участком панели, а не плашкой внутри неё. Ширины взяты по режимам: на узком
  // окне в шапке есть знак приложения, и клавиша стоит за ним; на широком —
  // у самого края шапки.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const result = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="library-choose"]') as HTMLElement;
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

    expect(result.slotIndent, `окно ${width}: клавиша занимает слот возврата`).toBe(0);
    expect(result.height, `окно ${width}: клавиша во всю высоту шапки`).toBe(result.barHeight);
    if (width >= 1024) {
      expect(result.barIndent, `окно ${width}: клавиша у края шапки`).toBe(0);
    }
  }
});
