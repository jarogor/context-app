import { expect, test } from '@playwright/test';
import { addBookToProject, openProjectArea } from './project-area';

/**
 * Заметки в проекте: панель справа от книги.
 *
 * Заметки принадлежат книге, а не вкладке: панель это подписывает, а реестр
 * всех наборов открывается из неё кнопкой.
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

test('панель заметок стоит справа от книги и подписана книгой', async ({ page }) => {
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
  await addBookToProject(page, 'Демо-книга');

  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();

  const reading = await page.getByTestId('project-reading').boundingBox();
  const notes = await page.getByTestId('notes-panel').boundingBox();
  expect(reading).not.toBeNull();
  expect(notes).not.toBeNull();
  // Панель справа: левый край заметок не левее правого края книги.
  expect(reading!.x + reading!.width).toBeLessThanOrEqual(notes!.x + 1);

  await expect(page.getByTestId('notes-panel-shared')).toContainText('Демо-книга');
});

test('из панели заметок открывается реестр всех наборов', async ({ page }) => {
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
  await addBookToProject(page, 'Демо-книга');
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();

  await page.getByTestId('notes-open-registry').click();

  await expect(page.getByTestId('notes-library')).toBeVisible();
});
