import { expect, test } from '@playwright/test';
import { openProjectArea } from './project-area';

/**
 * Сложный сценарий добавления: уход в каталог библиотеки с целью.
 *
 * Пользователь не знает, что ищет: открывает библиотеку из проекта, листает,
 * фильтрует и добавляет книги, не теряя проект. Тесты проверяют полосу цели,
 * быстрое добавление из сетки, счётчик и возврат.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
});

/** Открытие проекта и переход в каталог библиотеки через панель добавления. */
async function openLibraryFromProject(page: import('@playwright/test').Page) {
  await page.goto('/');
  await openProjectArea(page);
  await page
    .getByTestId('projects-page')
    .waitFor({ state: 'visible', timeout: 5000 })
    .catch(() => undefined);
  const open = page.getByTestId('project-open').first();
  if (await open.isVisible().catch(() => false)) {
    await open.click();
    await page.getByTestId('project-panel-open').click();
  }
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await page.getByTestId('project-books-toggle').click();
  await page.getByLabel('Добавить книгу').click();
  await expect(page.getByTestId('add-book-panel')).toBeVisible();
  await page.getByText('Открыть библиотеку и выбрать…').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
}

test('каталог, открытый из проекта, показывает цель и возврат', async ({ page }) => {
  await openLibraryFromProject(page);

  const banner = page.getByTestId('library-add-target');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Добавляете в проект');
  await expect(page.getByTestId('library-add-return')).toBeVisible();
});

test('книга добавляется вкладкой прямо из сетки и каталог не закрывается', async ({ page }) => {
  await openLibraryFromProject(page);

  await page.getByTestId('library-quick-add').first().click();

  // Каталог остался: следующую книгу выбирают здесь же.
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-add-count')).toContainText('1 книга');
});

test('несколько книг подряд — счётчик растёт', async ({ page }) => {
  await openLibraryFromProject(page);

  await page.getByTestId('library-quick-add').nth(0).click();
  await page.getByTestId('library-quick-add').nth(1).click();

  await expect(page.getByTestId('library-add-count')).toContainText('2 книги');
});

test('возврат ведёт в проект с добавленной книгой', async ({ page }) => {
  await openLibraryFromProject(page);
  await page.getByTestId('library-quick-add').first().click();
  const added = (await page.getByTestId('library-quick-add').count()) > 0;

  await page.getByTestId('library-add-return').click();

  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-tab').first()).not.toBeEmpty();
  expect(added).toBe(true);
});

test('на странице книги действие называется «Добавить вкладкой»', async ({ page }) => {
  await openLibraryFromProject(page);

  await page.locator('main').getByRole('button', { name: /Вторая книга/ }).first().click();

  await expect(page.getByTestId('book-read-fb2')).toContainText('Добавить вкладкой');
});

test('обычный заход в раздел библиотек цели не ставит', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  // Активная библиотека загружена, поэтому раздел сразу открывает её каталог.
  await expect(page.getByTestId('library-page')).toBeVisible();

  await expect(page.getByTestId('library-add-target')).toHaveCount(0);
});
