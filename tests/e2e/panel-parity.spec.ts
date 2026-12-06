import { expect, test } from '@playwright/test';

import { ensureLibraryRail, ensureProjectRail } from './project-area';

/** Ответ активной библиотеки для сценариев паритета разделов. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

/**
 * Одинаковое оформление разделов.
 *
 * Проекты и библиотеки устроены одинаково: шапка и полоса проекта одного цвета
 * палитры, клавиши панелей одинаковы, пустые страницы — с одними отступами.
 * Расхождение в этих трёх местах читается как случайная разметка, поэтому оно
 * проверяется сравнением, а не отдельными значениями.
 */
test.describe('общее оформление разделов', () => {
  test('шапка раздела и полоса проекта одного цвета', async ({ page }) => {
    await page.addInitScript((active) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: { active_library: () => active },
      };
    }, ACTIVE_LIBRARY);

    // Проекты: цвет полосы проекта.
    await page.goto('/');
    await expect(page.getByTestId('project-tabs')).toBeVisible();
    const projectBar = await page
      .getByTestId('project-tabs')
      .evaluate((el) => getComputedStyle(el).backgroundColor);

    // Библиотеки: цвет шапки раздела.
    await page.getByTestId('nav-library').click();
    await expect(page.getByTestId('app-bar')).toBeVisible();
    const libraryBar = await page
      .getByTestId('app-bar')
      .evaluate((el) => getComputedStyle(el).backgroundColor);

    expect(libraryBar).toBe(projectBar);
  });

  test('кнопки открытия боковых панелей одинаковы', async ({ page }) => {
    await page.addInitScript((active) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: { active_library: () => active },
      };
    }, ACTIVE_LIBRARY);

    // Проект: клавиша панели во всю высоту полосы.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await ensureProjectRail(page);
    await page.getByTestId('project-rail-toggle').click();
    const project = await page.getByTestId('project-rail-toggle').evaluate((el) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        h: Math.round(box.height),
        radius: style.borderTopLeftRadius,
        padding: `${style.paddingTop} ${style.paddingRight} ${style.paddingBottom} ${style.paddingLeft}`,
      };
    });

    // Библиотека: та же клавиша, то же место шапки.
    await page.getByTestId('nav-library').click();
    await ensureLibraryRail(page);
    const library = await page.getByTestId('library-switcher-open').evaluate((el) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        h: Math.round(box.height),
        radius: style.borderTopLeftRadius,
        padding: `${style.paddingTop} ${style.paddingRight} ${style.paddingBottom} ${style.paddingLeft}`,
      };
    });

    expect(library).toEqual(project);
  });

  test('пустые страницы проекта и библиотеки с одними отступами', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: { active_library: () => null },
      };
    });

    // Проект не выбран: панель проектов открыта, справа — пустое состояние.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('project-not-selected')).toBeVisible();

    /** Отступ пустого состояния внутри колонки и от низа шапки. */
    const offsets = (emptyId: string) =>
      page.evaluate((emptyId) => {
        const empty = document.querySelector(`[data-testid="${emptyId}"]`) as HTMLElement;
        const column = empty.parentElement as HTMLElement;
        const emptyBox = empty.getBoundingClientRect();
        const columnBox = column.getBoundingClientRect();
        const bar = document.querySelector(
          '[data-testid="project-tabs"], [data-testid="app-bar"]',
        ) as HTMLElement;
        const barBox = bar.getBoundingClientRect();
        return {
          top: Math.round(emptyBox.top - (barBox.top + barBox.height)),
          left: Math.round(emptyBox.left - columnBox.left),
        };
      }, emptyId);

    const project = await offsets('project-not-selected');

    // Библиотека не открыта: то же пустое состояние по тем же отступам.
    await page.getByTestId('nav-library').click();
    await expect(page.getByTestId('library-not-selected')).toBeVisible();
    const library = await offsets('library-not-selected');
    expect(library).toEqual(project);
  });
});

test('сведения в свойствах стоят у нижнего края панели', async ({ page }) => {
  // Дефект: сведения шли сразу под названием, и в свойствах оставалась пустая
  // полоса под ними. Данные о сущности прижаты к низу панели — одинаково у
  // проекта и у библиотеки.
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
        library_history_list: () => ({
          entries: [
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: true,
              book_count: 3,
            },
          ],
        }),
      },
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await ensureProjectRail(page);
  await page.getByTestId('project-properties-open').first().click();
  await expect(page.getByTestId('project-card-details')).toBeVisible();

  const project = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="project-switcher"]') as HTMLElement;
    const details = document.querySelector('[data-testid="project-card-details"]') as HTMLElement;
    return {
      gap: Math.round(
        panel.getBoundingClientRect().bottom - details.getBoundingClientRect().bottom,
      ),
      panelBottom: Math.round(panel.getBoundingClientRect().bottom),
    };
  });

  // Библиотека: то же место сведений.
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);
  await page
    .getByTestId('library-switcher-item')
    .first()
    .getByTestId('library-properties-open')
    .click();
  await expect(page.getByTestId('library-card-details')).toBeVisible();
  const library = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="library-switcher"]') as HTMLElement;
    const details = document.querySelector('[data-testid="library-card-details"]') as HTMLElement;
    return {
      gap: Math.round(
        panel.getBoundingClientRect().bottom - details.getBoundingClientRect().bottom,
      ),
      panelBottom: Math.round(panel.getBoundingClientRect().bottom),
    };
  });

  expect(project.gap).toBeLessThanOrEqual(1);
  expect(library.gap).toBeLessThanOrEqual(1);
  expect(library.panelBottom).toBe(project.panelBottom);
});
