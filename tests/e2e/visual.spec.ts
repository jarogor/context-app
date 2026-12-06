import { expect, test } from '@playwright/test';
import { showLibraryBookList } from './project-area';

test('снимок оболочки совпадает с эталоном', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page).toHaveScreenshot('shell.png');
});

test('снимок тёмной темы совпадает с эталоном', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Настройки', { exact: true }).click();

  const settings = page.locator('main');
  await expect(settings.getByTestId('settings-group-heading').first()).toBeVisible();
  await page.getByLabel('Закрыть настройки').click();
  // Тема переключается кнопкой в шапке: светлая → тёмная (одно нажатие).
  await page.getByLabel('Переключить тему', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await expect(page).toHaveScreenshot('shell-dark.png');
});

/** Выбор проекта в диалоге, если он появился при открытии книги. */
async function pickProjectIfAsked(page: import('@playwright/test').Page) {
  const list = page.getByTestId('project-picker-list');
  if (await list.isVisible().catch(() => false)) {
    await page.getByTestId('project-picker-item').first().click();
  }
}

/** Открытие демо-книги вкладкой проекта. */
async function openProjectBook(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
  await page.goto('/');
  // Показ списка книг библиотеки: раздел «Библиотеки» → открытие библиотеки.
  await showLibraryBookList(page);
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await pickProjectIfAsked(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
}

test('снимок строки книги в светлой теме области чтения', async ({ page }) => {
  await openProjectBook(page);
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'light');
  await expect(page.getByTestId('book-bar')).toHaveScreenshot('reader-toolbar-light.png');
});

test('снимок строки книги в тёмной теме', async ({ page }) => {
  await openProjectBook(page);
  await page.getByTestId('reader-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await expect(page.getByTestId('book-bar')).toHaveScreenshot('reader-toolbar-dark.png');
});

test('панель проектов читается в светлой палитре Gruvbox', async ({ page }) => {
  // Регрессия: в Gruvbox строки панели почти совпадали с фоном, и список сливался.
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { theme_palette: () => 'amber' },
    };
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'amber');
  // Панель проектов открывается кнопкой в шапке: снимок показывает её список.
  await page.getByTestId('project-rail-toggle').click();
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  await expect(page).toHaveScreenshot('projects-amber.png');
});

test('снимок страницы книги с несколькими форматами', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
        reader_formats: () => ['pdf'],
        invoke_plugin_operation: () => ({
          catalog: {
            books: [
              {
                id: 'multi',
                title: 'Книга в двух форматах',
                authors: ['Тестовый автор'],
                series: [],
                tags: [],
                files: [
                  { kind: 'book', path: 'multi.fb2', format: 'fb2' },
                  { kind: 'book', path: 'multi.pdf', format: 'pdf' },
                ],
              },
            ],
          },
        }),
      },
    };
  });
  await page.goto('/');
  await showLibraryBookList(page);
  const library = page.locator('main');
  await library.getByRole('button', { name: /Книга в двух форматах/ }).click();
  await expect(library.getByTestId('book-page')).toHaveScreenshot('book-page-formats.png');
});
