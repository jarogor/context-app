import { expect, test } from '@playwright/test';
import { addBookToProject, openCurrentProject } from './project-area';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
});

test('панель заметок стоит справа от книги и подписана книгой', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);
  await addBookToProject(page, 'Демо-книга');

  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();

  const reading = await page.getByTestId('project-reading').boundingBox();
  const notes = await page.getByTestId('notes-panel').boundingBox();
  expect(reading).not.toBeNull();
  expect(notes).not.toBeNull();
  expect(reading!.x + reading!.width).toBeLessThanOrEqual(notes!.x + 1);

  await expect(page.getByTestId('notes-panel-shared')).toHaveCount(0);
});

test('из панели заметок открывается реестр всех наборов', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);
  await addBookToProject(page, 'Демо-книга');
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();

  await page.getByTestId('notes-open-registry').click();

  await expect(page.getByTestId('notes-library')).toBeVisible();
});
