import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addBookToProject } from './project-area';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function viewerEntry(): string {
  return readFileSync(
    resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-pdf', 'viewer', 'index.html'),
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
  return 'application/octet-stream';
}

function viewerFiles(): Array<{ path: string; mime: string; data: string }> {
  const dir = resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-pdf', 'viewer');
  return readdirSync(dir)
    .sort()
    .map((name) => ({
      path: name,
      mime: viewerMime(name),
      data: readFileSync(resolve(dir, name)).toString('base64'),
    }));
}

function bookBase64(): string {
  return readFileSync(resolve(ROOT, 'tests', 'fixtures', 'annotated.pdf')).toString('base64');
}

function twoLineBookBase64(): string {
  return readFileSync(resolve(ROOT, 'tests', 'fixtures', 'annotated-two-lines.pdf')).toString(
    'base64',
  );
}

const PDF_BOOKS = {
  catalog: {
    books: [
      {
        id: 'demo-pdf',
        title: 'Демо-PDF',
        authors: [],
        tags: [],
        series: [],
        files: [{ kind: 'book', path: 'demo.pdf', format: 'pdf' }],
      },
    ],
  },
};

async function installMock(page: Page, data: string) {
  const files = viewerFiles();
  const entry = viewerEntry();
  await page.addInitScript(
    (payload: { data: string; books: unknown; entry: string; files: unknown }) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['pdf'],
          reader_plugin_for_format: () => 'format-pdf',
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
    { data, books: PDF_BOOKS, entry, files },
  );
}

function content(page: Page) {
  return page.frameLocator('iframe[title="Содержимое книги"]');
}

test('встроенные пометки PDF: в панели есть, на странице — только по запросу', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await expect(content(page).locator('.file-annotation')).toHaveCount(0);

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();

  const rows = panel.getByTestId('properties-annotation-row');
  await expect(rows).toHaveCount(2, { timeout: 30000 });
  await expect(panel.getByTestId('properties-annotations')).toContainText(
    'Highlighted text on page one',
  );
  await expect(panel.getByTestId('properties-annotations')).toContainText('My embedded comment');
  await expect(panel.getByTestId('properties-annotations')).toContainText('Sticky note comment');

  await expect(content(page).locator('.file-annotation')).toHaveCount(0);

  await panel.getByTestId('properties-annotation-toggle').first().check();
  await expect(content(page).locator('.file-annotation')).toHaveCount(1);

  await panel.getByTestId('properties-annotation-toggle').first().uncheck();
  await expect(content(page).locator('.file-annotation')).toHaveCount(0);

  await rows.first().click();
  await expect(content(page).locator('.file-annotation')).toHaveCount(1);
});

test('показ встроенной пометки переживает переключение панелей', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  const toggle = page.getByTestId('project-properties-toggle');
  await toggle.click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  const rows = panel.getByTestId('properties-annotation-row');
  await expect(rows).toHaveCount(2, { timeout: 30000 });

  await panel.getByTestId('properties-annotation-toggle').first().check();
  await expect(content(page).locator('.file-annotation')).toHaveCount(1);

  await toggle.click();
  await expect(panel).toHaveCount(0);
  await expect(content(page).locator('.file-annotation')).toHaveCount(1);
});

test('включение пометки не сдвигает список под указателем', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  await expect(panel.getByTestId('properties-annotation-row')).toHaveCount(2, { timeout: 30000 });

  const bar = panel.getByTestId('properties-annotations-bar');
  await expect(bar).toBeVisible();
  const barBefore = (await bar.boundingBox())!;
  const listBefore = (await panel.getByTestId('properties-annotations').boundingBox())!;
  const rowBefore = (await panel.getByTestId('properties-annotation-row').first().boundingBox())!;

  await panel.getByTestId('properties-annotation-toggle').first().check();
  await page.waitForTimeout(150);

  const barAfter = (await bar.boundingBox())!;
  const listAfter = (await panel.getByTestId('properties-annotations').boundingBox())!;
  const rowAfter = (await panel.getByTestId('properties-annotation-row').first().boundingBox())!;
  expect(Math.round(barBefore.height)).toBe(Math.round(barAfter.height));
  expect(Math.round(listBefore.y)).toBe(Math.round(listAfter.y));
  expect(Math.round(rowBefore.y)).toBe(Math.round(rowAfter.y));
});

