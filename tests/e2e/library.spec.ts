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
  // Название библиотеки открывает список, кнопка рядом — её свойства. Списка
  // постоянной колонкой больше нет: он живёт в окне.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    const name = page.getByTestId('app-bar').getByTestId('app-context-name');
    await expect(name).toBeVisible();
    await expect(name).toContainText('demo-library');
    await expect(name).toHaveAttribute('title', 'demo-library');
    await expect(name).toHaveAttribute('aria-label', 'Открыть список библиотек');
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

test('название библиотеки — клавиша шапки в покое и при открытом окне', async ({ page }) => {
  // Дефект раньше: открытая панель превращала клавишу в обычную кнопку с
  // акцентной заливкой. Теперь открытость показывает окно, а название в шапке
  // остаётся тем же участком шапки в любом состоянии.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await showLibraryBookList(page);

  const name = page.getByTestId('app-bar').getByTestId('app-context-name');
  const closed = await name.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
  }));
  expect(closed.radius).toBe('8px');

  await name.click();
  await expect(page.getByTestId('library-switcher')).toBeVisible();

  const open = await name.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
  }));
  expect(open.radius).toBe('8px');
});

test('кнопок открытия панелей в шапке больше нет', async ({ page }) => {
  // Панели заменены окнами: постоянной кнопки-переключателя в шапке нет, а
  // название библиотеки стоит первым её участком.
  for (const width of [900, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await showLibraryBookList(page);

    // Кнопки панели библиотек и кнопки свойств в шапке нет: список открывает
    // название, свойства — кнопка рядом с ним.
    await expect(page.getByTestId('library-switcher-open')).toHaveCount(0);
    await expect(page.getByTestId('library-properties')).toHaveCount(0);

    const name = await page.getByTestId('app-context-name').boundingBox();
    const details = await page.getByTestId('app-context-details').boundingBox();
    expect(name).not.toBeNull();
    expect(details).not.toBeNull();
    // Кнопка свойств идёт сразу за названием.
    expect(Math.abs(details!.x - (name!.x + name!.width))).toBeLessThanOrEqual(8);
  }
});

test('название библиотеки показывает её оформление, а рядом кнопка свойств', async ({ page }) => {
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
  await expect(name).toHaveAttribute('aria-label', 'Открыть список библиотек');
  // Значок окрашен цветом библиотеки, без плашки под ним: цвет — на самой
  // иконке, как у значка свойств в списке окна.
  const icon = name.locator('svg').first();
  await expect(icon).toBeVisible();
  const color = await icon.evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe('rgb(0, 124, 228)');
  const box = await icon.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).backgroundColor,
  );
  expect(box).toBe('rgba(0, 0, 0, 0)');

  // Название открывает список, кнопка рядом — свойства этой библиотеки.
  await page.getByTestId('app-context-details').click();
  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});
