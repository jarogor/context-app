import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/**
 * Шапки панелей и полосы управления: главное действие и поиск стоят
 * постоянными местами.
 */
test('библиотеки: поиск под шапкой панели, рядом с добавлением', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  const panel = page.getByTestId('library-switcher');
  const add = panel.getByTestId('library-switcher-add');
  const search = panel.locator('[data-search-field]');

  await expect(add).toBeVisible();
  await expect(search).toBeVisible();

  const [addBox, searchBox] = await Promise.all([add.boundingBox(), search.boundingBox()]);
  // Поиск стоит под шапкой панели: добавление его не сдвигает.
  expect(searchBox!.y).toBeGreaterThan(addBox!.y + addBox!.height - 1);
});

test('заметки: импорт слева, поиск, справа порядок', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByTestId('nav-notes').click();
  await page.getByTestId('notes-library').waitFor();

  const importButton = page.getByRole('button', { name: 'Импорт' });
  const search = page
    .locator('[data-search-field]')
    .filter({ has: page.getByPlaceholder('Поиск по заметкам') });
  const sort = page.getByTestId('notes-library-sort');

  const [importBox, searchBox, sortBox] = await Promise.all([
    importButton.boundingBox(),
    search.boundingBox(),
    sort.boundingBox(),
  ]);
  expect(importBox!.x).toBeLessThan(searchBox!.x);
  expect(searchBox!.x).toBeLessThan(sortBox!.x);
});

test('заметки: на телефоне порядок уходит на вторую строку', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.getByTestId('nav-notes').click();
  await page.getByTestId('notes-library').waitFor();

  const search = page
    .locator('[data-search-field]')
    .filter({ has: page.getByPlaceholder('Поиск по заметкам') });
  const sort = page.getByTestId('notes-library-sort');
  const [searchBox, sortBox] = await Promise.all([search.boundingBox(), sort.boundingBox()]);
  expect(searchBox).not.toBeNull();
  expect(sortBox).not.toBeNull();
  expect(sortBox!.y).toBeGreaterThan(searchBox!.y + searchBox!.height);
});
