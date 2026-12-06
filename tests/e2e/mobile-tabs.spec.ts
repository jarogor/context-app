import { expect, test } from '@playwright/test';
import { ensureProjectRail } from './project-area';

/**
 * Полоса вкладок на телефоне.
 *
 * На узком окне рядом с книгой места нет: вкладки идут полосой под шапкой, а
 * раскладка областей выключается — одна область.
 */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => {
          const raw = window.localStorage.getItem('projects');
          return raw ? JSON.parse(raw) : { projects: [], active_project_id: null };
        },
        save_projects: (payload: unknown) => {
          const projects = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(projects));
          return { ok: true };
        },
      },
    };
  }, ACTIVE_LIBRARY);
});

/** Проект с двумя книгами на телефоне. */
async function phoneProject(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  // Панель проектов открывается кнопкой в шапке, как другие панели.
  await ensureProjectRail(page);
  await page.getByTestId('project-switcher-add').click();
  await page.getByPlaceholder('Новый проект').fill('Проект');
  await page.getByTestId('project-composer-create').click();
  await page.getByTestId('project-tabs').waitFor();

  await page.getByTestId('mobile-tab-add').click();
  await page.getByTestId('add-book-panel').getByTestId('add-book-add').first().click();
  await page.waitForTimeout(500);
  await page.getByTestId('add-book-panel').getByTestId('add-book-add').nth(1).click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('add-book-panel')).toHaveCount(0);
}

test('полоса вкладок показывает состав проекта под шапкой', async ({ page }) => {
  await phoneProject(page);

  const strip = page.getByTestId('mobile-tab-strip');
  await expect(strip).toBeVisible();
  await expect(strip.getByTestId('mobile-tab')).toHaveCount(2);
  await expect(strip.getByTestId('mobile-tab').first()).toContainText('Демо-книга');
});

test('нажатие вкладки делает её активной', async ({ page }) => {
  await phoneProject(page);

  await page.getByTestId('mobile-tab').first().click();

  await expect(page.getByTestId('mobile-tab').first()).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('project-active-title')).toContainText('Демо-книга');
});

test('раскладка областей на телефоне выключена', async ({ page }) => {
  await phoneProject(page);

  await expect(page.getByTestId('project-layout')).toBeHidden();
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
  await expect(page.locator('[data-testid="project-pane"]:visible')).toHaveCount(1);
});
