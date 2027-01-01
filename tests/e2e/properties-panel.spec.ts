import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addBookToProject } from './project-area';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function viewerEntry(): string {
  return readFileSync(
    resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-djvu', 'viewer', 'index.html'),
    'utf8',
  );
}

function viewerMime(path: string): string {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'html' || extension === 'htm') {
    return 'text/html';
  }
  if (extension === 'mjs' || extension === 'js') {
    return 'text/javascript';
  }
  if (extension === 'wasm') {
    return 'application/wasm';
  }
  if (extension === 'css') {
    return 'text/css';
  }
  return 'application/octet-stream';
}

function viewerFiles(): Array<{ path: string; mime: string; data: string }> {
  const dir = resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-djvu', 'viewer');
  return readdirSync(dir)
    .sort()
    .map((name) => ({
      path: name,
      mime: viewerMime(name),
      data: readFileSync(resolve(dir, name)).toString('base64'),
    }));
}

function bookBase64(): string {
  return readFileSync(resolve(ROOT, 'tests', 'fixtures', 'djvu3spec.djvu')).toString('base64');
}

const DJVU_BOOKS = {
  catalog: {
    books: [
      {
        id: 'demo-djvu',
        title: 'Демо-книга',
        authors: [],
        tags: [],
        series: [],
        files: [{ kind: 'book', path: 'demo-djvu.djvu', format: 'djvu' }],
      },
    ],
  },
};

async function installMock(page: Page, data: string) {
  const files = viewerFiles();
  const entry = viewerEntry();
  await page.addInitScript(
    (payload: { data: string; books: unknown; entry: string; files: unknown }) => {
      const cache: Record<string, { thumbs?: Record<string, string> }> = {};
      (window as unknown as { __PROPERTIES_CACHE__: unknown }).__PROPERTIES_CACHE__ = cache;
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          reader_cache_load: (input: unknown) =>
            cache[(input as { path?: string }).path ?? ''] ?? null,
          reader_cache_save: (input: unknown) => {
            const value = input as {
              path?: string;
              properties?: unknown;
              annotations?: unknown;
              thumbs?: Array<{ page?: number; dataUrl?: string }>;
            };
            const key = value.path ?? '';
            const previous = cache[key] ?? {};
            const thumbs = { ...(previous.thumbs ?? {}) };
            for (const thumb of value.thumbs ?? []) {
              if (thumb.page && thumb.dataUrl) {
                thumbs[String(thumb.page)] = thumb.dataUrl;
              }
            }
            cache[key] = { ...previous, thumbs };
            return true;
          },
          reader_cache_forget: (input: unknown) => {
            delete cache[(input as { path?: string }).path ?? ''];
            return true;
          },
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['djvu'],
          reader_plugin_for_format: () => 'format-djvu',
          reader_viewer: () => payload.entry,
          reader_viewer_files: () => payload.files,
          reader_viewer_file: (input: unknown) => {
            const path = (input as { path?: string }).path ?? '';
            const file = (payload.files as Array<{ path: string; data: string }>).find(
              (item) => item.path === path,
            );
            return { path, data: file?.data ?? '' };
          },
          reader_book_chunk: (input: unknown) => {
            const request = (input ?? {}) as { offset?: number; length?: number };
            const bytes = atob(payload.data);
            const offset = request.offset ?? 0;
            const requested = Math.min(request.length ?? 64 * 1024, 64 * 1024);
            const length = requested - (requested % 3) || requested;
            const slice = bytes.slice(offset, offset + length);
            const next = offset + slice.length;
            return {
              chunk: btoa(slice),
              next,
              total: bytes.length,
              done: next >= bytes.length,
            };
          },
          invoke_plugin_operation: () => payload.books,
          get_projects: () => {
            const raw = window.localStorage.getItem('projects');
            return raw
              ? JSON.parse(raw)
              : {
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
                };
          },
          save_projects: (payloadInput: unknown) => {
            const registry = (payloadInput as { projects?: unknown })?.projects;
            window.localStorage.setItem('projects', JSON.stringify(registry));
            return { ok: true };
          },
        },
      };
    },
    { data, books: DJVU_BOOKS, entry, files },
  );
}

