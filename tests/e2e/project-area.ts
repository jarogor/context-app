import { expect, type Page } from '@playwright/test';

/** Кнопка-иконка проекта в верхней панели оболочки. */
export function projectButton(page: Page) {
  return page.getByLabel('Проекты', { exact: true });
}

/** Область проекта: панель проектов и вкладки открытого проекта. */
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
 * Раздел «Библиотека» сразу открывает каталог, а список библиотек стоит
 * панелью, которую открывает кнопка в шапке. Если библиотека ещё не загружена,
 * её выбирают строкой панели.
 */
export async function showLibraryBookList(page: Page) {
  // Открытое окно библиотек закрывается клавишей Escape: клик мимо окна до
  // навигации не доходит, а закрывает только само окно.
  if (
    await page
      .getByTestId('library-switcher')
      .isVisible()
      .catch(() => false)
  ) {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('library-switcher')).toHaveCount(0);
  }
  await page.getByTestId('nav-library').click();
  const books = page.getByTestId('library-page');
  await expect(books).toBeVisible();
  // Библиотека не загружена: каталог пуст, и её выбирают в панели слева.
  // Иначе ждём, пока каталог появится после загрузки активной библиотеки.
  await Promise.race([
    page
      .getByTestId('library-not-selected')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
    page
      .getByTestId('library-grid')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
    page
      .getByTestId('library-list')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
    page
      .getByTestId('library-empty')
      .waitFor({ state: 'visible', timeout: 5000 })
      .catch(() => undefined),
  ]);
  if (
    await page
      .getByTestId('library-not-selected')
      .isVisible()
      .catch(() => false)
  ) {
    // Панель библиотек открывается кнопкой, как остальные панели: без неё не
    // выбрать библиотеку, когда активной ещё нет.
    await ensureLibraryRail(page);
    await page
      .getByTestId('library-switcher-item')
      .filter({ hasText: 'demo-library' })
      .getByTestId('library-open')
      .click();
  }
  await expect(page.getByTestId('library-not-selected')).toHaveCount(0);
}

/** Включение настройки «открывать последний проект при запуске».
 *
 * По умолчанию проект не открывается: его выбирает пользователь. Сценарии,
 * которые проверяют восстановление сохранённого проекта, включают настройку.
 */
export async function enableOpenLastProject(page: Page) {
  await page.addInitScript(() => {
    const globals = window as unknown as {
      __TEXTURE_MOCK_OVERRIDES__?: { handlers?: Record<string, unknown> };
    };
    globals.__TEXTURE_MOCK_OVERRIDES__ ??= {};
    globals.__TEXTURE_MOCK_OVERRIDES__.handlers ??= {};
    globals.__TEXTURE_MOCK_OVERRIDES__.handlers.window_open_last_project = () => true;
  });
}

/** Показ окна библиотек, если оно закрыто: его открывает кнопка-меню в шапке. */
export async function ensureLibraryRail(page: Page) {
  const switcher = page.getByTestId('library-switcher');
  if (await switcher.isVisible().catch(() => false)) {
    return;
  }
  await page.getByTestId('app-context-menu').click();
  await expect(switcher).toBeVisible();
}

/** Показ окна проектов, если оно закрыто.
 *
 * Окно открывает название проекта в шапке. Без выбранного проекта оно открыто
 * сразу и закрывать его нельзя, поэтому нажатие только проверяет состояние.
 */
export async function ensureProjectRail(page: Page) {
  await expect(page.getByTestId('project-area')).toBeVisible();
  const switcher = page.getByTestId('project-switcher');
  if (await switcher.isVisible().catch(() => false)) {
    return;
  }
  await page.getByTestId('project-switcher-open').click();
  await expect(switcher).toBeVisible();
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

/** Закрытие окна проектов, если оно открыто.
 *
 * Выбор проекта закрывает окно сам; сценариям, которые открыли список и
 * передумали, нужно закрыть его явно — как человек нажатием мимо окна.
 */
export async function closeProjectRail(page: Page) {
  const switcher = page.getByTestId('project-switcher');
  // Выбор проекта закрывает окно сам. Если оно уже уходит, нажимать в нём
  // нечего: сначала ждём закрытия, и только потом закрываем клавишей.
  try {
    await expect(switcher).toHaveCount(0, { timeout: 2000 });
  } catch {
    await page.keyboard.press('Escape');
    await expect(switcher).toHaveCount(0);
  }
}

/**
 * Открытие текущего проекта.
 *
 * При запуске проект не открывается: его выбирают строкой панели, которую
 * показывает кнопка в шапке. Если проект уже открыт, помощник ничего не делает.
 */
export async function openCurrentProject(page: Page) {
  await openProjectArea(page);
  // Полоса вкладок есть и без проекта, поэтому открытость проекта
  // определяется его содержимым: приглашение выбора значит, что его нет.
  if (
    !(await page
      .getByTestId('project-not-selected')
      .isVisible()
      .catch(() => false)) &&
    !(await page
      .getByTestId('projects-empty')
      .isVisible()
      .catch(() => false))
  ) {
    return;
  }
  // Окно выбора без проекта открыто само.
  await ensureProjectRail(page);
  const open = page.getByTestId('project-open').first();
  await open.waitFor({ state: 'visible', timeout: 5000 });
  await open.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await closeProjectRail(page);
}

/** Открытие панели быстрого добавления книги в текущем проекте. */
async function openAddBookPanel(page: Page) {
  await openCurrentProject(page);
  // Панель добавления уже открыта — повторное добавление не требует кнопок.
  if (
    await page
      .getByTestId('add-book-panel')
      .isVisible()
      .catch(() => false)
  ) {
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
