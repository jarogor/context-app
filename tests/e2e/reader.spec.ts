import { expect, test } from '@playwright/test';
import { hideBooksPanel, projectButton, showLibraryBookList } from './project-area';

/** Ответ активной библиотеки для сценариев проекта. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { active_library: () => active },
    };
  }, ACTIVE_LIBRARY);
});

/** Показ списка книг библиотеки через раздел «Библиотеки». */
async function showLibrary(page: import('@playwright/test').Page) {
  await showLibraryBookList(page);
}

/** Выбор проекта в диалоге, если он появился при открытии книги. */
async function pickProjectIfAsked(page: import('@playwright/test').Page) {
  const list = page.getByTestId('project-picker-list');
  if (await list.isVisible().catch(() => false)) {
    await page.getByTestId('project-picker-item').first().click();
  }
}

/** Открытие книги вкладкой проекта через страницу книги. */
async function openProject(page: import('@playwright/test').Page) {
  await page.goto('/');
  await showLibrary(page);
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await pickProjectIfAsked(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
}

test('открытие книги добавляет вкладку в проект', async ({ page }) => {
  await openProject(page);

  await expect(page.getByTestId('project-tabs')).toBeVisible();
  // Открыто конкретный проект: кнопка проекта в шапке не нажата.
  await expect(projectButton(page)).toHaveAttribute('aria-pressed', 'true');
});

test('проект показывает содержимое книги', async ({ page }) => {
  await openProject(page);

  const reader = page.frameLocator('iframe[title="Содержимое книги"]');
  await expect(reader.getByText('Первый абзац книги.')).toBeVisible();
  await expect(reader.getByText('Глава 2')).toBeVisible();
});

test('шапка проекта оставляет кнопки доступными', async ({ page }) => {
  await openProject(page);

  await expect(page.getByTestId('nav-library')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Настройки' })).toBeVisible();
});

test('масштаб меняет размер текста книги', async ({ page }) => {
  await openProject(page);
  // Книгу рисует плагин: масштаб применяется к её документу, поэтому ждём,
  // пока содержимое появится.
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Первый абзац книги.'),
  ).toBeVisible();

  const html = page.frameLocator('iframe[title="Содержимое книги"]').locator('html');
  const before = await html.evaluate((element) => getComputedStyle(element).fontSize);

  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();

  await expect(page.getByTestId('reader-zoom')).toHaveText('110%');
  // Управление масштабом принадлежит верхней панели чтения.
  await expect(page.getByTestId('book-bar').getByTestId('reader-zoom')).toBeVisible();
  await expect
    .poll(async () => html.evaluate((element) => getComputedStyle(element).fontSize))
    .not.toBe(before);
});

test('масштаб удерживает читаемую строку на месте', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 620 });
  await openProject(page);
  const frameLocator = page.frameLocator('iframe[title="Содержимое книги"]');
  await expect(frameLocator.getByText('Первый абзац книги.')).toBeVisible();
  const body = frameLocator.locator('body');
  const snapshot = (element: HTMLElement) => {
    const document = element.ownerDocument;
    const width = document.defaultView?.innerWidth ?? 0;
    const node = document.elementFromPoint(Math.round(width / 2), 40);
    return {
      text: node?.textContent?.slice(0, 24) ?? '',
      top: node ? node.getBoundingClientRect().top : 0,
    };
  };

  await body.evaluate((element) => {
    element.ownerDocument.scrollingElement?.scrollTo(0, 900);
  });

  const before = await body.evaluate(snapshot);
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  const after = await body.evaluate(snapshot);

  // Строка, читаемая у верха области, остаётся той же и не уезжает.
  expect(after.text).toBe(before.text);
  expect(Math.abs(after.top - before.top)).toBeLessThan(8);
});

