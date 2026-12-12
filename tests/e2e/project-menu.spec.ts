import { expect, test } from '@playwright/test';

const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => ({
          projects: [
            {
              id: 'ws-1',
              name: 'Проект',
              created_at_millis: 1_700_000_000_000,
              opened_at_millis: 1_700_000_000_000,
              tabs: [],
              active_tab_id: null,
            },
          ],
          active_project_id: 'ws-1',
        }),
        save_projects: () => ({ ok: true }),
        window_open_tabs_limit: () => 50,
      },
    };
  }, ACTIVE_LIBRARY);
});

test('меню проекта как меню библиотеки', async ({ page }) => {
  await page.goto('/');
  // Без выбранного проекта окно проектов открыто сразу.
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  // Меню проекта стоит в шапке его свойств: их открывают строкой окна.
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-card')).toBeVisible();

  const measure = (label: string) =>
    page.evaluate((ariaLabel) => {
      const button = document.querySelector(`[aria-label="${ariaLabel}"]`);
      if (!button) return null;
      const box = button.getBoundingClientRect();
      const s = getComputedStyle(button);
      return {
        w: Math.round(box.width),
        h: Math.round(box.height),
        pad: `${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}`,
        cls: button.className,
      };
    }, label);

  const projectMenu = await measure('Действия с проектом');

  await page.getByTestId('nav-library').click();
  // Меню действий живёт на шапке свойств библиотеки в окне; свойства открывает
  // значок строки списка, а список — название в шапке раздела.
  await page.getByTestId('app-context-name').click();
  await page.getByTestId('library-properties-open').click();
  await expect(page.getByTestId('library-card')).toBeVisible();
  const libraryMenu = await measure('Действия с библиотекой');
  console.log('БИБЛИОТЕКА:', JSON.stringify(libraryMenu));

  expect(projectMenu).not.toBeNull();
  expect(libraryMenu).not.toBeNull();
  expect(projectMenu!.w).toBe(libraryMenu!.w);
  expect(projectMenu!.h).toBe(libraryMenu!.h);
  expect(projectMenu!.pad).toBe(libraryMenu!.pad);
});
