import { expect, type Page } from '@playwright/test';

/** Кнопка-иконка проекта в верхней панели оболочки. */
export function projectButton(page: Page) {
  return page.getByLabel('Проекты', { exact: true });
}

/** Область проекта: список проектов или вкладки открытого проекта. */
export function projectArea(page: Page) {
  return page.getByTestId('project-area');
}

/**
 * Видна ли область проекта.
 *
 * Проверяется именно видимость области, а не нажатость кнопки в шапке:
 * кнопка активна только в списке проектов, поэтому по ней нельзя судить,
 * открыт ли раздел вообще.
 */
export async function projectAreaVisible(page: Page): Promise<boolean> {
  return projectArea(page)
    .isVisible()
    .catch(() => false);
}

/** Открытие раздела проекта, если он скрыт.
 *
 * Кнопка проекта всегда приводит к списку проектов: когда раздел
 * скрыт (открыт другой), нажатие показывает список, а когда раздел уже открыт —
 * ничего не меняет.
 */
export async function openProjectArea(page: Page) {
  // Готовность оболочки: до её монтирования кнопки и области ещё нет,
  // поэтому проверка видимости до готовности дала бы ложное «скрыто».
  await projectButton(page).waitFor({ state: 'visible' });
  if (!(await projectAreaVisible(page))) {
    await projectButton(page).click();
  }
  await expect(projectArea(page)).toBeVisible();
}

/** Показ списка книг библиотеки.
 *
 * Раздел «Библиотека» открывает книги активной библиотеки, а список библиотек —
 * только когда библиотека ещё не выбрана (или после кнопки «Библиотеки» в полосе
 * управления). Выбор библиотеки в списке только загружает её и показывает
 * сведения в панели; книги открываются нажатием на название в панели.
 */
export async function showLibraryBookList(page: Page) {
  await page.getByTestId('nav-library').click();
  const sources = page.getByTestId('libraries-page');
  const books = page.getByTestId('library-page');
  // Раздел показывает список библиотек; открытие библиотеки сменяет его списком
  // книг. Ждём, пока раздел определится, и выбираем библиотеку, если виден список.
  await Promise.race([
    books.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined),
    sources.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined),
  ]);
  if (await sources.isVisible().catch(() => false)) {
    // Строка списка — кнопка внутри пункта; название в панели тоже кнопка с тем
    // же именем, поэтому выбор идёт по пункту списка.
    await page
      .getByTestId('library-item')
      .filter({ hasText: 'demo-library' })
      .getByRole('button')
      .first()
      .click();
    await page.getByTestId('library-card-open').click();
  }
  await expect(books).toBeVisible();
}

/** Панель списка открытых вкладок. */
export function booksPanel(page: Page) {
  return page.getByTestId('open-books-panel');
}

/** Показ панели списка вкладок, если она скрыта.
 *
 * Список вкладок — единственное место, где виден весь состав проекта,
 * поэтому панель открыта по умолчанию: нажатие кнопки без проверки закрыло бы
 * её, и список пропал бы.
 */
export async function ensureBooksPanel(page: Page) {
  if (
    !(await booksPanel(page)
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByRole('button', { name: 'Вкладки', exact: true }).click();
  }
  await expect(booksPanel(page)).toBeVisible();
}

/** Скрытие панели списка вкладок, если она показана. */
export async function hideBooksPanel(page: Page) {
  if (
    await booksPanel(page)
      .isVisible()
      .catch(() => false)
  ) {
    await page.getByRole('button', { name: 'Вкладки', exact: true }).click();
  }
  await expect(booksPanel(page)).toHaveCount(0);
}

/** Открытие панели быстрого добавления книги в текущем проекте. */
async function openAddBookPanel(page: Page) {
  await openProjectArea(page);
  // Список проектов грузится асинхронно: ждём, пока раздел определится —
  // списком проектов или уже открытыми вкладками.
  await Promise.race([
    page
      .getByTestId('projects-page')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
    page
      .getByTestId('project-tabs')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
  ]);
  const list = page.getByTestId('projects-page');
  if (await list.isVisible().catch(() => false)) {
    const open = page.getByTestId('project-open').first();
    await open.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
    if (await open.isVisible().catch(() => false)) {
      await open.click();
      await page.getByTestId('project-panel-open').click();
    }
  }
  // Панель добавления уже открыта — повторное добавление не требует кнопок.
  if (await page.getByTestId('add-book-panel').isVisible().catch(() => false)) {
    return;
  }
  // Добавление книги живёт в панели вкладок: панели закрыты по умолчанию.
  if (
    !(await page
      .getByTestId('open-books-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-books-toggle').click();
  }
  await page
    .getByRole('button', { name: /Добавить книгу/ })
    .first()
    .click();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
}

/** Добавление книги вкладкой в текущий проект.
 *
 * Простой путь: панель добавления, поиск по названию и «Вкладкой». Так же
 * добавляет книгу пользователь, когда знает, что ищет.
 */
export async function addBookToProject(page: Page, title: string | RegExp) {
  await openAddBookPanel(page);
  const panel = page.getByTestId('add-book-panel');
  // Строковое название — ещё и запрос поиска: список показывает первые
  // совпадения, и нужная книга не теряется среди десятков.
  if (typeof title === 'string') {
    await panel.getByRole('textbox').fill(title);
  }
  const item = panel.getByTestId('add-book-item').filter({ hasText: title });
  await item.first().getByTestId('add-book-add').click();
  await expect(page.getByTestId('project-area')).toBeVisible();
  // Панель добавления лежит поверх книги и закрывается клавишей: тесты
  // работают с составом проекта, и открытый список вкладок — их исходное
  // состояние.
  await page.keyboard.press('Escape');
  if (
    !(await booksPanel(page)
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-books-toggle').click();
  }
  await expect(booksPanel(page)).toBeVisible();
}