test('открытие панели заметок не сбивает читаемое место', async ({ page }) => {
  // Ширина с запасом: панель должна стоять рядом с книгой, а не накрывать её —
  // иначе ширина текста не меняется и проверка ничего не значит.
  await page.setViewportSize({ width: 1600, height: 700 });
  await openProject(page);
  const frameLocator = page.frameLocator('iframe[title="Содержимое книги"]');
  await expect(frameLocator.getByText('Первый абзац книги.')).toBeVisible();
  const body = frameLocator.locator('body');
  const frame = page.locator('iframe[title="Содержимое книги"]');
  const snapshot = (element: HTMLElement) => {
    const document = element.ownerDocument;
    const width = document.defaultView?.innerWidth ?? 0;
    const node = document.elementFromPoint(Math.round(width / 2), 40);
    return {
      text: node?.textContent?.slice(0, 24) ?? '',
      top: node ? node.getBoundingClientRect().top : 0,
    };
  };

  await body.evaluate((element) => {
    element.ownerDocument.scrollingElement?.scrollTo(0, 900);
  });
  // Панель вкладок закрывается перед замером: книге отдано всё место, и
  // сравнение ширины начинается с чистого чтения.
  await hideBooksPanel(page);
  await expect(page.getByTestId('open-books-panel')).toHaveCount(0);

  const before = await body.evaluate(snapshot);
  const widthBefore = await frame.evaluate((element) => element.clientWidth);

  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  // Панель занимает место справа и сужает текст — ждём перестройки.
  await expect
    .poll(async () => frame.evaluate((element) => element.clientWidth))
    .toBeLessThan(widthBefore);

  const after = await body.evaluate(snapshot);
  // Панель меняет ширину текста, но читаемая строка остаётся на месте.
  expect(after.text).toBe(before.text);
  expect(Math.abs(after.top - before.top)).toBeLessThan(30);
});

test('масштаб интерфейса не меняет масштаб текста книги', async ({ page }) => {
  // Книга живёт в изолированном документе и масштабируется своим ползунком.
  // Масштаб интерфейса — про оболочку, книги он не касается.
  await page.setViewportSize({ width: 1600, height: 800 });
  await openProject(page);
  const body = page.frameLocator('iframe[title="Содержимое книги"]').locator('body');
  // Документ книги грузится в `srcdoc`: до его готовности измерения попадали бы
  // в уничтоженный контекст.
  await expect(body.getByText('Первый абзац книги.')).toBeVisible();

  /** Кегль корня книги при текущем масштабе интерфейса. */
  const measure = async () =>
    body.evaluate((element) => {
      const root = element.ownerDocument.documentElement;
      return Number.parseFloat(getComputedStyle(root).fontSize);
    });

  const normal = await measure();

  // Масштаб интерфейса 150% — тем же путём, что и пользователь.
  await page.getByTestId('nav-settings').click();
  await page.getByLabel('Масштаб', { exact: true }).click();
  await page.getByRole('option', { name: '150%' }).click();
  await page.getByRole('button', { name: 'Сохранить' }).first().click();
  await expect(page.locator('html')).toHaveCSS('--ui-scale', '1.5');
  await page.getByLabel('Закрыть настройки').click();

  // Оболочка выросла, книга — нет: её масштаб задаёт только читалка.
  const scaled = await measure();
  expect(scaled).toBe(normal);
});

test('прогресс обновляется при прокрутке книги', async ({ page }) => {
  await openProject(page);

  // Книга нарисована плагином: до готовности содержимого колесо некуда
  // прокручивать, и прогресс оставался бы нулевым.
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Первый абзац книги.'),
  ).toBeVisible();
  const iframe = page.locator('iframe[title="Содержимое книги"]');
  const box = await iframe.boundingBox();
  if (!box) {
    throw new Error('область чтения не найдена');
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 1200);
  await expect
    .poll(async () => {
      const text = await page.getByTestId('reader-progress').textContent();
      return Number.parseInt(text ?? '0', 10);
    })
    .toBeGreaterThan(0);
});