test('пометка показывает свой тип меткой над текстом', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  const rows = panel.getByTestId('properties-annotation-row');
  await expect(rows).toHaveCount(2, { timeout: 30000 });

  const first = rows.first();
  const label = first.getByText('Выделение', { exact: true });
  await expect(label).toBeVisible();
  const text = first.getByText('Highlighted text on page one');
  await expect(text).toBeVisible();
  const labelBox = (await label.boundingBox())!;
  const textBox = (await text.boundingBox())!;
  expect(labelBox.y).toBeLessThan(textBox.y);

  const place = first.getByTestId('properties-annotation-place');
  await expect(place).toContainText('Стр. 1');
  const placeBox = (await place.boundingBox())!;
  expect(Math.abs(placeBox.y - labelBox.y)).toBeLessThan(4);
  expect(placeBox.x).toBeGreaterThan(labelBox.x + labelBox.width - 1);
});

test('одна кнопка-глаз показывает и скрывает все пометки', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  await expect(panel.getByTestId('properties-annotation-row')).toHaveCount(2, { timeout: 30000 });
  await expect(content(page).locator('.file-annotation')).toHaveCount(0);

  const visibility = panel.getByTestId('properties-annotations-visibility');
  await visibility.click();
  await expect(visibility).toHaveAttribute('aria-label', 'Скрыть все');
  await expect(content(page).locator('.file-annotation')).toHaveCount(2);

  await visibility.click();
  await expect(visibility).toHaveAttribute('aria-label', 'Показать все');
  await expect(content(page).locator('.file-annotation')).toHaveCount(0);
});

test('щелчок по полосе пометки открывает список пометок у этой записи', async ({ page }) => {
  await installMock(page, bookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  const toggle = page.getByTestId('project-properties-toggle');
  await toggle.click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  await expect(panel.getByTestId('properties-annotation-row')).toHaveCount(2, { timeout: 30000 });
  await panel.getByTestId('properties-annotations-visibility').click();
  await expect(content(page).locator('.file-annotation[data-mark="bar"]')).toHaveCount(1);

  await toggle.click();
  await expect(panel).toHaveCount(0);

  const bar = content(page).locator('.file-annotation[data-mark="bar"]').first();
  await bar.click();

  await expect(page.getByTestId('properties-panel')).toBeVisible();
  await expect(page.getByTestId('properties-tab-annotations')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel.getByTestId('properties-annotation-toggle').first()).toBeChecked();
  await expect(panel.getByTestId('properties-annotation-toggle').nth(1)).not.toBeChecked();
  const status = panel.getByTestId('properties-annotations-status');
  await expect(status).toContainText('1/2');
});

test('полоса пометки на две строки одна и идёт вдоль обеих строк', async ({ page }) => {
  await installMock(page, twoLineBookBase64());
  await page.goto('/');
  await addBookToProject(page, /Демо-PDF/);
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });

  await page.getByTestId('project-properties-toggle').click();
  const panel = page.getByTestId('properties-panel');
  await panel.getByTestId('properties-tab-annotations').click();
  await expect(panel.getByTestId('properties-annotation-row')).toHaveCount(1, { timeout: 30000 });
  await panel.getByTestId('properties-annotations-visibility').click();

  const marks = content(page).locator('.file-annotation[data-mark="bar"]');
  await expect(marks).toHaveCount(1);
  await expect(marks.first()).toHaveAttribute('data-lines', '2');
  const box = (await marks.first().boundingBox())!;
  expect(box.height).toBeGreaterThan(0);
});
