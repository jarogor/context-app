import { expect, type Page } from '@playwright/test';

export function projectButton(page: Page) {
  return page.getByLabel('Проекты', { exact: true });
}

export function projectArea(page: Page) {
  return page.getByTestId('project-area');
}

export async function projectAreaVisible(page: Page): Promise<boolean> {
  return projectArea(page)
    .isVisible()
    .catch(() => false);
}

export async function openProjectArea(page: Page) {
  await projectButton(page).waitFor({ state: 'visible' });
  if (!(await projectAreaVisible(page))) {
    await projectButton(page).click();
  }
  await expect(projectArea(page)).toBeVisible();
}

export async function showLibraryBookList(page: Page) {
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
    await ensureLibraryRail(page);
    await page
      .getByTestId('library-switcher-item')
      .filter({ hasText: 'demo-library' })
      .getByTestId('library-open')
      .click();
  }
  await expect(page.getByTestId('library-not-selected')).toHaveCount(0);
}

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

export async function ensureLibraryRail(page: Page) {
  const switcher = page.getByTestId('library-switcher');
  if (await switcher.isVisible().catch(() => false)) {
    return;
  }
  await page.getByTestId('app-context-name').click();
  await expect(switcher).toBeVisible();
}

export async function ensureProjectRail(page: Page) {
  await expect(page.getByTestId('project-area')).toBeVisible();
  const switcher = page.getByTestId('project-switcher');
  if (await switcher.isVisible().catch(() => false)) {
    return;
  }
  await page.getByTestId('project-switcher-open').click();
  await expect(switcher).toBeVisible();
}

export function booksPanel(page: Page) {
  return page.getByTestId('open-books-panel');
}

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

export async function closeProjectRail(page: Page) {
  const switcher = page.getByTestId('project-switcher');
  try {
    await expect(switcher).toHaveCount(0, { timeout: 2000 });
  } catch {
    await page.keyboard.press('Escape');
    await expect(switcher).toHaveCount(0);
  }
}

export async function openCurrentProject(page: Page) {
  await openProjectArea(page);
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
  await ensureProjectRail(page);
  const open = page.getByTestId('project-open').first();
  await open.waitFor({ state: 'visible', timeout: 5000 });
  await open.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await closeProjectRail(page);
}

async function openAddBookPanel(page: Page) {
  await openCurrentProject(page);
  if (
    await page
      .getByTestId('add-book-panel')
      .isVisible()
      .catch(() => false)
  ) {
    return;
  }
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

export async function addBookToProject(page: Page, title: string | RegExp) {
  await openAddBookPanel(page);
  const panel = page.getByTestId('add-book-panel');
  if (typeof title === 'string') {
    await panel.getByRole('textbox').fill(title);
  }
  const item = panel.getByTestId('add-book-item').filter({ hasText: title });
  await item.first().getByTestId('add-book-add').click();
  await expect(page.getByTestId('project-area')).toBeVisible();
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