test('переключатель меняет тему области чтения, не трогая тему интерфейса', async ({ page }) => {
  await openProject(page);

  const root = page.locator('html');
  const readerHtml = page.frameLocator('iframe[title="Содержимое книги"]').locator('html');
  await expect(root).toHaveAttribute('data-mode', 'light');
  await expect(root).toHaveAttribute('data-reader-theme', 'light');
  await expect(readerHtml).toHaveAttribute('data-reader-theme', 'light');

  // Переключатель темы принадлежит строке книги.
  const toggle = page.getByTestId('book-bar').getByTestId('reader-theme-toggle');
  await expect(toggle).toBeVisible();

  await toggle.click();

  await expect(root).toHaveAttribute('data-reader-theme', 'dark');
  await expect(readerHtml).toHaveAttribute('data-reader-theme', 'dark');
  // Интерфейсная тема независима и не меняется вместе с областью чтения.
  await expect(root).toHaveAttribute('data-mode', 'light');

  await toggle.click();
  await expect(root).toHaveAttribute('data-reader-theme', 'light');
  await expect(readerHtml).toHaveAttribute('data-reader-theme', 'light');
});

test('поиск по книге: своя панель, короткий запрос не ищется, место выбирает список', async ({
  page,
}) => {
  await openProject(page);
  await page.getByTestId('reader-search-toggle').click();
  const search = page.getByTestId('reader-search');
  const reader = page.frameLocator('iframe[title="Содержимое книги"]');
  const field = search.getByRole('textbox', { name: 'Что найти' });

  // Поиск — своя панель, а не раздел панели книги: книга остаётся видимой
  // рядом, а кнопка книги не зажигается вместе с поиском.
  await expect(page.getByTestId('search-panel')).toBeVisible();
  await expect(page.getByTestId('properties-panel')).toHaveCount(0);
  await expect(page.getByTestId('project-properties-toggle')).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Пока результата нет, счётчика нет вовсе: он не резервирует место справа
  // от поля, и поле тянется до кнопок без пустоты.
  await expect(search.getByTestId('reader-search-counter')).toHaveCount(0);
  const fieldBox = await field.boundingBox();
  const prevBox = await search.getByTestId('reader-search-prev').boundingBox();
  if (!fieldBox || !prevBox) {
    throw new Error('панель поиска не найдена');
  }
  expect(prevBox.x - (fieldBox.x + fieldBox.width)).toBeLessThanOrEqual(16);

  // Одна буква — не запрос: поиск не начинается, списка нет.
  await field.fill('т');
  await expect(page.getByTestId('search-panel').getByTestId('search-match')).toHaveCount(0);

  // Поиск только собирает места: книга не двигается и текст не размечается.
  const progressBefore = await page.getByTestId('book-bar').textContent();
  await field.fill('Глава');
  await expect(search.getByTestId('reader-search-counter')).toHaveText(/\d/);
  await expect(reader.locator('mark.context-search-hit')).toHaveCount(0);
  expect(await page.getByTestId('book-bar').textContent()).toBe(progressBefore);

  // Список найденного показывает книгу и фрагмент; переход делает он.
  const matches = page.getByTestId('search-panel').getByTestId('search-match');
  await expect(matches.first()).toBeVisible();
  await matches.first().getByTestId('search-match-open').click();
  await expect(reader.locator('mark.context-search-hit-active')).toHaveCount(1);

  // Закрытие поиска снимает подсветку: она рабочий слой, а не заметка.
  await page.getByTestId('reader-search-toggle').click();
  await expect(page.getByTestId('reader-search')).toHaveCount(0);
  await expect(reader.locator('mark.context-search-hit')).toHaveCount(0);
});

test('возврат к библиотеке сохраняет состояние', async ({ page }) => {
  await openProject(page);

  // Сложный сценарий ведёт в каталог библиотеки: кнопка внизу панели
  // добавления, а не отдельный раздел меню.
  await expect(page.getByTestId('open-books-panel')).toBeVisible();
  await page.getByLabel('Добавить книгу').click();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
  await page.getByText('Открыть библиотеку и выбрать…').click();

  const library = page.locator('main');
  await expect(library.getByTestId('book-title')).toHaveText('Демо-книга');
  await expect(page.getByTestId('project-area')).toBeHidden();
});

test('со страницы книги можно вернуться к списку', async ({ page }) => {
  await page.goto('/');
  await showLibrary(page);
  const library = page.locator('main');

  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await expect(library.getByTestId('book-title')).toBeVisible();
  await page.getByTestId('library-book-back').click();

  await expect(library.getByText('Демо-книга')).toBeVisible();
  await expect(library.getByText('Вторая книга')).toBeVisible();
});
