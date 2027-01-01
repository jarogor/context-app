import { expect, test } from '@playwright/test';

test('сервер отдаёт статичный экран загрузки до выполнения скриптов', async ({ request }) => {
  const response = await request.get('/');
  const html = await response.text();

  expect(html).toContain('id="boot"');
  expect(html).toContain('boot-spinner');
  expect(html).toContain('context.appearance');
  expect(html).toContain('data-mode');
});

test('статичный экран загрузки следует сохранённой теме', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('context.appearance', JSON.stringify({ theme: 'dark' }));
  });
  await page.route('**/src/**', (route) => route.abort());

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.locator('#boot')).toBeVisible();
});

test('приложение показывает окно после первой отрисовки', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        show_window: () => {
          (window as unknown as { __TEXTURE_WINDOW_SHOWN__?: boolean }).__TEXTURE_WINDOW_SHOWN__ =
            true;
          return null;
        },
      },
    };
  });

  await page.goto('/');
  await expect(page.getByTestId('project-area')).toBeVisible();
  const shown = await page.evaluate(
    () =>
      (window as unknown as { __TEXTURE_WINDOW_SHOWN__?: boolean }).__TEXTURE_WINDOW_SHOWN__ ===
      true,
  );
  expect(shown).toBe(true);
});

test('старт не запрашивает форматы чтения', async ({ page }) => {
  await page.addInitScript(() => {
    const globals = window as unknown as {
      __TEXTURE_MOCK_OVERRIDES__: { handlers: Record<string, unknown> };
      __TEXTURE_INVOKED__?: string[];
    };
    globals.__TEXTURE_INVOKED__ = [];
    globals.__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        reader_formats: () => {
          globals.__TEXTURE_INVOKED__?.push('reader_formats');
          return ['epub'];
        },
      },
    };
  });

  await page.goto('/');
  await expect(page.getByTestId('project-area')).toBeVisible();

  const invoked = await page.evaluate(
    () => (window as unknown as { __TEXTURE_INVOKED__?: string[] }).__TEXTURE_INVOKED__ ?? [],
  );
  expect(invoked).not.toContain('reader_formats');
});
