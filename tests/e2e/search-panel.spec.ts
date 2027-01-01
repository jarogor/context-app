import { expect, test, type Page } from '@playwright/test';
import { addBookToProject, booksPanel, ensureBooksPanel, openCurrentProject } from './project-area';
import { mockFlowingBook } from './plugin-viewer';

function content(page: Page) {
  return page.frameLocator('iframe[title="Содержимое книги"]');
}

function search(page: Page) {
  return page.getByTestId('reader-search');
}

async function openBook(page: Page) {
  await page.goto('/');
  await openCurrentProject(page);
  await addBookToProject(page, 'Демо-книга');
  const picker = page.getByTestId('project-picker-item');
  if (await picker.count()) {
    await picker.first().click();
  }
  await expect(content(page).getByText('Глава 1')).toBeVisible();
}

async function totalFound(page: Page): Promise<number> {
  const counter = search(page).getByTestId('reader-search-counter');
  await expect(counter).toHaveText(/\d/);
  const text = (await counter.textContent()) ?? '';
  return Number(text.replace(/[^\d]/g, ''));
}

test('панель называется «Поиск» и ищет по умолчанию в открытой книге', async ({ page }) => {
  await openBook(page);
  await page.getByTestId('reader-search-toggle').click();

  await expect(page.getByTestId('search-panel').getByTestId('side-panel-header')).toHaveText(
    'Поиск',
  );
  await expect(search(page).getByTestId('reader-search-scope-book')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(search(page).getByTestId('reader-search-scope-all')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('строгость поиска: границы слова и точный регистр сужают выдачу', async ({ page }) => {
  await mockFlowingBook(page, 'epub', [
    { title: 'Глава 1', html: '<h1>Глава 1.</h1><p>Кот спит. кот ест. который тут.</p>' },
  ]);
  await openBook(page);
  await page.getByTestId('reader-search-toggle').click();

  const field = search(page).getByRole('textbox', { name: 'Что найти' });
  const wholeWord = search(page).getByTestId('reader-search-whole-word');
  const caseSensitive = search(page).getByTestId('reader-search-case');

  await field.fill('кот');
  await expect.poll(() => totalFound(page)).toBe(3);
  await expect(wholeWord).toHaveAttribute('aria-pressed', 'false');
  await expect(caseSensitive).toHaveAttribute('aria-pressed', 'false');

  await wholeWord.click();
  await expect(wholeWord).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => totalFound(page)).toBe(2);

  await caseSensitive.click();
  await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => totalFound(page)).toBe(1);

  await wholeWord.click();
  await caseSensitive.click();
  await expect.poll(() => totalFound(page)).toBe(3);
});

test('строки списка показывают вкладку так же, как её полоса', async ({ page }) => {
  await openBook(page);
  await ensureBooksPanel(page);
  await booksPanel(page).getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await page.getByLabel('Название вкладки').fill('Черновик');
  await page.getByLabel('Сохранить').click();
  await expect(page.getByTestId('project-tab')).toHaveText('Черновик · Демо-книга');

  await page.getByTestId('reader-search-toggle').click();
  await search(page).getByRole('textbox', { name: 'Что найти' }).fill('Глава');
  const matches = page.getByTestId('search-panel').getByTestId('search-match');
  await expect(matches.first().getByTestId('search-match-book')).toHaveText(
    'Черновик · Демо-книга',
  );
  const radius = await matches.first().evaluate((el) => getComputedStyle(el).borderRadius);
  expect(radius).not.toBe('0px');
});

test('поиск по всем книгам собирает совпадения вкладок и переходит к вхождению', async ({
  page,
}) => {
  await openBook(page);
  await ensureBooksPanel(page);
  await booksPanel(page).getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  await expect(booksPanel(page).getByTestId('open-books-item')).toHaveCount(2);

  await page.getByTestId('reader-search-toggle').click();
  const field = search(page).getByRole('textbox', { name: 'Что найти' });

  await field.fill('Глава');
  const inBook = await totalFound(page);

  const bookMatches = page.getByTestId('search-panel').getByTestId('search-match');
  await expect(bookMatches).toHaveCount(inBook);

  await search(page).getByTestId('reader-search-scope-all').click();
  const matches = page.getByTestId('search-panel').getByTestId('search-match');
  await expect(matches).toHaveCount(inBook * 2);
  await expect(matches.first().getByTestId('search-match-book')).toHaveText('Демо-книга');

  await expect(matches.first().getByTestId('search-match-preview')).toContainText('Глава');
  await expect(matches.first().getByTestId('search-match-place')).toHaveText(/\d+\s*%/);

  const rows = page.getByTestId('search-panel').getByTestId('search-match-open');
  await search(page).getByTestId('reader-search-next').click();
  await expect(rows.first()).toHaveAttribute('aria-current', 'true');

  await matches.nth(inBook).click();
  await expect(rows.nth(inBook)).toHaveAttribute('aria-current', 'true');
  await expect
    .poll(async () => (await booksPanel(page).locator('[data-active="true"]').textContent()) ?? '')
    .toContain('Демо-книга');
});