function content(page: Page) {
  return page.frameLocator('iframe[title="Содержимое книги"]');
}

test('на телефоне переход по закладке закрывает панель свойств', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await expect(panel).toBeVisible();

  await panel.getByTestId('properties-tab-bookmarks').click();
  await panel.getByText('Document organization').click();

  await expect(panel).toHaveCount(0);
  await expect(content(page).locator('.page canvas').first()).toBeVisible();
});

test('панель свойств DjVu: встроенные закладки и превью страниц', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await expect(panel).toBeVisible();

  await panel.getByTestId('properties-tab-bookmarks').click();
  const bookmarks = panel.getByTestId('properties-bookmarks');
  await expect(bookmarks.getByTestId('properties-bookmark-row').first()).toBeVisible();
  await expect(bookmarks).toContainText('Introduction');

  await bookmarks.getByText('Document organization').click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('2');

  await panel.getByTestId('properties-tab-pages').click();
  await expect(panel.getByTestId('properties-page').first()).toBeVisible();
  await expect(panel.locator('img').first()).toBeVisible({ timeout: 30000 });

  await expect
    .poll(async () => panel.locator('img').count(), { timeout: 30000 })
    .toBeGreaterThan(12);

  const rendered = await panel.getByTestId('properties-page').count();
  expect(rendered).toBeLessThan(71);
  expect(rendered).toBeGreaterThan(0);

  const body = panel.getByTestId('properties-body');
  await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(async () => {
      const labels = await panel.getByTestId('properties-page').allTextContents();
      return Math.max(...labels.map((label) => Number(label) || 0));
    })
    .toBeGreaterThan(40);

  await panel.getByTestId('properties-page').last().click();
  await expect(page.getByLabel('Текущая страница')).not.toHaveValue('1');
});

test('встроенные пометки PDF не рисуются на странице до запроса', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  await expect(page.getByTestId('properties-tab-annotations')).toHaveCount(0);
});

test('превью покрывают книгу без пропусков, «Обновить» пересоздаёт их', async ({ page }) => {
  test.setTimeout(180000);
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-pages').click();
  const body = panel.getByTestId('properties-body');

  const realized = async () => {
    const labels = await panel.getByTestId('properties-page').allTextContents();
    const images = await panel.locator('img').count();
    return { labels: labels.length, images };
  };

  await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight * 0.45;
  });
  await page.waitForTimeout(6000);

  const coveredUpTo = async () => {
    const missing = await page.evaluate(() => {
      const cache = (
        window as unknown as {
          __PROPERTIES_CACHE__?: Record<string, { thumbs?: Record<string, string> }>;
        }
      ).__PROPERTIES_CACHE__;
      const entry = cache ? Object.values(cache)[0] : undefined;
      const have = new Set(Object.keys(entry?.thumbs ?? {}));
      return Array.from({ length: 30 }, (_, index) => index + 1).filter(
        (page) => !have.has(String(page)),
      );
    });
    return missing;
  };
  await expect.poll(coveredUpTo, { timeout: 60000 }).toEqual([]);

  const missing = await page.evaluate(() => {
    const cache = (
      window as unknown as {
        __PROPERTIES_CACHE__?: Record<string, { thumbs?: Record<string, string> }>;
      }
    ).__PROPERTIES_CACHE__;
    const entry = cache ? Object.values(cache)[0] : undefined;
    const have = new Set(Object.keys(entry?.thumbs ?? {}));
    return Array.from({ length: 20 }, (_, index) => index + 1).filter(
      (page) => !have.has(String(page)),
    );
  });
  expect(missing).toEqual([]);

  for (let step = 0; step < 12; step += 1) {
    await body.evaluate((element) => {
      element.scrollTop = element.scrollTop + element.clientHeight * 0.9;
    });
    await page.waitForTimeout(1200);
  }
  await body.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect.poll(async () => (await realized()).images, { timeout: 40000 }).toBeGreaterThan(10);

  await panel.getByTestId('properties-pages-regenerate').click();
  await expect.poll(async () => (await realized()).images, { timeout: 60000 }).toBeGreaterThan(10);
});
