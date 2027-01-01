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

function djvuBase64(): string {
  return readFileSync(resolve(ROOT, 'tests', 'fixtures', 'carte.djvu')).toString('base64');
}

function multiDjvuBase64(): string {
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

async function installDjvuMock(page: Page, data = djvuBase64()) {
  const files = viewerFiles();
  const entry = viewerEntry();
  await page.addInitScript(
    (payload: { data: string; books: unknown; entry: string; files: unknown }) => {
      (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['djvu'],
          reader_plugin_for_format: () => ({ plugin_id: 'format-djvu', flowing: false }),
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

async function openDjvu(page: Page, data?: string) {
  await installDjvuMock(page, data);
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await content(page).locator('.page canvas').first().waitFor({ timeout: 30000 });
}

test('DjVu открывается плагином страницами с текстовым слоем', async ({ page }) => {
  await openDjvu(page);

  const frame = content(page);
  await expect(frame.locator('.page canvas').first()).toBeVisible();
  await expect(frame.locator('.page')).toHaveCount(1);
  await expect(frame.locator('.textLayer span').first()).toBeAttached();
  await expect(page.getByTestId('reader-zoom')).toHaveText('100%');
  const pageEl = frame.locator('.page').first();
  const widthAt = async () => Math.round((await pageEl.boundingBox())?.width ?? 0);
  expect(await widthAt()).toBe(1344);
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(widthAt).toBe(1344);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
  await expect(page.getByTestId('reader-page-count')).toHaveText('/ 1');
});

test('поиск по книге DjVu: находит текст, показывает список и место по выбору', async ({
  page,
}) => {
  await openDjvu(page);

  await page.getByTestId('reader-search-toggle').click();
  const search = page.getByTestId('reader-search');
  const spans = await content(page).locator('.textLayer span').allTextContents();
  const word =
    spans
      .flatMap((text) => text.trim().split(/\s+/))
      .find((part) => part.length >= 3)
      ?.slice(0, 4) ?? '';
  expect(word.length).toBeGreaterThanOrEqual(2);

  await search.getByRole('textbox', { name: 'Что найти' }).fill(word);

  await expect(search.getByTestId('reader-search-counter')).toHaveText(/\d/);
  await expect(content(page).locator('.page[data-search-active="true"]')).toHaveCount(0);
  const matches = page.getByTestId('search-panel').getByTestId('search-match');
  await expect(matches.first()).toBeVisible();
  await expect(matches.first().getByTestId('search-match-place')).toHaveText(/стр\. \d+/);

  await matches.first().getByTestId('search-match-open').click();
  await expect(content(page).locator('.page[data-search-active="true"]')).toHaveCount(1);
  expect(await content(page).locator('.search-layer').count()).toBe(0);
});

test('масштаб меняет размер страницы DjVu, не сбрасывая номер', async ({ page }) => {
  await openDjvu(page);
  const pageEl = content(page).locator('.page').first();
  const before = await pageEl.boundingBox();
  const zoomBefore = await page.getByTestId('reader-zoom').textContent();
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  await expect.poll(async () => page.getByTestId('reader-zoom').textContent()).not.toBe(zoomBefore);
  await expect
    .poll(async () => (await pageEl.boundingBox())?.width ?? 0)
    .toBeGreaterThan(before?.width ?? 0);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
});

test('тема области чтения перекрашивает страницу DjVu', async ({ page }) => {
  await openDjvu(page);
  const canvas = content(page).locator('.page canvas').first();
  const paperBrightness = () =>
    canvas.evaluate((element) => {
      const source = element as HTMLCanvasElement;
      const context = source.getContext('2d');
      if (!context) {
        return 0;
      }
      const pixel = context.getImageData(0, 0, 1, 1).data;
      return pixel[0] + pixel[1] + pixel[2];
    });
  const light = await paperBrightness();

  await page.getByLabel('Тёмная тема области чтения').click();
  await expect(content(page).locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await expect.poll(paperBrightness).toBeLessThan(light);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
});

test('многостраничная книга держит в разметке только окно страниц', async ({ page }) => {
  await openDjvu(page, multiDjvuBase64());
  const frame = content(page);
  await frame.locator('.page canvas').first().waitFor({ timeout: 30000 });
  const rendered = await frame.locator('.page').count();
  expect(rendered).toBeLessThan(40);
  await expect(frame.locator('.page-spacer')).toHaveCount(2);
  const before = await frame.locator('.page').first().getAttribute('data-page');
  await frame.locator('#viewer').evaluate((element) => {
    element.scrollTop = element.scrollHeight * 0.5;
    element.dispatchEvent(new Event('scroll'));
  });
  await expect
    .poll(async () => frame.locator('.page').first().getAttribute('data-page'))
    .not.toBe(before);
  expect(await frame.locator('.page').count()).toBeLessThan(40);
  await expect(frame.locator('.page canvas').first()).toBeVisible();
});

test('страница открывается по центру области чтения', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await openDjvu(page);
  const frame = content(page);
  await frame.locator('.page canvas').first().waitFor({ timeout: 30000 });
  const geometry = await frame.locator('#viewer').evaluate((element) => {
    const viewer = element as HTMLElement;
    const pageEl = viewer.querySelector('.page') as HTMLElement;
    const viewerBox = viewer.getBoundingClientRect();
    const pageBox = pageEl.getBoundingClientRect();
    return {
      scrollLeft: Math.round(viewer.scrollLeft),
      overflow: Math.round(viewer.scrollWidth - viewer.clientWidth),
      pageCenter: Math.round(pageBox.left + pageBox.width / 2 - viewerBox.left),
      viewerCenter: Math.round(viewer.clientWidth / 2),
    };
  });
  expect(geometry.overflow).toBeGreaterThan(0);
  expect(geometry.scrollLeft).toBe(Math.round(geometry.overflow / 2));
  expect(Math.abs(geometry.pageCenter - geometry.viewerCenter)).toBeLessThanOrEqual(2);
});

test('выделение слов совпадает с видимым текстом', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openDjvu(page, multiDjvuBase64());
  const frame = content(page);
  await frame.locator('.page canvas').first().waitFor({ timeout: 40000 });
  const check = () =>
    frame.locator('#viewer').evaluate(() => {
      const viewer = document.getElementById('viewer') as HTMLElement;
      const viewerBox = viewer.getBoundingClientRect();
      const pageEl = [...viewer.querySelectorAll('.page')].find((el) =>
        el.querySelector('canvas'),
      ) as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const canvasBox = canvas.getBoundingClientRect();
      const ratioX = canvas.width / canvasBox.width;
      const ratioY = canvas.height / canvasBox.height;
      let pixels: Uint8ClampedArray;
      try {
        pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      } catch {
        return null;
      }
      const isInk = (x: number, y: number): boolean => {
        const index = (y * canvas.width + x) * 4;
        if (pixels[index + 3] < 128) {
          return false;
        }
        return (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3 < 100;
      };
      const wordSpans = [...pageEl.querySelectorAll('.textLayer span')].filter((span) => {
        const box = span.getBoundingClientRect();
        return (
          box.top > viewerBox.top + 150 && box.bottom < viewerBox.bottom - 150 && box.width > 25
        );
      });
      if (wordSpans.length < 6) {
        return null;
      }
      const first = wordSpans[0];
      const last = wordSpans[Math.min(10, wordSpans.length - 1)];
      const range = document.createRange();
      range.setStart(first.firstChild as Node, 0);
      range.setEnd(last.firstChild as Node, (last.textContent ?? '').length);
      const selection = window.getSelection() as Selection;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      const bands = [...pageEl.querySelectorAll('.context-selection-band')];
      const selectedSpans = wordSpans.slice(0, Math.min(11, wordSpans.length));
      const coverages: number[] = [];
      for (const span of selectedSpans) {
        const wordBox = span.getBoundingClientRect();
        let band: Element | null = null;
        let bestOverlap = 0;
        for (const item of bands) {
          const box = item.getBoundingClientRect();
          const overlapX = Math.min(box.right, wordBox.right) - Math.max(box.left, wordBox.left);
          const overlapY = Math.min(box.bottom, wordBox.bottom) - Math.max(box.top, wordBox.top);
          if (overlapX <= 0 || overlapY <= 0) {
            continue;
          }
          if (overlapX * overlapY > bestOverlap) {
            bestOverlap = overlapX * overlapY;
            band = item;
          }
        }
        if (!band) {
          continue;
        }
        const box = band.getBoundingClientRect();
        const x0 = Math.max(0, Math.floor((wordBox.left - canvasBox.left) * ratioX));
        const x1 = Math.min(canvas.width - 1, Math.ceil((wordBox.right - canvasBox.left) * ratioX));
        const y0 = Math.max(0, Math.floor((wordBox.top - canvasBox.top) * ratioY));
        const y1 = Math.min(
          canvas.height - 1,
          Math.ceil((wordBox.bottom - canvasBox.top) * ratioY),
        );
        let inside = 0;
        let total = 0;
        for (let y = y0; y <= y1; y += 1) {
          for (let x = x0; x <= x1; x += 1) {
            if (!isInk(x, y)) {
              continue;
            }
            total += 1;
            const cy = y / ratioY + canvasBox.top;
            if (cy >= box.top && cy <= box.bottom) {
              inside += 1;
            }
          }
        }
        if (total > 0) {
          coverages.push(inside / total);
        }
      }
      const heights = new Set<string>();
      for (const span of wordSpans.slice(0, 6)) {
        heights.add(`${span.style.top}|${span.style.height}`);
      }
      return {
        bands: bands.length,
        coverages,
        distinctLineHeights: heights.size,
        selected: selection.toString().trim().slice(0, 30),
      };
    });
  const first = await check();
  expect(first).not.toBeNull();
  expect(first!.selected.length).toBeGreaterThan(5);
  expect(first!.bands).toBeGreaterThan(0);
  expect(first!.coverages.length).toBeGreaterThan(0);
  const worst = Math.min(...first!.coverages);
  expect(worst, JSON.stringify(first!.coverages)).toBeGreaterThan(0.85);
  expect(first!.distinctLineHeights).toBeLessThan(6);
});

test('прокрутка внутри увеличенной страницы дорисовывает низ', async ({ page }) => {
  test.setTimeout(90000);
  await openDjvu(page);
  await page.setViewportSize({ width: 700, height: 500 });
  const frame = content(page);
  await frame.locator('.page canvas').first().waitFor({ timeout: 30000 });
  for (let step = 0; step < 6; step += 1) {
    await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  }
  await expect(page.getByTestId('reader-zoom')).not.toHaveText('100%');
  const coverage = () =>
    frame.locator('#viewer').evaluate((element) => {
      const viewer = element as HTMLElement;
      const viewerBox = viewer.getBoundingClientRect();
      const canvases = Array.from(viewer.querySelectorAll('.page canvas')) as HTMLElement[];
      const covered = canvases.reduce((sum, canvas) => {
        const box = canvas.getBoundingClientRect();
        return (
          sum +
          Math.max(0, Math.min(box.bottom, viewerBox.bottom) - Math.max(box.top, viewerBox.top))
        );
      }, 0);
      const contentBottom = Math.min(
        viewerBox.bottom,
        Math.max(
          ...Array.from(viewer.querySelectorAll('.page')).map(
            (page) => page.getBoundingClientRect().bottom,
          ),
          viewerBox.top,
        ),
      );
      const visible = Math.max(0, contentBottom - viewerBox.top);
      return visible > 0 ? Math.min(1, covered / visible) : 0;
    });

  await expect.poll(coverage, { timeout: 20000 }).toBeGreaterThan(0.9);
  for (const delta of [400, 700]) {
    await frame.locator('#viewer').evaluate((element, step) => {
      element.scrollTop += step;
      element.dispatchEvent(new Event('scroll'));
    }, delta);
    await expect.poll(coverage, { timeout: 20000 }).toBeGreaterThan(0.9);
  }
});

test('рамка слова стоит на его буквах, а не на соседней строке', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openDjvu(page, multiDjvuBase64());
  const frame = content(page);
  await frame.locator('.page canvas').first().waitFor({ timeout: 40000 });
  const measure = () =>
    frame.locator('#viewer').evaluate(() => {
      const viewer = document.getElementById('viewer') as HTMLElement;
      const viewerBox = viewer.getBoundingClientRect();
      const pageEl = [...viewer.querySelectorAll('.page')].find((el) =>
        el.querySelector('canvas'),
      ) as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const canvasBox = canvas.getBoundingClientRect();
      const ratioX = canvas.width / canvasBox.width;
      const ratioY = canvas.height / canvasBox.height;
      const dark = document.documentElement.dataset.readerTheme === 'dark';
      let pixels: Uint8ClampedArray;
      try {
        pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      } catch {
        return null;
      }
      const isInk = (x: number, y: number): boolean => {
        const index = (y * canvas.width + x) * 4;
        if (pixels[index + 3] < 128) {
          return false;
        }
        const luminance = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
        return dark ? luminance > 150 : luminance < 100;
      };
      const spans = [...pageEl.querySelectorAll('.textLayer span')].filter(
        (span) => span.getBoundingClientRect().width > 15,
      ) as HTMLElement[];
      if (spans.length < 10) {
        return null;
      }
      const mask = new Uint8Array(canvas.width);
      for (const span of spans) {
        const box = span.getBoundingClientRect();
        const x0 = Math.max(0, Math.floor((box.left - canvasBox.left) * ratioX));
        const x1 = Math.min(canvas.width - 1, Math.ceil((box.right - canvasBox.left) * ratioX));
        for (let x = x0; x <= x1; x += 1) {
          mask[x] = 1;
        }
      }
      const profile: number[] = [];
      for (let y = 0; y < canvas.height; y += 1) {
        let ink = 0;
        for (let x = 0; x < canvas.width; x += 1) {
          if (mask[x] === 1 && isInk(x, y)) {
            ink += 1;
          }
        }
        profile.push(ink);
      }
      const peak = Math.max(...profile);
      if (peak === 0) {
        return null;
      }
      const floor = peak * 0.12;
      const rows: Array<{ top: number; bottom: number }> = [];
      let start = -1;
      for (let y = 0; y <= profile.length; y += 1) {
        const on = y < profile.length && profile[y] >= floor;
        if (on) {
          if (start < 0) {
            start = y;
          }
        } else if (start >= 0) {
          rows.push({ top: start, bottom: y - 1 });
          start = -1;
        }
      }
      const heights = rows.map((row) => row.bottom - row.top + 1).sort((a, b) => a - b);
      const typical = heights[Math.floor(heights.length / 2)] || 1;
      const real = rows.filter((row) => row.bottom - row.top + 1 >= typical * 0.5);
      if (real.length < 4) {
        return null;
      }
      const steps: number[] = [];
      for (let index = 1; index < real.length; index += 1) {
        steps.push(real[index].top - real[index - 1].top);
      }
      steps.sort((a, b) => a - b);
      const pitch = steps[Math.floor(steps.length / 2)] || typical;
      let ok = 0;
      let byLine = 0;
      const samples: string[] = [];
      for (const span of spans) {
        const box = span.getBoundingClientRect();
        if (box.top < canvasBox.top || box.bottom > canvasBox.bottom) {
          continue;
        }
        if (box.top < viewerBox.top + 20 || box.bottom > viewerBox.bottom - 20) {
          continue;
        }
        const x0 = Math.max(0, Math.floor((box.left - canvasBox.left) * ratioX));
        const x1 = Math.min(canvas.width - 1, Math.ceil((box.right - canvasBox.left) * ratioX));
        if (x1 <= x0) {
          continue;
        }
        const boxCenter = ((box.top + box.bottom) / 2 - canvasBox.top) * ratioY;
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let index = 0; index < real.length; index += 1) {
          let ink = 0;
          for (let y = real[index].top; y <= real[index].bottom && ink <= 8; y += 1) {
            for (let x = x0; x <= x1; x += 1) {
              if (isInk(x, y)) {
                ink += 1;
                if (ink > 8) {
                  break;
                }
              }
            }
          }
          if (ink <= 8) {
            continue;
          }
          const distance = Math.abs((real[index].top + real[index].bottom) / 2 - boxCenter);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = index;
          }
        }
        if (best < 0) {
          continue;
        }
        if (bestDistance > pitch) {
          continue;
        }
        if (bestDistance > pitch * 0.75) {
          byLine += 1;
          if (samples.length < 12) {
            samples.push(
              `${(span.textContent ?? '').trim().slice(0, 6)}|h=${Math.round(box.height * ratioY)}|d=${Math.round(bestDistance)}`,
            );
          }
        } else {
          ok += 1;
        }
      }
      if (ok + byLine === 0) {
        return null;
      }
      return { ok, byLine, pitch: Math.round(pitch / ratioY), samples };
    });
  const check = async () => {
    const result = await measure();
    expect(result).not.toBeNull();
    expect(result!.byLine / (result!.ok + result!.byLine), JSON.stringify(result)).toBeLessThan(
      0.05,
    );
    expect(result!.ok, JSON.stringify(result)).toBeGreaterThan(0);
  };
  await check();
  await page.getByLabel('Тёмная тема области чтения').click();
  await expect(frame.locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await page.waitForTimeout(3000);
  await check();
  for (const zoom of [70, 150]) {
    const current = Number.parseInt(
      (await page.getByTestId('reader-zoom').textContent()) ?? '100',
      10,
    );
    const name = zoom > current ? 'Увеличить масштаб' : 'Уменьшить масштаб';
    for (let index = 0; index < Math.abs(zoom - current) / 10; index += 1) {
      await page.getByRole('button', { name }).click();
    }
    await page.waitForTimeout(3000);
    await check();
  }
});

async function dragInContent(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const iframe = await page.locator('iframe[title="Содержимое книги"]').boundingBox();
  if (!iframe) {
    throw new Error('область содержимого не найдена');
  }
  await page.mouse.move(iframe.x + from.x, iframe.y + from.y);
  await page.mouse.down();
  await page.mouse.move(iframe.x + to.x, iframe.y + to.y, { steps: 8 });
  await page.mouse.up();
}

async function selectedText(page: Page): Promise<string> {
  return content(page)
    .locator('#viewer')
    .evaluate((element) => element.ownerDocument.getSelection()?.toString() ?? '');
}

async function pageGeometry(page: Page) {
  return content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const pageBox = element.getBoundingClientRect();
      const viewerBox = (
        element.ownerDocument.getElementById('viewer') as HTMLElement
      ).getBoundingClientRect();
      const span = element.querySelector('.textLayer span') as HTMLElement | null;
      if (!span) {
        return null;
      }
      const box = span.getBoundingClientRect();
      return {
        page: { x: pageBox.x, y: pageBox.y, right: pageBox.right, bottom: pageBox.bottom },
        viewer: { top: viewerBox.top, bottom: viewerBox.bottom },
        word: { x: box.x, y: box.y, right: box.right, middle: box.y + box.height / 2 },
      };
    });
}

test('протяжка с поля страницы не выделяет текст DjVu', async ({ page }) => {
  await openDjvu(page);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  await dragInContent(
    page,
    { x: geometry!.page.x + 30, y: geometry!.viewer.bottom - 40 },
    { x: geometry!.word.x + 30, y: geometry!.word.middle },
  );
  expect(await selectedText(page)).toBe('');
});

test('протяжка мышью в DjVu открывает меню создания цитаты', async ({ page }) => {
  await openDjvu(page);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  await dragInContent(
    page,
    { x: geometry!.word.x + 4, y: geometry!.word.middle },
    { x: geometry!.word.right - 4, y: geometry!.word.middle },
  );

  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await expect(page.getByTestId('quote-menu').getByTestId('note-color-yellow')).toBeVisible();
});

test('полоса выделения DjVu идёт по строке независимо от её состава', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await openDjvu(page);
  const result = await content(page)
    .locator('.page')
    .first()
    .evaluate((pageEl) => {
      const layer = pageEl.querySelector('.textLayer') as HTMLElement;
      const spans = Array.from(layer.querySelectorAll('span')).filter(
        (span) => span.firstChild && (span.textContent ?? '').trim().length > 1,
      );
      const rows: number[] = [];
      for (const span of spans) {
        const top = span.getBoundingClientRect().top;
        if (!rows.some((row) => Math.abs(row - top) < 6)) {
          rows.push(top);
        }
      }
      const rowOf = (index: number) =>
        spans
          .filter((span) => Math.abs(span.getBoundingClientRect().top - rows[index]) < 6)
          .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      const pitch = Number.parseFloat(layer.dataset.linePitch ?? '');
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
      const context = canvas?.getContext('2d', { willReadFrequently: true }) ?? null;
      const raster = () => {
        if (!canvas || !context) {
          return 0;
        }
        const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 0;
        for (let index = 0; index < data.length; index += 97) {
          hash = (hash * 31 + data[index]) % 1_000_000_007;
        }
        return hash;
      };
      const before = raster();
      const origin = pageEl.getBoundingClientRect();
      const bandOfRow = (index: number) => {
        const row = rowOf(index);
        const order = row
          .map((span) => ({ span, index: spans.indexOf(span) }))
          .sort((a, b) => a.index - b.index);
        const range = pageEl.ownerDocument.createRange();
        range.setStart(order[0].span.firstChild as Node, 0);
        const tail = order[order.length - 1].span;
        range.setEnd(tail.firstChild as Node, (tail.textContent ?? '').length);
        const selection = pageEl.ownerDocument.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        pageEl.ownerDocument.dispatchEvent(new Event('selectionchange'));
        const band = pageEl.querySelector('.context-selection-band');
        const box = band?.getBoundingClientRect() ?? null;
        const letters = row.map((span) => span.getBoundingClientRect());
        return box
          ? {
              top: Math.round(box.top - origin.top),
              height: Math.round(box.height),
              coversLetters: letters.every(
                (letter) => letter.top >= box.top - 1 && letter.bottom <= box.bottom + 1,
              ),
              width: Math.round(box.width),
            }
          : { height: Number.NaN, coversLetters: false, width: 0, top: 0 };
      };
      const single = bandOfRow(1);
      const several = [bandOfRow(1), bandOfRow(2), bandOfRow(3)];
      return { single, several, pitch, painted: raster() !== before };
    });
  expect(result.pitch).toBeGreaterThan(20);
  expect(result.single.height).toBeGreaterThanOrEqual(result.pitch - 2);
  expect(result.single.coversLetters).toBe(true);
  for (const band of result.several) {
    expect(Math.abs(band.height - result.single.height)).toBeLessThanOrEqual(4);
    expect(band.coversLetters).toBe(true);
  }
  expect(result.single.width).toBeGreaterThan(200);
  expect(result.painted).toBe(true);
});

