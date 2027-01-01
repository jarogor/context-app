import { expect, test } from '@playwright/test';

import { ensureLibraryRail, ensureProjectRail, showLibraryBookList } from './project-area';

const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { active_library: () => active },
    };
  }, ACTIVE_LIBRARY);
});

test('счётчик поиска стоит внутри поля в каждом разделе', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const expectInsideField = async (counterTestId: string, inputSelector: string) => {
    const field = page.locator('[data-search-field]').filter({ has: page.locator(inputSelector) });
    await expect(field).toHaveCount(1);
    await expect(field.getByTestId(counterTestId)).toBeVisible();
  };

  await ensureProjectRail(page);
  await expectInsideField('projects-counter', 'input[placeholder="Поиск проекта"]');

  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);
  await expectInsideField('libraries-filter-counter', 'input[placeholder="Поиск библиотеки"]');

  await showLibraryBookList(page);
  await expectInsideField('library-counter', 'input[placeholder="Название или автор"]');

  await page.getByTestId('nav-notes').click();
  await page.getByTestId('notes-library').waitFor();
  await expectInsideField('notes-filter-counter', 'input[placeholder="Поиск по заметкам"]');
});
