import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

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
  expect(searchBox!.y).toBeGreaterThan(addBox!.y + addBox!.height - 1);
});