test('двойной щелчок по слову выделяет слово в DjVu', async ({ page }) => {
  await openDjvu(page);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  const iframe = await page.locator('iframe[title="Содержимое книги"]').boundingBox();
  await page.mouse.dblclick(iframe!.x + geometry!.word.x + 8, iframe!.y + geometry!.word.middle);
  expect((await selectedText(page)).trim().length).toBeGreaterThan(0);
  await expect(content(page).locator('.context-selection-layer')).toHaveCount(1);
});

test('правка границы цитаты DjVu не перерисовывает растр страницы', async ({ page }) => {
  await page.addInitScript(() => {
    const counters = { paints: 0 };
    (window as unknown as { __paintCounters?: typeof counters }).__paintCounters = counters;
    const proto = CanvasRenderingContext2D.prototype;
    const drawImage = proto.drawImage;
    proto.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      counters.paints += 1;
      return (drawImage as (...a: unknown[]) => void).apply(this, args);
    };
  });
  await openDjvu(page);
  await page.getByTestId('project-notes-toggle').click();

  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer span')
    .first()
    .evaluate((span) => {
      const doc = span.ownerDocument;
      const range = doc.createRange();
      range.selectNodeContents(span);
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  await content(page).locator('.overlay .note').first().click();
  await page.getByTestId('note-menu').getByRole('button', { name: 'Изменить выделение' }).click();
  const handle = content(page).locator('.note-handle').nth(1);
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();

  const paints = () =>
    content(page)
      .locator('#viewer')
      .evaluate(
        () =>
          (window as unknown as { __paintCounters?: { paints: number } }).__paintCounters?.paints ??
          -1,
      );

  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  const before = await paints();
  for (let step = 1; step <= 12; step += 1) {
    await page.mouse.move(box!.x + box!.width / 2 + step * 5, box!.y + box!.height / 2);
  }
  const after = await paints();
  await expect(content(page).locator('.note-resize-draft')).toHaveCount(1);
  await page.mouse.up();

  expect(before).toBeGreaterThanOrEqual(0);
  expect(after).toBe(before);
});

test('правка цитаты DjVu: клик мимо и Escape возвращают заметку в работу', async ({ page }) => {
  await openDjvu(page);
  await page.getByTestId('project-notes-toggle').click();

  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer span')
    .first()
    .evaluate((span) => {
      const doc = span.ownerDocument;
      const range = doc.createRange();
      range.selectNodeContents(span);
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  const startResize = async () => {
    await content(page).locator('.overlay .note').first().click();
    await page.getByTestId('note-menu').getByRole('button', { name: 'Изменить выделение' }).click();
    await expect(content(page).locator('.note-resize-draft')).toHaveCount(1);
  };

  await startResize();
  const pageBox = (await content(page).locator('.page').first().boundingBox())!;
  await page.mouse.click(pageBox.x + pageBox.width / 2, pageBox.y + pageBox.height - 20);
  await expect(content(page).locator('.note-resize-draft')).toHaveCount(0);

  await content(page).locator('.overlay .note').first().click();
  await expect(page.getByTestId('note-menu')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('note-menu')).toHaveCount(0);

  await startResize();
  await page.keyboard.press('Escape');
  await expect(content(page).locator('.note-resize-draft')).toHaveCount(0);
  await content(page).locator('.overlay .note').first().click();
  await expect(page.getByTestId('note-menu')).toHaveCount(1);
});

test('клавиши книги DjVu обрабатывает реестр приложения', async ({ page }) => {
  await openDjvu(page);
  await content(page).locator('#viewer').click();

  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  await page.keyboard.press('Control+f');

  const search = page.getByTestId('reader-search');
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await expect(content(page).locator('.page canvas').first()).toBeVisible();
});

async function notePixels(page: Page) {
  return content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const pageEl = document.querySelector('.page') as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const note = pageEl.querySelector('.overlay .note') as HTMLElement;
      const pageRect = pageEl.getBoundingClientRect();
      const noteRect = note.getBoundingClientRect();
      const ratio = canvas.width / pageRect.width;
      const context = canvas.getContext('2d');
      if (!context) {
        return [];
      }
      const data = context.getImageData(
        Math.round((noteRect.left - pageRect.left) * ratio),
        Math.round((noteRect.top - pageRect.top) * ratio),
        Math.max(1, Math.round(noteRect.width * ratio)),
        Math.max(1, Math.round(noteRect.height * ratio)),
      ).data;
      const counts = new Map<string, number>();
      for (let offset = 0; offset < data.length; offset += 4) {
        const key = `${data[offset]},${data[offset + 1]},${data[offset + 2]}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([color]) => color);
    });
}

async function addBlueQuote(page: Page) {
  await page.getByTestId('project-notes-toggle').click();
  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer span')
    .first()
    .evaluate((span) => {
      const document = span.ownerDocument;
      const range = document.createRange();
      range.selectNodeContents(span);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await page.getByTestId('quote-menu').getByTestId('note-color-blue').click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
}

test('подсветка заметки DjVu в тёмной теме остаётся цветной', async ({ page }) => {
  await openDjvu(page);
  await addBlueQuote(page);

  const light = await notePixels(page);
  const [r, , b] = light[0].split(',').map(Number);
  expect(b).toBeGreaterThan(r + 40);

  await page.getByTestId('reader-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');

  await expect.poll(async () => notePixels(page)).toEqual(light);
});

test('вспышка заметки DjVu двойная', async ({ page }) => {
  await openDjvu(page);
  await addBlueQuote(page);

  await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const state = { pulses: 0, was: false };
      (window as unknown as { __pulse?: typeof state }).__pulse = state;
      const tick = () => {
        const note = document.querySelector('.page .overlay .note') as HTMLElement | null;
        const on = note?.dataset.flashHidden === 'true';
        if (on && !state.was) {
          state.pulses += 1;
        }
        state.was = on;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  await page.getByTestId('notes-item-link').click();
  await page.waitForTimeout(1200);
  const pulses = await content(page)
    .locator('.page')
    .first()
    .evaluate(() => (window as unknown as { __pulse?: { pulses: number } }).__pulse?.pulses ?? 0);
  expect(pulses).toBe(2);
});
