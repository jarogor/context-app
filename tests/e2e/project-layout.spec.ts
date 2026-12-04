import { expect, test } from '@playwright/test';
import { addBookToProject } from './project-area';

/**
 * Раскладка областей чтения.
 *
 * Раскладка — свойство проекта: выбранная пользователем она переживает
 * перезапуск и показывает вкладки в порядке проекта, а не сортирует их.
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

/** Создание проекта с тремя открытыми вкладками. */
async function projectWithTabs(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByPlaceholder('Новый проект').fill('Гераклит и Парменид');
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByTestId('project-tabs').waitFor();

  await page.getByTestId('nav-project').click();
  await page.getByTestId('projects-page').waitFor();
  await page.getByTestId('project-open').first().click();
  await page.getByTestId('project-panel-open').click();

  await addBookToProject(page, 'Демо-книга');
  await addBookToProject(page, 'Вторая книга');
  await addBookToProject(page, 'Третья книга');
}

/** Видимые области чтения. */
function visiblePanes(page: import('@playwright/test').Page) {
  return page.locator('[data-testid="project-pane"]:visible');
}

test('одна область показывает только активную вкладку', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-single').click();

  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
  await expect(visiblePanes(page)).toHaveCount(1);
});

test('вкладки рядом делят ширину, друг под другом — высоту', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await expect(visiblePanes(page)).toHaveCount(2);
  const left = await visiblePanes(page).first().boundingBox();
  const right = await visiblePanes(page).nth(1).boundingBox();
  // Рядом — одна высота и разные колонки.
  expect(Math.round(left!.y)).toBe(Math.round(right!.y));
  expect(right!.x).toBeGreaterThan(left!.x + left!.width - 4);
  expect(Math.abs(left!.height - right!.height)).toBeLessThanOrEqual(4);
  expect(left!.width).toBeGreaterThan(200);

  await page.getByTestId('project-layout-rows').click();
  await expect(visiblePanes(page)).toHaveCount(2);
  const top = await visiblePanes(page).first().boundingBox();
  const bottom = await visiblePanes(page).nth(1).boundingBox();
  // Друг под другом — одна ширина и разные строки.
  expect(Math.round(top.x)).toBe(Math.round(bottom.x));
  expect(bottom!.y).toBeGreaterThan(top!.y + top!.height - 4);
});

test('сетка показывает до четырёх областей', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-grid').click();

  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'grid');
  await expect(visiblePanes(page)).toHaveCount(3);
});

test('область подписана вкладкой и переключает активную', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  const heads = page.getByTestId('project-pane-head');
  await expect(heads).toHaveCount(2);
  await expect(heads.first()).toContainText('Демо-книга');

  // Нажатие на полосу первой области делает её вкладку активной в шапке:
  // до нажатия активна третья вкладка, показанная последней.
  await heads.first().click();
  await expect(page.getByTestId('project-active-title')).toContainText('Демо-книга');
});

test('выбранная раскладка переживает перезагрузку', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-grid').click();
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'grid');
  // Сохранение асинхронное: ждём, пока раскладка попадёт в файл.
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('projects')))
    .toContain('"layout":"grid"');

  await page.reload();
  await page.getByTestId('projects-page').waitFor();
  await page
    .getByTestId('project-item')
    .filter({ hasText: 'Гераклит и Парменид' })
    .getByTestId('project-open')
    .click();
  await page.getByTestId('project-panel-open').click();

  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'grid');
});
