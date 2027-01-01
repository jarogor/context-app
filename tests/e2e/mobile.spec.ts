import { expect, test, devices } from '@playwright/test';

const PHONES = ['iPhone SE', 'iPhone 13', 'Pixel 5', 'iPad Mini'];

test('на телефоне меню разделов переезжает в нижнюю навигацию', async ({ page }) => {
  for (const name of PHONES) {
    const device = devices[name];
    await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
    await page.goto('/');
    await page.getByTestId('project-area').waitFor();

    const nav = page.getByTestId('section-nav');
    await expect(nav).toHaveAttribute('data-mobile', 'true');
    await expect(nav).toBeVisible();

    const navBox = await nav.boundingBox();
    const viewport = page.viewportSize()!;
    expect(navBox).not.toBeNull();
    expect(navBox!.y + navBox!.height).toBeGreaterThanOrEqual(viewport.height - 1);

    await expect(page.getByTestId('app-bar').getByTestId('nav-project')).toHaveCount(0);
  }
});

test('на телефоне нижняя навигация даёт все разделы и служебные действия', async ({ page }) => {
  for (const name of PHONES) {
    const device = devices[name];
    await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
    await page.goto('/');
    await page.getByTestId('section-nav').waitFor();

    for (const label of ['Проекты', 'Библиотеки', 'Заметки', 'Настройки']) {
      await expect(
        page.getByTestId('section-nav').getByLabel(label, { exact: true }),
      ).toBeVisible();
    }
    await expect(page.getByTestId('section-nav').getByTestId('nav-theme')).toBeVisible();
  }
});

test.describe('сенсорный экран', () => {
  test('пункты нижней навигации — сенсорные цели не меньше 44px', async ({ browser }) => {
    const context = await browser.newContext({ ...devices['iPhone SE'] });
    const page = await context.newPage();
    await page.goto('/');
    await page.getByTestId('section-nav').waitFor();

    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    expect(coarse).toBe(true);

    const heights = await page
      .getByTestId('section-nav')
      .getByRole('button')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThanOrEqual(5);
    for (const height of heights) {
      expect(height).toBeGreaterThanOrEqual(43.5);
    }
    await context.close();
  });
});

test('нижняя навигация не растягивается на всю высоту области', async ({ page }) => {
  const device = devices['iPhone 13'];
  await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
  await page.goto('/');
  await page.getByTestId('section-nav').waitFor();

  const navBox = await page.getByTestId('section-nav').boundingBox();
  expect(navBox).not.toBeNull();
  expect(navBox!.height).toBeLessThan(120);
  await expect(page.getByTestId('project-area')).toBeVisible();
});

test('на телефоне разделы открываются из нижней навигации', async ({ page }) => {
  const device = devices['Pixel 5'];
  await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
  await page.goto('/');
  await page.getByTestId('section-nav').waitFor();

  const nav = page.getByTestId('section-nav');

  await nav.getByTestId('nav-library').click();
  await expect(nav.getByTestId('nav-library')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('library-page')).toBeVisible();

  await nav.getByTestId('nav-notes').click();
  await expect(nav.getByTestId('nav-notes')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('notes-library')).toBeVisible();

  await nav.getByTestId('nav-project').click();
  await expect(nav.getByTestId('nav-project')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-area')).toBeVisible();
});

test('на телефоне из нижней навигации работают тема и настройки', async ({ page }) => {
  const device = devices['iPhone 13'];
  await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
  await page.goto('/');
  await page.getByTestId('section-nav').waitFor();

  const nav = page.getByTestId('section-nav');

  const themeBefore = await page.locator('html').getAttribute('data-mode');
  await nav.getByTestId('nav-theme').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-mode', themeBefore!);

  await nav.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await expect(page.getByTestId('section-nav')).toBeHidden();
});

test('на телефоне нет горизонтальной прокрутки ни в одном разделе', async ({ page }) => {
  for (const name of ['iPhone SE', 'iPad Mini']) {
    const device = devices[name];
    await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
    for (const section of ['project', 'library', 'notes', 'settings']) {
      await page.goto('/');
      await page.getByTestId('section-nav').waitFor();
      if (section !== 'project') {
        await page.getByTestId(`nav-${section}`).click();
        await page.waitForTimeout(200);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `${name} / ${section}`).toBe(false);
    }
  }
});

test('на планшете в нижней полосе видны короткие подписи разделов', async ({ page }) => {
  const device = devices['iPad Mini'];
  await page.setViewportSize({ width: device.viewport.width, height: device.viewport.height });
  await page.goto('/');
  await page.getByTestId('section-nav').waitFor();

  const project = page.getByTestId('section-nav').getByTestId('nav-project');
  await expect(project).toContainText('Проекты');
  await expect(page.getByTestId('section-nav').getByTestId('nav-library')).toContainText(
    'Библиотеки',
  );
});
