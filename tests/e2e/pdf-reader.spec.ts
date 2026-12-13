import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addBookToProject, openCurrentProject } from './project-area';

/** Корень репозитория. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Точка входа модуля рисования плагина PDF.
 *
 * Берётся **развёрнутый ресурс**, который реально грузит приложение, а не
 * исходник: иначе устаревшая сборка плагина оставалась бы незамеченной.
 * Ресурс собирается `scripts/build-wasm-plugins.sh`; сервер тестов
 * (`npm run dev:test`) запускает сборку перед прогоном.
 */
function viewerEntry(): string {
  return readFileSync(
    resolve(ROOT, 'src-tauri', 'resources', 'plugins', 'format-pdf', 'viewer', 'index.html'),
    'utf8',
  );
}

/** MIME-тип файла модуля рисования по расширению (как в ядре приложения). */
function viewerMime(path: string): string {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'html' || extension === 'htm') {
    return 'text/html';
  }
  if (extension === 'mjs' || extension === 'js') {
    return 'text/javascript';
  }
  if (extension === 'css') {
    return 'text/css';
  }
  return 'application/octet-stream';
}

/** Файлы модуля рисования плагина PDF из развёрнутого каталога.
 *
 * Состав берётся из ресурса, который реально грузит приложение: ядро перечисляет
 * каталог модуля целиком, поэтому фикстура тоже читает каталог, а добавление
 * файла (например, собранного `viewer.js`) не требует правок теста.
 */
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

/** Минимальный многостраничный PDF без текстового слоя. */
function buildPdf(pageCount: number): string {
  return buildPdfWithLines(pageCount, false);
}

/** PDF с заданным числом страниц; по желанию — две строки текста на странице. */
function buildPdfWithLines(pageCount: number, twoLines: boolean): string {
  const objects: string[] = [];
  const kids: string[] = [];
  // 1 — каталог, 2 — дерево страниц, далее по три объекта на страницу.
  for (let index = 0; index < pageCount; index += 1) {
    const pageId = 3 + index * 3;
    kids.push(`${pageId} 0 R`);
  }
  objects.push('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj');
  objects.push(`2 0 obj<</Type/Pages/Kids[${kids.join(' ')}]/Count ${pageCount}>>endobj`);
  for (let index = 0; index < pageCount; index += 1) {
    const pageId = 3 + index * 3;
    const contentId = pageId + 1;
    const text = twoLines
      ? `(Page ${index + 1}) Tj 0 -30 Td (Second line) Tj`
      : `(Page ${index + 1}) Tj`;
    const stream = `BT /F1 36 Tf 72 700 Td ${text} ET`;
    objects.push(
      `${pageId} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${contentId} 0 R/Resources<</Font<</F1 ${pageId + 2} 0 R>>>>>>endobj`,
    );
    objects.push(
      `${contentId} 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
    );
    objects.push(`${pageId + 2} 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj`);
  }
  const header = '%PDF-1.4\n';
  const body = objects.join('\n') + '\n';
  return `${header}${body}trailer<</Root 1 0 R>>\n%%EOF`;
}

/** PDF в base64 (как его отдаёт ядро постранично). */
function pdfBase64(pageCount: number): string {
  return Buffer.from(buildPdf(pageCount), 'binary').toString('base64');
}

/** PDF в base64 с двумя строками текста на странице. */
function pdfBase64TwoLines(pageCount: number): string {
  return Buffer.from(buildPdfWithLines(pageCount, true), 'binary').toString('base64');
}

/** PDF-абзац из четырёх строк по несколько слов (для выделения двойным кликом).
 *
 * Слова разделены пробелами внутри одной строки текстового слоя: в слое pdf.js
 * строка — один инлайн-кусок, поэтому выбор блока движком тянется от её начала.
 */
function pdfBase64Paragraph(): string {
  const lines = [
    'The quick brown fox jumps over',
    'the lazy dog while another line',
    'of text follows here to make a',
    'paragraph of several lines long',
  ];
  let stream = 'BT /F1 18 Tf 60 700 Td 22 TL\n';
  lines.forEach((line, index) => {
    stream += index === 0 ? `(${line}) Tj\n` : `T* (${line}) Tj\n`;
  });
  stream += 'ET';
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    `4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
  ];
  const raw = `%PDF-1.4\n${objects.join('\n')}\ntrailer<</Root 1 0 R>>\n%%EOF`;
  return Buffer.from(raw, 'binary').toString('base64');
}

/** PDF из одной страницы заданного размера (в пунктах) с текстом у левого края. */
function pdfBase64Sized(width: number, height: number): string {
  const objects: string[] = [];
  const stream = `BT /F1 36 Tf 36 ${height - 92} Td (Wide page sample text) Tj ET`;
  objects.push('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj');
  objects.push('2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj');
  objects.push(
    `3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj`,
  );
  objects.push(`4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`);
  objects.push('5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj');
  const raw = `%PDF-1.4\n${objects.join('\n')}\ntrailer<</Root 1 0 R>>\n%%EOF`;
  return Buffer.from(raw, 'binary').toString('base64');
}

/** PDF-«скан»: изображение с полосами-«буквами» и невидимый (`rendering mode
 *  3`) текстовый слой, спозиционированный короче растра.
 *
 * Воспроизводит файлы из обращения: видимый текст — растр, а невидимый слой не
 * доходит до правого края строки. «Буквы» растра — полосы без промежутков в
 * размер пробела, поэтому правый край строки однозначен, а невидимый текст
 * явно короче него (сжимается `Tz`).
 */
function pdfScanBase64(): string {
  const width = 128;
  const height = 32;
  const image = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = x % 8 < 4 ? 0 : 255;
      const offset = (y * width + x) * 3;
      image[offset] = value;
      image[offset + 1] = value;
      image[offset + 2] = value;
    }
  }
  const content = 'q 128 0 0 32 30 80 cm /Im1 Do Q BT 3 Tr /F1 34 Tf 90 Tz 44 92 Td (Sample) Tj ET';
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>/XObject<</Im1 6 0 R>>>>>>endobj',
    `4 0 obj<</Length ${content.length}>>stream\n${content}\nendstream endobj`,
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
    `6 0 obj<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Length ${image.length}>>stream\n`,
  ];
  const head = Buffer.from(`%PDF-1.4\n${objects.join('\n')}`, 'binary');
  const tail = Buffer.from('\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF', 'binary');
  return Buffer.concat([head, image, tail]).toString('base64');
}

/** Встроенный в фикстуру TrueType-шрифт (subset Liberation Sans).
 *
 * Метрики глифов намеренно неравномерны: встроенный шрифт заведомо расходится с
 * запасным, которым pdf.js раскладывает невидимый слой. Так в любом движке
 * (включая Chromium браузерных тестов) видно, что слой строится встроенным
 * шрифтом страницы, а не подстановкой. Данные получены `fontTools` из
 * `node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf`; контуры
 * сохранены, чтобы браузер загрузил шрифт.
 */
const PDF_EMBEDDED_FONT_BASE64 = [
  'AAEAAAAHAEAAAgAwY21hcAF1AlAAAAEwAAAAZGdseWYahU8QAAABtAAABeJoZWFkDAfsrQAAAHwAAAA2aGhlYQrKByAAAAC0',
  'AAAAJGhtdHgrdwAAAAAA+AAAADhsb2NhC88KUQAAAZQAAAAebWF4cABrAeEAAADYAAAAIAABAAAAARHr/sYMGl8PPPUAHwgA',
  'AAAAAL8a/4AAAAAA5vKS6P5g/10IZwQAAAAACAACAAAAAAAAAAEAAAQA/10AAAjA/mD+9AhnAAEAAAAAAAAAAAAAAAAAAAAO',
  'AAEAAAAOAVIAVACMAAUAAQAAAAAAAAAAAAAAAAADAAIB4AAAAmkAAALyAAADewAABAQAAAIhAAACqgAAAzMAAAO8AAAERQAA',
  'AmIAAALrAAADdAAAA/0AAAAAAAIAAAADAAAAFAADAAEAAAAUAAQAUAAAABAAEAADAAAAYQBlAGcAaQBuAHUAef//AAAAYQBk',
  'AGcAaQBsAHIAef///6D/nv+d/5z/mv+X/5QAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAFsApwDhAUEBVAFgAbEB5wIWAmQChwK+',
  'AvEAAAACAFf/7ARzBE4AMgBBAAAFIiY1ND4CPwE1NC4CIyIOAgcnPgMzMhYVERQWMzI2NxUOASMiLgInIw4DJzI+Aj0BBw4D',
  'FRQWAZ6jpFGDqFfzHDpXOzRUPiYGvAo4Z5tuzM4qOw8eDiJDJjNJLhgDBh1FXHUjVoFVKsVCd1o1XxSslmuJTh4CBDtDXjob',
  'DydDMxFAa04ru7H+LlBRBANwCAgbN1E2NFQ7IIc/YnQ1WQQBETJaSVhgAAIAVv/sA+8FzAAfADMAACUOASMiAhEQITIWFzM0',
  'LgE0NREzERQeAhcjLgM1ARQeAjMyPgI1NC4CIyIOAgM1MqV6zcEBjnukMgIBAbQBAgIBrAIDAwL92hw+YEVHbUkmJkprRkJg',
  'QB+uaFoBFAEYAjZaYgorLyoJAaP7EydIPCsJCiUwNRoBcHCgZzAuZ6Z4c59iKy5mowAAAgBX/+wEGAROABwAJQAAARQeAjMy',
  'NjcXDgMjIgIRND4CMzIeAh0BJy4BIyIOAgcBFCNJclB1jRmeET1mmWzw+0yEsGSIt28vug+Qhy1jVDoEAfdVj2c5XkgtLVtJ',
  'LwEeARqY04Q7WJvSehiKq50dSn9iAAACAFb+VwPvBEsAMQBFAAABIi4CJzceATMyPgI9ASMOAyMiLgI1ND4CMzIWFzM0PgI3',
  'Mw4DFREUBhM0LgIjIg4CFRQeAjMyPgICJF2QZkAOtRJ7ZD1kRiYCFDtVcEhnk10rK2Gbb3OpLgIDAwQCqwECAgHfLDFQZzZF',
  'Y0EfH0BiRDZnUjL+VyZHYjwaS1EiS3hWrilLOiNFis2HgtCRTWlhGT43KAMJKzxJJ/zF4+UDxnGhZjAwZ6FwdZ9iKi5kngAC',
  'AIkAAAE9BcwAAwAHAAATNTMVAxEzEYm0tLQFIKys+uAEOvvGAAEAigAAAT4FzAADAAAzETMRirQFzPo0AAEAiAAABiMETgA7',
  'AAAhETQuAiMiDgIVESMRNC4CJzMeAxUzPgMzMhYXMz4DMzIeAhURIxE0LgIjIg4CFREDABQvTDc5XEEjswECAgGqAQIDAgMY',
  'OEthQHuPHAMYPFBkQFJ3TCSyFC9MNzlcQSMCrk9qQRstVX1R/Y0DUyJLQzAHBSw5OxQvTDUdYmsvTDUdLFyRZP0vAq5PakEb',
  'K1R+U/2NAAEAiAAAA+4ETgAlAAAhETQuAiMiDgIVESMRNC4CJzMeAxUzPgMzMh4CFREDORc0VT9AZ0kotAECAgGqAQIDAgMa',
  'PlJqRlqCVCcCrk9qQRstVX1R/Y0DUyJLQzAHBSw5OxQvTDUdLFyRZP0vAAEAiAAAAogETgAfAAAzETQuAiczHgMVMz4DMzIW',
  'FxUuASMiDgIVEY4BAgIBqgEDAwEEEys6UDkWKAsSMB4+VzcaAz4iR0I6Fxc7PjkUPls7HQcDpQUFOGOJUf3MAAABADn/7AO2',
  'BEsANwAAARQOAiMiLgInNx4BMzI+AjU0LgInLgM1NDYzMhYXBy4DIyIGFRQeAhceBQO2O3CjaV6Xck0SnxeQgDphRicuUnVG',
  'QYBnQNPKs9McogkwRFUuenQrTWxBK1pVSzghAStMd1ErHUBpTB9XURAnQTAxPyofExEqRWZNlJt+ixQqOSMPSkssOScdEAsZ',
  'Iy9CWAABAB//8AIqBSwAFgAAJQ4BIyI1ESM1MzczFTMVIxEUFjMyNjcCKilVONh9hDV4yMgzPxoxHQgLDfUC0oPy8oP9VU4/',
  'CAYAAQCF/+wD6wQ6ACUAAAERFB4CMzI+AjURMxEUHgIXIy4DNSMOAyMiLgI1EQE6FzRVP0BnSSi0AQICAaoBAgMCAxo+UmpG',
  'WoJUJwQ6/VJPakEbLVV9UQJz/K0iS0MwBwUsOTsUL0w1HSxckGUC0QABAAX+VwP8BDoAHwAAIQ4DIyImJzUeATMyNj8BATMT',
  'HgMXPgM3EzMCXCZPYnhOIjogEzART4gzEf5TwOQKHx8YAgMXHR4K1L5inW87BAeHAwN2gSsENf2qG1paSAkLQVBSHgJqAAAA',
].join('');

/** PDF-«цифровая страница» со встроенным шрифтом.
 *
 * Две строки `misunderstandingly` набраны встроенным (не подстановочным)
 * TrueType-шрифтом с неравномерными метриками, метрики его вертикали занижены
 * (`hhea` в шрифте: ascender 0.5 кегля, descender 0.08 кегля). Слово
 * `understandingly` начинается с индекса 3; границы слова в пунктах вычисляются
 * из массива ширин `/Widths` (в единицах 1/1000 кегля, кегль 24 pt, начало
 * строки `x = 60`). Межстрочный шаг — 24 pt: он **меньше** высоты строки
 * запасного семейства (`serif`/`sans-serif`), поэтому полосы выделения и
 * цитаты соседних строк перекрываются, только если встроенному шрифту возвращены
 * вертикальные метрики запасного (см. `applyFallbackMetrics` во вьюере).
 */
function pdfEmbeddedFontBase64(): string {
  const font = Buffer.from(PDF_EMBEDDED_FONT_BASE64, 'base64');
  // Ширины глифов символов 97…121 (a…z) в единицах 1/1000 кегля.
  const widths = [
    301, 0, 0, 368, 435, 0, 502, 0, 266, 0, 0, 333, 400, 467, 0, 0, 0, 534, 298, 365, 432, 0, 0, 0,
    499,
  ];
  const content =
    'BT /F1 24 Tf 60 700 Td (misunderstandingly) Tj 0 -24 Td (misunderstandingly) Tj ET';
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    `4 0 obj<</Length ${content.length}>>stream\n${content}\nendstream endobj`,
    `5 0 obj<</Type/Font/Subtype/TrueType/BaseFont/AAAAAA+Mini/FirstChar 97/LastChar 121/Widths[${widths.join(' ')}]/FontDescriptor 6 0 R/Encoding/WinAnsiEncoding>>endobj`,
    `6 0 obj<</Type/FontDescriptor/FontName/AAAAAA+Mini/Flags 32/FontBBox[0 0 1000 1000]/ItalicAngle 0/Ascent 500/Descent -80/CapHeight 500/StemV 80/FontFile2 7 0 R>>endobj`,
    `7 0 obj<</Length ${font.length}/Length1 ${font.length}>>stream\n`,
  ];
  const head = Buffer.from(`%PDF-1.4\n${objects.join('\n')}`, 'binary');
  const tail = Buffer.from('\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF', 'binary');
  return Buffer.concat([head, font, tail]).toString('base64');
}

/** Каталог с книгой формата pdf, обслуживаемой плагином проекта. */
const PDF_BOOKS = {
  catalog: {
    books: [
      {
        id: 'demo-pdf',
        title: 'Демо-книга',
        authors: [],
        tags: [],
        series: [],
        files: [{ kind: 'book', path: 'demo-pdf.pdf', format: 'pdf' }],
      },
    ],
  },
};

/** Установка мока: плагин PDF и книга формата pdf. */
async function installPdfMock(page: Page, pageCount: number, twoLines = false, data?: string) {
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
            // Как и ядро, порция выравнивается по трём байтам: тогда
            // её base64 без паддинга и содержимое собирается склейкой.
            const requested = Math.min(request.length ?? 5, 5);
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
    {
      data: data ?? (twoLines ? pdfBase64TwoLines(pageCount) : pdfBase64(pageCount)),
      books: PDF_BOOKS,
      entry,
      files,
    },
  );
}

/** Открытие PDF вкладкой проекта. */
async function openPdf(page: Page, pageCount: number, twoLines = false, data?: string) {
  await installPdfMock(page, pageCount, twoLines, data);
  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  // Готовность области содержимого: страницы построены, первая отрисована.
  await content(page).locator('.page canvas').first().waitFor({ timeout: 20000 });
}

/** Область содержимого плагина. */
function content(page: Page) {
  return page.frameLocator('iframe[title="Содержимое книги"]');
}

/** Приведение области чтения к заданному уровню шкалы масштаба.
 *
 * Шаг кнопок — не фиксированные 10 %: панель идёт по общей лестнице уровней, где
 * на краях диапазона шаг крупнее. Хелпер читает фактический масштаб и жмёт кнопку
 * в нужную сторону, пока не достигнет цели.
 */
async function setZoom(page: Page, target: number) {
  const readZoom = async () =>
    Number(((await page.getByTestId('reader-zoom').textContent()) ?? '100').replace('%', ''));
  const bigger = page.getByRole('button', { name: 'Увеличить масштаб' });
  const smaller = page.getByRole('button', { name: 'Уменьшить масштаб' });
  let current = await readZoom();
  while (current !== target) {
    const before = current;
    if (current < target) {
      await bigger.click();
    } else {
      await smaller.click();
    }
    await expect.poll(readZoom).not.toBe(before);
    current = await readZoom();
  }
  // Подпись масштаба меняется сразу, а содержимое получает масштаб склеенной
  // серией (см. `createZoomCoalescer`): ждём, пока страница отрисуется в новом
  // масштабе, иначе дальнейшие замеры попадут в промежуточное состояние.
  await waitForZoomRendered(page);
}

/** Ожидание отрисовки страниц в применённом масштабе.
 *
 * Ждётся не только стабильная ширина страницы (она выставляется сразу при смене
 * масштаба), но и готовый растр: иначе на медленной машине замеры попадали в
 * страницу без канваса, и проверка ничего не проверяла.
 */
async function waitForZoomRendered(page: Page) {
  await content(page)
    .locator('#viewer')
    .evaluate(
      () =>
        new Promise<void>((resolve) => {
          // Два кадра подряд с неизменной шириной страницы и готовым канвасом:
          // отрисовка завершена и размер стабилен.
          let previous = -1;
          let stable = 0;
          const step = () => {
            const pageEl = document.querySelector('.page') as HTMLElement | null;
            const width = pageEl ? Math.round(pageEl.getBoundingClientRect().width) : -1;
            const drawn = pageEl?.querySelector('canvas') !== null;
            stable = width === previous && width > 0 && drawn ? stable + 1 : 0;
            previous = width;
            if (stable >= 3) {
              resolve();
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
    );
}

/** Отклонение канваса страницы от пиксельной сетки устройства. */
async function canvasDeviceAlignment(page: Page) {
  return content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const canvas = element.querySelector('canvas');
      if (!(canvas instanceof HTMLCanvasElement)) {
        return null;
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const residual = (value: number) => Math.abs(value * dpr - Math.round(value * dpr));
      return {
        backingW: Math.abs(canvas.width - rect.width * dpr),
        backingH: Math.abs(canvas.height - rect.height * dpr),
        left: residual(rect.left),
        top: residual(rect.top),
        width: residual(rect.width),
        height: residual(rect.height),
      };
    });
}

/** Наибольшее отклонение канваса от сетки устройства. */
async function alignmentError(page: Page) {
  const value = await canvasDeviceAlignment(page);
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(value.backingW, value.backingH, value.left, value.top, value.width, value.height);
}

/** Возврат на область проекта после перезагрузки. */
async function reopenProject(page: Page) {
  await openCurrentProject(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
}

test('PDF открывается плагином проекта страницами', async ({ page }) => {
  await openPdf(page, 3);

  const frame = content(page);
  await expect(frame.locator('.page canvas').first()).toBeVisible();
  await expect(frame.locator('.page')).toHaveCount(3);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
  await expect(page.getByTestId('reader-page-count')).toHaveText('/ 3');
});

test('поиск по книге PDF: находит текст, показывает список мест и не двигает книгу', async ({
  page,
}) => {
  // Большая книга: поиск обязан начинать с текущей страницы и показывать
  // найденное, не дожидаясь разбора всех страниц.
  await openPdf(page, 120);

  await page.getByTestId('reader-search-toggle').click();
  const search = page.getByTestId('reader-search');
  const started = Date.now();
  await search.getByRole('textbox', { name: 'Что найти' }).fill('Page 90');

  // Найденное приходит быстро, но книгу не двигает и не размечает: место
  // выбирает читатель строкой списка в панели.
  await expect(search.getByTestId('reader-search-counter')).toHaveText(/\d/);
  expect(Date.now() - started).toBeLessThan(5000);
  // Книга стоит там, где читатель её оставил: поиск место не выбирает.
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
  await expect(content(page).locator('.search-layer')).toHaveCount(0);
  await expect(
    page.getByTestId('search-panel').getByTestId('search-match').first(),
  ).toBeVisible();
  // У страничной книги место — номер страницы: по нему видно, где искать.
  await expect(
    page.getByTestId('search-panel').getByTestId('search-match-place').first(),
  ).toHaveText('стр. 90');

  // Переход по строке списка открывает страницу вхождения и подсвечивает
  // только его: найденное — отдельный слой полос над растром, а не разметка
  // внутри прозрачного текстового слоя.
  await page
    .getByTestId('search-panel')
    .getByTestId('search-match-open')
    .first()
    .click();
  await expect.poll(async () => page.getByLabel('Текущая страница').inputValue()).toBe('90');
  const layer = content(page).locator('.search-layer');
  await expect(layer.locator('.search-hit-active')).toHaveCount(1);
  expect(await content(page).locator('.textLayer mark').count()).toBe(0);
  // Полосы смешиваются с растром наложением и текст не закрывают.
  const blend = await layer.evaluate((el) => getComputedStyle(el as HTMLElement).mixBlendMode);
  expect(blend).toBe('multiply');
  const activeColor = await layer
    .locator('.search-hit-active')
    .first()
    .evaluate((el) => getComputedStyle(el as HTMLElement).backgroundColor);
  // Заливка полупрозрачна: выделение показывает место, а не закрывает текст.
  const alpha = Number((activeColor.match(/[\d.]+/g) ?? [])[3] ?? 1);
  expect(alpha).toBeLessThan(0.8);

  // В тёмной теме подсветка другого оттенка и наложения: жёлтая сливалась с
  // цветом текста по светлоте.
  await page
    .getByTestId('book-bar')
    .getByRole('button', { name: 'Тёмная тема области чтения' })
    .click();
  await expect
    .poll(async () => layer.evaluate((el) => getComputedStyle(el as HTMLElement).mixBlendMode))
    .toBe('screen');
  // В тёмной теме тон — синий: синий канал выше красного, в отличие от
  // жёлтого в светлой.
  const darkColor = await layer
    .locator('.search-hit')
    .first()
    .evaluate((el) => getComputedStyle(el as HTMLElement).backgroundColor);
  const channels = (darkColor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  expect(channels[2]).toBeGreaterThan(channels[0]);

  // Интерфейс живой после поиска: масштаб отвечает сразу.
  const zoom = page.getByTestId('reader-zoom');
  const before = await zoom.textContent();
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  await expect.poll(async () => zoom.textContent()).not.toBe(before);
});

test('масштаб идёт по обратимой шкале уровней', async ({ page }) => {
  await openPdf(page, 3);
  const zoom = page.getByTestId('reader-zoom');
  const bigger = page.getByRole('button', { name: 'Увеличить масштаб' });
  const smaller = page.getByRole('button', { name: 'Уменьшить масштаб' });

  /** Нажатие кнопки масштаба с ожиданием нового значения. */
  const step = async (button: typeof bigger, expected: string) => {
    const before = await zoom.textContent();
    await button.click();
    await expect.poll(async () => zoom.textContent()).not.toBe(before);
    await expect(zoom).toHaveText(expected);
  };

  // Уровни шкалы: 100 → 110 → 120 (шаг 10 у удобного масштаба).
  await step(bigger, '110%');
  await step(bigger, '120%');

  // Уменьшение возвращает к тем же уровням — шкала обратима.
  await step(smaller, '110%');
  await step(smaller, '100%');

  // Прогрессивность: у крупного масштаба шаг больше, чем у удобного.
  // От 100 % уровни идут 110…180, 200, 220, 250, 300, 350, 400, 500.
  for (let index = 0; index < 15; index += 1) {
    await bigger.click();
  }
  await expect.poll(async () => zoom.textContent()).toBe('500%');
  await step(bigger, '600%');
});

test('тема области чтения перекрашивает и фон плагина, и страницу', async ({ page }) => {
  await openPdf(page, 2);

  const pluginRoot = content(page).locator('html');
  const body = content(page).locator('body');
  const canvas = content(page).locator('.page canvas').first();
  await expect(pluginRoot).toHaveAttribute('data-reader-theme', 'light');
  const lightBackground = await body.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );

  await page.getByLabel('Тёмная тема области чтения').click();

  await expect(pluginRoot).toHaveAttribute('data-reader-theme', 'dark');
  await expect
    .poll(async () => body.evaluate((element) => getComputedStyle(element).backgroundColor))
    .not.toBe(lightBackground);
  // Интерфейсная тема независима.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  // Страница перекрашена: бумага стала тёмной, но не почти чёрной и с оттенком
  // (у Gruvbox каналы не равны — тёплый фон темы).
  await expect.poll(async () => (await paperColor(canvas)) !== null).toBe(true);
  const paper = await paperColor(canvas);
  expect(paper).not.toBeNull();
  const luminance = 0.299 * paper!.r + 0.587 * paper!.g + 0.114 * paper!.b;
  // Бумага заметно темнее нейтрального чёрного (≈24) и теплее — с оттенком.
  expect(luminance).toBeLessThan(140);
  expect(luminance).toBeGreaterThan(38);
  expect(new Set([paper!.r, paper!.g, paper!.b]).size).toBeGreaterThan(1);
  // Выделение текста берёт синеватый цвет из темы области чтения, на тёмной
  // стороне — отдельный, чтобы было различимо.
  const darkSelection = await pluginRoot.evaluate((element) =>
    getComputedStyle(element).getPropertyValue('--reader-selection').trim(),
  );
  expect(darkSelection).not.toBe('');
  expect(darkSelection).not.toBe('rgba(96, 140, 180, 0.35)');
});

/** Преобладающий цвет (мода) пикселей канваса — «бумага» страницы. */
async function paperColor(
  canvas: import('@playwright/test').Locator,
): Promise<{ r: number; g: number; b: number } | null> {
  return canvas.evaluate((element) => {
    const target = element as HTMLCanvasElement;
    const context = target.getContext('2d');
    if (!context || !target.width || !target.height) {
      return null;
    }
    const { data } = context.getImageData(0, 0, target.width, target.height);
    const counts = new Map<string, number>();
    for (let offset = 0; offset < data.length; offset += 4 * 211) {
      const key = `${data[offset]},${data[offset + 1]},${data[offset + 2]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let best = '';
    let bestCount = 0;
    for (const [key, count] of counts) {
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    }
    const [r, g, b] = best.split(',').map(Number);
    return { r, g, b };
  });
}

test('выделение видно и на тёмной стороне темы', async ({ page }) => {
  await openPdf(page, 1, true);
  await page.getByLabel('Тёмная тема области чтения').click();
  await expect(content(page).locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await expect
    .poll(async () => {
      const paper = await paperColor(content(page).locator('.page canvas').first());
      return paper !== null && paper.r < 140;
    })
    .toBe(true);

  const painted = await content(page)
    .locator('.page')
    .first()
    .evaluate((pageEl) => {
      const layer = pageEl.querySelector('.textLayer') as HTMLElement | null;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
      if (!layer || !canvas) {
        return null;
      }
      const spans = Array.from(layer.querySelectorAll('span')).filter((span) => span.firstChild);
      if (spans.length === 0) {
        return null;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.setStartBefore(spans[0]);
      range.setEndAfter(spans[0]);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return true;
    });
  expect(painted).toBe(true);
  // Тон на тёмной странице берётся из шкалы «чернила ↔ бумага» темы: пиксель
  // полосы выделения отличается от бумаги рядом.
  await expect
    .poll(async () => {
      const canvas = content(page).locator('.page canvas').first();
      return canvas.evaluate((element) => {
        const target = element as HTMLCanvasElement;
        const context = target.getContext('2d');
        const band = document.querySelector('.context-selection-band') as HTMLElement | null;
        if (!context || !band) {
          return false;
        }
        const canvasBox = target.getBoundingClientRect();
        const bandBox = band.getBoundingClientRect();
        const ratio = target.width / canvasBox.width;
        const x = Math.round((bandBox.left - canvasBox.left + 1) * ratio);
        const y = Math.round((bandBox.top - canvasBox.top + bandBox.height / 2) * ratio);
        const inside = context.getImageData(x, y, 1, 1).data;
        const above = context.getImageData(
          x,
          Math.max(0, Math.round(y - bandBox.height * ratio)),
          1,
          1,
        ).data;
        return inside[2] !== above[2] || inside[0] !== above[0];
      });
    })
    .toBe(true);
});

test('смена темы области чтения перекрашивает страницу без шевеления', async ({ page }) => {
  await openPdf(page, 4);

  const canvas = content(page).locator('.page canvas').first();
  await expect.poll(async () => (await paperColor(canvas)) !== null).toBe(true);
  const before = await paperColor(canvas);

  // Тема области чтения переключается кнопкой в панели чтения; та же кнопка
  // работает и в постраничных форматах.
  await page.getByLabel('Тёмная тема области чтения').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await expect.poll(async () => (await paperColor(canvas)) !== before).toBe(true);

  // Открытие и закрытие настроек не должны сбрасывать оформление чтения.
  await page.getByLabel('Настройки', { exact: true }).click();
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');

  // Возврат к проекту без прокрутки, смены масштаба и потери фокуса:
  // страница должна перекраситься сама, по восстановлению размера области.
  await reopenProject(page);
  await expect
    .poll(async () => {
      const paper = await paperColor(canvas);
      return paper !== null && paper.r < 140;
    })
    .toBe(true);

  // Прокрутка к другой странице и назад не должна возвращать прежнюю
  // раскраску: и вновь нарисованная страница, и прежняя остаются тёмными.
  const scrollHeight = await content(page)
    .locator('#viewer')
    .evaluate((element) => element.scrollHeight);
  // Прокрутка доступна сразу после перекраски (не пропала).
  expect(scrollHeight).toBeGreaterThan(0);
  await content(page)
    .locator('#viewer')
    .evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
  const laterCanvas = content(page).locator('.page canvas').last();
  await expect
    .poll(async () => {
      const paper = await paperColor(laterCanvas);
      return paper !== null && paper.r < 140;
    })
    .toBe(true);
  await content(page)
    .locator('#viewer')
    .evaluate((element) => {
      element.scrollTop = 0;
    });
  await expect
    .poll(async () => {
      const paper = await paperColor(canvas);
      return paper !== null && paper.r < 140;
    })
    .toBe(true);
});

// Переход по страницам кнопкой не пересобирает документ: соседняя страница
// остаётся смонтированной. Смена темы должна довести и её — иначе переход
// показывал бы страницу в прежней раскраске, хотя текущая уже перекрашена.
test('переход на следующую страницу показывает её в новой теме', async ({ page }) => {
  await openPdf(page, 4);

  await page
    .getByTestId('book-bar')
    .getByRole('button', { name: 'Тёмная тема области чтения' })
    .click();
  await expect(content(page).locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  // Первая страница перекрашивается сразу (она видима).
  const first = content(page).locator('.page canvas').first();
  await expect
    .poll(async () => {
      const paper = await paperColor(first);
      return paper !== null && paper.r < 140;
    })
    .toBe(true);

  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('2');
  const second = content(page).locator('.page canvas').nth(1);
  await expect
    .poll(async () => {
      const paper = await paperColor(second);
      return paper !== null && paper.r < 140;
    })
    .toBe(true);
});

test('листание по страницам обновляет номер и прогресс', async ({ page }) => {
  await openPdf(page, 4);

  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('2');
  await expect(content(page).locator('.page canvas').nth(1)).toBeVisible();

  await page.getByRole('button', { name: 'Предыдущая страница' }).click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');
});

test('прокрутка переводит текущую страницу', async ({ page }) => {
  await openPdf(page, 6);

  await content(page)
    .locator('#viewer')
    .evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });

  await expect
    .poll(async () => await page.getByLabel('Текущая страница').inputValue(), {
      timeout: 15000,
    })
    .toBe('6');
});

test('переход к номеру страницы', async ({ page }) => {
  await openPdf(page, 4);

  await page.getByLabel('Текущая страница').fill('3');
  await page.getByLabel('Текущая страница').press('Enter');

  await expect
    .poll(async () => await page.getByLabel('Текущая страница').inputValue(), {
      timeout: 15000,
    })
    .toBe('3');
  await expect
    .poll(
      async () =>
        content(page)
          .locator('.page')
          .nth(2)
          .evaluate((element) => element.getBoundingClientRect().top),
      { timeout: 15000 },
    )
    .toBeLessThan(120);
});

test('страница восстанавливается после перезагрузки', async ({ page }) => {
  await openPdf(page, 4);

  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('3');

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      const position = registry?.projects?.[0]?.tabs?.[0]?.position ?? 0;
      return typeof position === 'number' ? position : 0;
    })
    .toBeGreaterThan(50);

  await page.reload();
  await reopenProject(page);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('3');
});

test('масштаб меняет размер страницы, не меняя номер', async ({ page }) => {
  await openPdf(page, 3);

  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.getByLabel('Текущая страница')).toHaveValue('2');

  const pageEl = content(page).locator('.page').nth(1);
  const before = await pageEl.evaluate((element) => element.getBoundingClientRect().width);
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  await expect
    .poll(async () => pageEl.evaluate((element) => element.getBoundingClientRect().width))
    .toBeGreaterThan(before);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('2');
});

/** Выделение первого фрагмента текстового слоя указанной страницы. */
async function selectTextOnPage(page: Page, pageNumber: number) {
  await content(page)
    .locator('.page')
    .nth(pageNumber - 1)
    .locator('.textLayer')
    .evaluate((layer) => {
      const span = layer.querySelector('span');
      if (!span || !span.firstChild) {
        return;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.selectNodeContents(span);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();
}

test('сильное увеличение не оставляет страницу белой', async ({ page }) => {
  await openPdf(page, 2);

  // Приближаем до максимального масштаба: страница в пикселях становится
  // огромной, и без ограничения канвас превысил бы допустимый размер.
  const bigger = page.getByRole('button', { name: 'Увеличить масштаб' });
  while (await bigger.isEnabled()) {
    await bigger.click();
  }

  const pageEl = content(page).locator('.page').first();
  await expect
    .poll(async () =>
      pageEl.evaluate((element) => {
        const canvas = element.querySelector('canvas');
        if (!(canvas instanceof HTMLCanvasElement) || canvas.width === 0) {
          return false;
        }
        // Канвас не пустой: в центре есть непустой пиксель.
        const context = canvas.getContext('2d');
        if (!context) {
          return false;
        }
        const data = context.getImageData(
          Math.floor(canvas.width / 2),
          Math.floor(canvas.height / 2),
          1,
          1,
        ).data;
        return data[3] !== 0;
      }),
    )
    .toBe(true);
});

// Прокрутка не должна гасить текст. На обычных масштабах (например, 200 %)
// страница должна рисоваться целиком: тогда прокрутка внутри неё ничего не
// перерисовывает. Если же рисовать окном видимой области, видимая область
// уходит за пределы окна, страница освобождается и белеет до конца отрисовки —
// текст «пропадает» на всё время прокрутки.
test('прокрутка не оставляет белых полос на странице', async ({ page }) => {
  await openPdf(page, 1);
  await setZoom(page, 200);

  // После смены масштаба страницы перерисовываются. На медленной машине замер,
  // начатый сразу, попадал на ещё не нарисованный растр и считал всё пустым.
  const frame = content(page);
  await expect
    .poll(
      async () =>
        frame.locator('.page canvas').evaluateAll(
          (canvases) =>
            canvases.filter((canvas) => {
              const rect = canvas.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            }).length,
        ),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  await page.waitForTimeout(300);

  const blanks = await content(page)
    .locator('#viewer')
    .evaluate(async (viewer) => {
      const pagesHost = document.getElementById('pages');
      if (!pagesHost) {
        return [1];
      }
      const measure = (seen: Set<Element>) => {
        const viewerRect = viewer.getBoundingClientRect();
        const canvases = Array.from(document.querySelectorAll('.page canvas')).map((canvas) =>
          canvas.getBoundingClientRect(),
        );
        let total = 0;
        let blank = 0;
        for (let y = viewerRect.top + 20; y < viewerRect.bottom - 20; y += 40) {
          for (let x = viewerRect.left + 40; x < viewerRect.right - 40; x += 160) {
            const pageEl = Array.from(pagesHost.children).find((candidate) => {
              const rect = candidate.getBoundingClientRect();
              return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
            });
            if (!pageEl) {
              continue;
            }
            const covered = canvases.some(
              (canvas) =>
                x >= canvas.left && x <= canvas.right && y >= canvas.top && y <= canvas.bottom,
            );
            // Страница, которая ещё ни разу не отрисовалась, к проверке не
            // относится: рисование идёт вблизи видимой области и на медленной
            // машине отстаёт от прокрутки. Проверяется другое — что у уже
            // нарисованной страницы растр не пропадает при прокрутке.
            if (covered) {
              seen.add(pageEl);
              total += 1;
              continue;
            }
            if (!seen.has(pageEl)) {
              continue;
            }
            total += 1;
            blank += 1;
          }
        }
        // Ни одна точка не попала на страницу: прокрутка ушла за конец книги
        // (например, страница короче шага прокрутки). Это не белая полоса —
        // замер пропускается, иначе отсутствие данных считалось бы пустотой.
        return total > 0 ? blank / total : 0;
      };
      const start = viewer.scrollTop;
      // Прокрутка не выходит за конец содержимого: за его пределами страниц нет,
      // и замер не нашёл бы ни одной точки.
      const maxScroll = Math.max(0, viewer.scrollHeight - viewer.clientHeight);
      const seen = new Set<Element>();
      const samples: number[] = [measure(seen)];
      // Непрерывная прокрутка небольшими шагами без пауз: проверяется,
      // что текст остаётся видимым прямо во время движения.
      for (let step = 1; step <= 20; step += 1) {
        viewer.scrollTop = Math.min(maxScroll, start + step * 50);
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        samples.push(measure(seen));
      }
      return samples;
    });

  expect(Math.max(...blanks)).toBeLessThan(0.02);
});

// Проверка при плотности HiDPI: без учёта плотности содержимое рисуется вдвое
// мельче текстового слоя, и на экране текст мутный и не совпадает со строками.
test.describe('плотность экрана 2', () => {
  test.use({ deviceScaleFactor: 2 });

  test('нарисованный текст совпадает с текстовым слоем по масштабу', async ({ page }) => {
    await openPdf(page, 1);

    // Нарисованное содержимое должно стоять ровно там же, где текстовый слой:
    // если страница отрисована без учёта окна и плотности, текст уезжает и
    // масштабируется неверно — резкость и попадание по строкам ломаются.
    const result = await content(page)
      .locator('.page')
      .first()
      .evaluate((element) => {
        const canvas = element.querySelector('canvas');
        const textLayer = element.querySelector('.textLayer');
        const span = textLayer?.querySelector('span');
        if (!(canvas instanceof HTMLCanvasElement) || !span) {
          return null;
        }
        const pageRect = element.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        const spanRect = span.getBoundingClientRect();
        const context = canvas.getContext('2d');
        if (!context) {
          return null;
        }
        const image = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let minX = canvas.width;
        let minY = canvas.height;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < canvas.height; y += 1) {
          for (let x = 0; x < canvas.width; x += 1) {
            const offset = (y * canvas.width + x) * 4;
            const luminance = (image[offset] + image[offset + 1] + image[offset + 2]) / 3;
            if (image[offset + 3] > 0 && luminance < 128) {
              if (x < minX) {
                minX = x;
              }
              if (y < minY) {
                minY = y;
              }
              if (x > maxX) {
                maxX = x;
              }
              if (y > maxY) {
                maxY = y;
              }
            }
          }
        }
        if (maxX < 0 || maxY < 0) {
          return null;
        }
        const scaleX = canvasRect.width / canvas.width;
        const scaleY = canvasRect.height / canvas.height;
        return {
          canvas: {
            left: canvasRect.left - pageRect.left + minX * scaleX,
            top: canvasRect.top - pageRect.top + minY * scaleY,
            width: (maxX - minX) * scaleX,
            height: (maxY - minY) * scaleY,
          },
          span: {
            left: spanRect.left - pageRect.left,
            top: spanRect.top - pageRect.top,
            width: spanRect.width,
            height: spanRect.height,
          },
        };
      });

    expect(result).not.toBeNull();
    if (!result) {
      return;
    }

    // Положение и размер нарисованного текста близки к текстовому слою.
    expect(Math.abs(result.canvas.left - result.span.left)).toBeLessThan(20);
    expect(Math.abs(result.canvas.top - result.span.top)).toBeLessThan(20);
    expect(result.canvas.height).toBeGreaterThan(result.span.height * 0.6);
    expect(result.canvas.height).toBeLessThan(result.span.height * 1.4);
  });
});

// Дробный масштаб даёт дробный размер страницы: 80 % → 652.8 px, 110 % → 897.6 px.
// Если канвас унаследует дробный размер или позицию, браузер пересэмплирует растр
// и текст мутнеет. Канвас привязывается к пиксельной сетке устройства, поэтому
// его размер и положение в физических пикселях целые на любом масштабе.
test.describe('резкость на дробных масштабах', () => {
  for (const zoom of [80, 110, 140, 170]) {
    test(`канвас выровнен по пиксельной сетке при ${zoom}%`, async ({ page }) => {
      await openPdf(page, 1);
      await setZoom(page, zoom);
      await expect
        .poll(async () => await alignmentError(page), { timeout: 15000 })
        .toBeLessThan(0.05);
      expect(await alignmentError(page)).toBeLessThan(0.05);
    });
  }
});

test.describe('резкость на дробных масштабах (HiDPI 1.25)', () => {
  test.use({ deviceScaleFactor: 1.25 });

  for (const zoom of [80, 110, 140, 170]) {
    test(`канвас выровнен по пиксельной сетке при ${zoom}%`, async ({ page }) => {
      await openPdf(page, 1);
      await setZoom(page, zoom);
      await expect
        .poll(async () => await alignmentError(page), { timeout: 15000 })
        .toBeLessThan(0.05);
      expect(await alignmentError(page)).toBeLessThan(0.05);
    });
  }
});

test('выделение текста создаёт заметку-цитату с подсветкой на странице', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTextOnPage(page, 1);

  await expect(page.getByTestId('notes-item-link')).toContainText('Page 1');
  await expect(content(page).locator('.note')).toHaveCount(1);

  // Подсветка нарисована в растре страницы, а в разметке остаётся прозрачная
  // мишень для клика: красить её нельзя, она лежит над текстом, и в WebKitGTK
  // CSS-наложение не применяется — строка под подсветкой пропадала.
  const highlight = await content(page)
    .locator('.note')
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(highlight).toBe('rgba(0, 0, 0, 0)');
});

test('полосы подсветки соседних строк не накладываются друг на друга', async ({ page }) => {
  await openPdf(page, 3, true);
  await page.getByTestId('project-notes-toggle').click();

  // Выделяем обе строки страницы: у текстового слоя высота строки включает
  // межстрочный интервал, и без среза наложения полупрозрачная подсветка в
  // местах стыка темнела.
  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer')
    .evaluate((layer) => {
      const spans = Array.from(layer.querySelectorAll('span')).filter((span) => span.firstChild);
      if (spans.length < 2) {
        return;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.setStartBefore(spans[0]);
      range.setEndAfter(spans[spans.length - 1]);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      spans[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();

  const boxes = await content(page)
    .locator('.note')
    .evaluateAll((elements) =>
      elements
        .map((element) => element.getBoundingClientRect())
        .sort((a, b) => a.top - b.top)
        .map((rect) => ({ top: rect.top, bottom: rect.bottom })),
    );
  expect(boxes.length).toBeGreaterThanOrEqual(2);
  for (let index = 1; index < boxes.length; index += 1) {
    // Полоса следующей строки начинается на уровне низа предыдущей, а не выше.
    expect(boxes[index].top).toBeGreaterThanOrEqual(boxes[index - 1].bottom - 1);
  }

  // Исходные прямоугольники текстового слоя действительно перекрывались:
  // иначе проверка выше ничего не доказывала бы.
  const rawOverlap = await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const spans = Array.from(document.querySelectorAll('.page .textLayer span')).filter(
        (span) => span.firstChild,
      );
      const rects = spans.map((span) => span.getBoundingClientRect());
      let overlap = 0;
      for (let index = 1; index < rects.length; index += 1) {
        overlap = Math.max(overlap, rects[index - 1].bottom - rects[index].top);
      }
      return overlap;
    });
  expect(rawOverlap).toBeGreaterThan(0);
});

// Выделение текста рисует собственный слой, а не браузер: заливка — единый
// элемент, обрезанный маской по прямоугольникам диапазона (как официальный
// просмотрщик pdf.js). Перекрытие строк по высоте не темнеет на стыках, а полоса
// совпадает с нативным выделением и не сужается до середины букв. Вертикальные
// метки («курсоры») стоят только у краёв всего выделения.
test('выделение текста ложится ровными полосами, не перекрываясь', async ({ page }) => {
  await openPdf(page, 3, true);

  const selection = await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer')
    .evaluate((layer) => {
      const spans = Array.from(layer.querySelectorAll('span')).filter((span) => span.firstChild);
      if (spans.length < 2) {
        return null;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.setStartBefore(spans[0]);
      range.setEndAfter(spans[spans.length - 1]);
      const selected = document.getSelection();
      selected?.removeAllRanges();
      selected?.addRange(range);
      spans[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      const page = layer.closest('.page') as HTMLElement;
      const bounds = page.getBoundingClientRect();
      const native = Array.from(range.getClientRects()).filter(
        (rect) => rect.width > 0 && rect.height > 0,
      );
      return {
        native: {
          top: Math.min(...native.map((rect) => rect.top - bounds.top)),
          bottom: Math.max(...native.map((rect) => rect.bottom - bounds.top)),
          left: Math.min(...native.map((rect) => rect.left - bounds.left)),
          right: Math.max(...native.map((rect) => rect.right - bounds.left)),
        },
      };
    });
  expect(selection).not.toBeNull();

  await expect(content(page).locator('.context-selection-layer')).toHaveCount(1);
  /* Заливка нарисована в растре страницы полосами строк: полоса слоем ложилась
     плёнкой на буквы, и текст мутнел. Слой остаётся ради меток-кареток, поэтому
     его полосы прозрачны. */
  const bandLocator = content(page).locator('.context-selection-band');
  await expect(bandLocator.first()).toBeVisible();
  const bandFill = await bandLocator
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(bandFill).toBe('rgba(0, 0, 0, 0)');
  // Бумага под выделением перекрашена в растре: пиксель полосы отличается от
  // бумаги рядом.
  const painted = await content(page)
    .locator('.page')
    .first()
    .evaluate((pageEl) => {
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
      const band = pageEl.querySelector('.context-selection-band') as HTMLElement | null;
      if (!canvas || !band) {
        return null;
      }
      const context = canvas.getContext('2d');
      const canvasBox = canvas.getBoundingClientRect();
      const bandBox = band.getBoundingClientRect();
      if (!context || canvasBox.width <= 0) {
        return null;
      }
      const ratio = canvas.width / canvasBox.width;
      // Точка внутри полосы, но между буквами: у левого края полосы.
      const x = Math.round((bandBox.left - canvasBox.left + 1) * ratio);
      const y = Math.round((bandBox.top - canvasBox.top + bandBox.height / 2) * ratio);
      const bandPixel = context.getImageData(x, y, 1, 1).data;
      // Бумага над полосой — вне выделения.
      const above = context.getImageData(
        x,
        Math.max(0, Math.round(y - bandBox.height * ratio)),
        1,
        1,
      ).data;
      return {
        band: [bandPixel[0], bandPixel[1], bandPixel[2]],
        paper: [above[0], above[1], above[2]],
      };
    });
  expect(painted).not.toBeNull();
  expect(painted!.band).not.toEqual(painted!.paper);
  // Нативное выделение прозрачно: подсветку рисует только слой.
  const native = await content(page)
    .locator('.textLayer')
    .first()
    .evaluate((layer) => {
      const span = Array.from(layer.querySelectorAll('span')).find(
        (candidate) => candidate.firstChild,
      );
      return span ? getComputedStyle(span, '::selection').backgroundColor : '';
    });
  expect(native).toBe('rgba(0, 0, 0, 0)');
  // Наложение задаётся на слое выделения, а не на заливке внутри него: на
  // дочерних элементах слоя в WebKit режим не применяется, и заливка ложилась
  // плёнкой поверх букв.
  const blend = await content(page)
    .locator('.context-selection-layer')
    .first()
    .evaluate((element) => getComputedStyle(element).mixBlendMode);
  expect(blend).toBe('multiply');
  // Полосы совпадают с нативным выделением по горизонтали; по вертикали они
  // приводятся к межстрочному шагу (см. `tileByLine`).
  const pageBox = await content(page).locator('.page').first().boundingBox();
  expect(pageBox).not.toBeNull();
  const selectionBoxes = await content(page)
    .locator('.context-selection-band')
    .evaluateAll((elements) => {
      const page = elements[0]?.closest('.page') as HTMLElement;
      const origin = page ? page.getBoundingClientRect() : { left: 0, top: 0 };
      return elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left - origin.left, right: rect.right - origin.left };
      });
    });
  const bounds = selectionBoxes.reduce(
    (acc, box) => ({
      left: Math.min(acc.left, box.left),
      right: Math.max(acc.right, box.right),
    }),
    { left: Infinity, right: -Infinity },
  );
  // Обе величины считались от левого края страницы.
  expect(Math.abs(bounds.left - selection!.native.left)).toBeLessThanOrEqual(2);
  expect(Math.abs(bounds.right - selection!.native.right)).toBeLessThanOrEqual(2);
  // По вертикали полосы приводятся к межстрочному шагу: полосы-метки (по одной
  // на строку) соседних строк стыкуются встык — без щелей и без нахлёста.
  const bands = await content(page)
    .locator('.context-selection-band')
    .evaluateAll((elements) =>
      elements
        .map((element) => element.getBoundingClientRect())
        .sort((a, b) => a.top - b.top)
        .map((rect) => ({ top: rect.top, bottom: rect.bottom })),
    );
  for (let index = 1; index < bands.length; index += 1) {
    const gap = bands[index].top - bands[index - 1].bottom;
    expect(gap).toBeLessThanOrEqual(1);
    expect(gap).toBeGreaterThanOrEqual(-1);
  }
  // Признак живого выделения: вертикальные метки стоят только у краёв всего
  // выделения — левая в начале, правая в конце. У промежуточных строк меток
  // нет, иначе они читаются как отдельные выделения (особенно при строках
  // разной длины). Так же ведёт себя встроенное чтение EPUB.
  const edges = await content(page)
    .locator('.context-selection-band')
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset.edge));
  expect(edges.length).toBeGreaterThanOrEqual(2);
  expect(edges[0]).toBe('start');
  expect(edges[edges.length - 1]).toBe('end');
  expect(edges.slice(1, -1).every((edge) => edge === 'none')).toBe(true);

  /* Метка — внутренняя тень самой полосы, а не отдельный элемент: её высота и
     положение берутся из того же прямоугольника, что и заливка, поэтому
     разойтись с полосой они не могут. Отдельную метку приходилось подгонять под
     строку, и она снова «торчала» на каждой правке. */
  const first = await content(page)
    .locator('.context-selection-band')
    .first()
    .evaluate((band) => {
      const style = getComputedStyle(band);
      return {
        shadow: style.boxShadow,
        beforeContent: getComputedStyle(band, '::before').content,
        afterContent: getComputedStyle(band, '::after').content,
      };
    });
  // У начала выделения метка слева есть, справа — нет.
  expect(first.shadow).toContain('inset');
  expect(first.shadow).not.toBe('none');
  expect(first.beforeContent).toBe('none');
  expect(first.afterContent).toBe('none');

  const last = await content(page)
    .locator('.context-selection-band')
    .last()
    .evaluate((band) => getComputedStyle(band).boxShadow);
  expect(last).toContain('inset');
  expect(last).not.toBe('none');
});

/** Строки текстового слоя страницы с их местом в окне.
 *
 * В слое pdf.js строка — один `span`, а не отдельные слова: поэтому «выбором
 * блока» для движка становится вся строка.
 */
async function textLayerLines(page: Page) {
  const spans = content(page).locator('.page').first().locator('.textLayer span');
  const lines: Array<{ text: string; left: number; top: number; width: number; height: number }> =
    [];
  for (let index = 0; index < (await spans.count()); index += 1) {
    const text = (await spans.nth(index).textContent()) ?? '';
    const box = await spans.nth(index).boundingBox();
    if (box && text.trim().length > 0) {
      lines.push({
        text,
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
      });
    }
  }
  return lines;
}

/** Двойной клик по заданному символу строки, затем нажатие с протяжкой. */
async function doubleClickThenDrag(
  page: Page,
  start: { left: number; top: number; width: number; height: number; text: string },
  charIndex: number,
  target: { x: number; y: number },
) {
  const startX = start.left + (start.width / start.text.length) * charIndex + 1;
  const startY = start.top + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down({ clickCount: 1 });
  await page.mouse.up({ clickCount: 1 });
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  // Третье нажатие подряд движок трактует как выбор блока: тянем дальше сами.
  await page.mouse.down({ clickCount: 3 });
  await page.mouse.move(target.x, target.y, { steps: 8 });
}

/** Текущее выделение в области содержимого. */
async function currentSelection(page: Page) {
  return content(page)
    .locator('#viewer')
    .evaluate(() => window.getSelection()?.toString() ?? '');
}

/** Проверка, что выделение не дёргается.
 *
 * Конец выделения идёт за указателем, поэтому выделение только растёт: шаг назад
 * означает, что позиция потерялась в промежутке между строками, а полное
 * исчезновение — что выделение снято и построено заново.
 */
function expectsNoJump(lengths: number[]) {
  for (let index = 1; index < lengths.length; index += 1) {
    expect(lengths[index]).toBeGreaterThanOrEqual(lengths[index - 1]);
  }
  // На пути вниз выделение не пропадает: пустые шаги возможны только у начала.
  const started = lengths.findIndex((length) => length > 0);
  expect(started).toBeGreaterThanOrEqual(0);
  expect(Math.min(...lengths.slice(started))).toBeGreaterThan(0);
}

test('выделение двойным кликом с протяжкой начинается со слова', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  expect(lines.length).toBeGreaterThanOrEqual(2);
  const end = lines[1];

  await doubleClickThenDrag(page, lines[0], 10, {
    x: end.left + end.width * 0.5,
    y: end.top + end.height / 2,
  });

  const selection = await currentSelection(page);
  // Начало — выделенное слово, а не первая строка целиком.
  expect(selection.startsWith('brown')).toBe(true);
  expect(selection).not.toContain('The quick');

  /* Полосы выделения начинаются со слова: левый край первой полосы правее
       начала строки. */
  const bands = await content(page)
    .locator('.page')
    .first()
    .locator('.context-selection-band')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const style = (element as HTMLElement).style;
        return {
          top: Number.parseFloat(style.top),
          left: Number.parseFloat(style.left),
        };
      }),
    );
  expect(bands.length).toBeGreaterThanOrEqual(2);
  const firstBand = bands.reduce((top, band) => (band.top < top.top ? band : top));
  expect(firstBand.left).toBeGreaterThan(10);

  await page.mouse.up({ clickCount: 3 });
});

test('протяжка от двойного клика вверх идёт целыми словами', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  expect(lines.length).toBeGreaterThanOrEqual(2);
  const first = lines[0];

  // Двойной клик по слову во второй строке и протяжка вверх, к каретке.
  await doubleClickThenDrag(page, lines[1], 10, {
    x: first.left + first.width * 0.4,
    y: first.top + first.height / 2,
  });

  const selection = await currentSelection(page);
  /* Каретка стоит внутри слова «brown» — выделение начинается с его начала, а не
     с середины. Слово-якорь «dog» остаётся целым: конец выделения — за ним. */
  expect(selection.endsWith('lazy dog')).toBe(true);
  expect(selection.startsWith('brown fox jumps')).toBe(true);

  await page.mouse.up({ clickCount: 3 });
});

test('протяжка от двойного клика через несколько строк доходит до каретки', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  expect(lines.length).toBeGreaterThanOrEqual(4);
  const last = lines[3];

  await doubleClickThenDrag(page, lines[0], 10, {
    x: last.left + last.width * 0.5,
    y: last.top + last.height / 2,
  });

  const selection = await currentSelection(page);
  // Начало — слово, конец — каретка на четвёртой строке: промежуточные строки целы.
  expect(selection.startsWith('brown')).toBe(true);
  expect(selection).toContain('of text follows here to make a');
  expect(selection).toContain('paragraph of se');

  await page.mouse.up({ clickCount: 3 });
});

test('протяжка от двойного клика в промежуток между строками идёт к ближайшей строке', async ({
  page,
}) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  expect(lines.length).toBeGreaterThanOrEqual(4);

  // Двойной клик по слову третьей строки, протяжка в промежуток под ней.
  const from = lines[2];
  const below = lines[3];
  const gapY = (from.top + from.height + below.top) / 2;
  await doubleClickThenDrag(page, from, 10, {
    x: below.left + below.width * 0.4,
    y: gapY,
  });

  const selection = await currentSelection(page);
  /* Конец — позиция по горизонтали в ближайшей строке снизу, а не конец
       строки: в промежутке позиция считается по ширине строки, поэтому выделение
       доходит до той же доли последней строки, где стоит указатель, и не
       захватывает её целиком. */
  expect(selection.startsWith('follows')).toBe(true);
  expect(selection).toContain('paragraph of');
  expect(selection).not.toContain('lines long');

  await page.mouse.up({ clickCount: 3 });
});

test('протяжка через промежуток между строками идёт по горизонтали, без рывков', async ({
  page,
}) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  expect(lines.length).toBeGreaterThanOrEqual(4);
  const first = lines[0];
  const last = lines[3];

  /* Свободная протяжка идёт от нажатия к указателю. Ведём указатель вниз мелким
     шагом через промежутки между строками и смотрим на длину выделения: раньше
     в промежутке брался край строки, и выделение каждый раз прыгало на целую
     строку и обратно. */
  const startX = first.left + first.width * 0.3;
  await page.mouse.move(startX, first.top + first.height / 2);
  await page.mouse.down();
  const lengths: number[] = [];
  const texts: string[] = [];
  for (let y = first.top + first.height / 2; y <= last.top + last.height / 2; y += 3) {
    await page.mouse.move(startX, y);
    const text = await currentSelection(page);
    texts.push(text);
    lengths.push(text.length);
  }
  await page.mouse.up();

  expectsNoJump(lengths);
  // Вниз до последней строки выделение доходит до её текста.
  expect(texts[texts.length - 1]).toContain('paragraph');
});

test('слой выделения не пересоздаётся при протяжке', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  await content(page)
    .locator('#viewer')
    .evaluate(() => {
      const state = window as unknown as { __layerEvents: string[] };
      state.__layerEvents = [];
      // Снятие слоя с документа — это кадр без выделения: на нём полосы
      // пропадают, и выделение «мерцает».
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of Array.from(record.removedNodes)) {
            if (node instanceof Element && node.classList.contains('context-selection-layer')) {
              state.__layerEvents.push('removed');
            }
          }
          for (const node of Array.from(record.addedNodes)) {
            if (node instanceof Element && node.classList.contains('context-selection-layer')) {
              state.__layerEvents.push('added');
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    });

  const lines = await textLayerLines(page);
  const first = lines[0];
  const last = lines[3];
  await page.mouse.move(first.left + first.width * 0.3, first.top + first.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 20; step += 1) {
    const y = first.top + first.height / 2 + ((last.top - first.top) * step) / 20;
    await page.mouse.move(first.left + first.width * 0.3, y);
  }
  const events = await content(page)
    .locator('#viewer')
    .evaluate(() => (window as unknown as { __layerEvents: string[] }).__layerEvents.slice());
  await page.mouse.up();

  /* За протяжку слой создаётся один раз и ни разу не снимается. Раньше он
     снимался и создавался заново на каждое изменение выделения — за протяжку
     это было 20+ раз, и выделение мерцало. */
  expect(events.filter((event) => event === 'added')).toHaveLength(1);
  expect(events).not.toContain('removed');
});

test('протяжка мышью открывает меню создания цитаты', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  const first = lines[0];

  /* Меню открывается по концу протяжки. Нажатие отменяется (выделение ведёт
     вьюер), и после отмены движок не присылает `mouseup` — на нём меню раньше и
     висело, поэтому не открывалось вовсе. */
  await page.mouse.move(first.left + first.width * 0.3, first.top + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.left + first.width * 0.7, first.top + first.height / 2, {
    steps: 8,
  });
  await page.mouse.up();

  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await expect(page.getByTestId('quote-menu').getByTestId('note-color-yellow')).toBeVisible();
});

test('простой тройной клик без протяжки выделяет строку', async ({ page }) => {
  await openPdf(page, 1, false, pdfBase64Paragraph());
  const lines = await textLayerLines(page);
  const line = lines[0];
  const x = line.left + (line.width / line.text.length) * 10 + 1;
  const y = line.top + line.height / 2;

  await page.mouse.move(x, y);
  for (const clickCount of [1, 2, 3]) {
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
  }

  // Без сдвига указателя поведение движка сохраняется: выделяется вся строка.
  expect(await currentSelection(page)).toBe(line.text);
});

test('меню заметки закрывается при снятии выделения', async ({ page }) => {
  await openPdf(page, 3);

  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer')
    .evaluate((layer) => {
      const span = layer.querySelector('span');
      if (!span || !span.firstChild) {
        return;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.selectNodeContents(span);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await expect(page.getByTestId('quote-menu')).toBeVisible();

  await content(page)
    .locator('#viewer')
    .evaluate((element) => {
      element.ownerDocument.getSelection()?.removeAllRanges();
    });

  await expect(page.getByTestId('quote-menu')).toHaveCount(0);
});

test('заметка на странице восстанавливается после перезагрузки', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.[0]?.tabs?.length ?? 0;
    })
    .toBe(1);

  await page.reload();
  await reopenProject(page);
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(content(page).locator('.note')).toHaveCount(1);
});

test('клик по заметке ведёт к странице заметки', async ({ page }) => {
  await openPdf(page, 4);
  await page.getByTestId('project-notes-toggle').click();
  await page.getByLabel('Текущая страница').fill('3');
  await page.getByLabel('Текущая страница').press('Enter');
  await expect
    .poll(async () => await page.getByLabel('Текущая страница').inputValue(), {
      timeout: 15000,
    })
    .toBe('3');
  await selectTextOnPage(page, 3);
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  await page.getByTestId('notes-item-link').click();

  await expect
    .poll(
      async () =>
        content(page)
          .locator('.page')
          .nth(2)
          .evaluate((element) => element.getBoundingClientRect().top),
      { timeout: 15000 },
    )
    .toBeLessThan(120);
  await expect(content(page).locator('.note')).toHaveCount(1);
});

test('клик по подсветке открывает панель заметок и выбирает заметку', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);

  await content(page).locator('.note').first().click();

  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-selected', 'true');
});

/** Выбор инструмента заметок в меню области чтения.
 *
 * Меню «висит» в правом верхнем углу области чтения и не закрывается само:
 * выбранный тип действует, пока меню открыто. Закрывает его только пользователь.
 */
async function selectTool(page: Page, name: string) {
  if (
    !(await page
      .getByTestId('note-tool-menu')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('note-tool-toggle').click();
  }
  await page.getByTestId('note-tool-menu').getByRole('button', { name }).click();
}

test('меню цитаты копирует текст в буфер обмена', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Клик по цитате открывает меню, кнопка копирования кладёт её текст в буфер
  // обмена и закрывает меню.
  await content(page).locator('.overlay .note').first().click();
  const menu = page.getByTestId('note-menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: 'Копировать текст' }).click();
  await expect(menu).toHaveCount(0);

  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Page 1');
});

test('текстовая карточка создаётся кликом по странице', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  // Страничный формат сохраняет все три типа: они в меню области чтения.
  await selectTool(page, 'Текст');
  const toolMenu = page.getByTestId('note-tool-menu');
  await expect(toolMenu.getByRole('button', { name: 'Цитата' })).toBeVisible();
  await expect(toolMenu.getByRole('button', { name: 'Текст' })).toBeVisible();
  await expect(toolMenu.getByRole('button', { name: 'Фигура' })).toBeVisible();

  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });

  const editor = page.getByTestId('text-card-editor');
  await expect(editor).toBeVisible();
  await editor.getByLabel('Текст заметки').fill('Мысль о странице');
  await editor.getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-type')).toHaveText('Текст');
  await expect(content(page).locator('.note-card').first()).toHaveText('Мысль о странице');

  // Меню не закрывается само после создания: выбранный тип остаётся, и можно
  // сразу поставить следующую заметку того же вида.
  const afterCreate = page.getByTestId('note-tool-menu');
  await expect(afterCreate.getByRole('button', { name: 'Текст' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Закрытие меню возвращает тип «цитата»: следующая заметка по умолчанию снова
  // цитата.
  await page.getByTestId('note-tool-close').click();
  await expect(page.getByTestId('note-tool-menu')).toHaveCount(0);
  await page.getByTestId('note-tool-toggle').click();
  const reopened = page.getByTestId('note-tool-menu');
  await expect(reopened.getByRole('button', { name: 'Цитата' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(reopened.getByRole('button', { name: 'Текст' })).not.toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('note-tool-menu')).toHaveCount(0);

  // Название и комментарий доступны заметке любого типа и правятся в панели.
  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await page.getByLabel('Название заметки').fill('Мысль');
  await page.getByLabel('Комментарий заметки').fill('Вернуться к ней');
  await page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByTestId('notes-item-link')).toContainText('Мысль');
  await expect(page.getByTestId('notes-item-comment')).toHaveText('Вернуться к ней');
});

test('текст карточки правится из её контекстного меню', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Текст');
  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });
  const editor = page.getByTestId('text-card-editor');
  await editor.getByLabel('Текст заметки').fill('Первая мысль');
  await editor.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Правка текста доступна из меню карточки на странице: открывается то же
  // модальное окно, что при создании, с текущим текстом и цветом.
  const card = content(page).locator('.note-card').first();
  const cardBox = await card.boundingBox();
  expect(cardBox).not.toBeNull();
  await card.click();
  await page.getByTestId('note-menu').getByRole('button', { name: 'Изменить текст' }).click();
  const edit = page.getByTestId('text-card-editor');
  await expect(edit).toBeVisible();
  // Окно правки открывается у самой заметки, а не внизу области чтения.
  const editBox = await edit.boundingBox();
  expect(editBox).not.toBeNull();
  expect(Math.abs(editBox!.y - cardBox!.y)).toBeLessThan(120);
  expect(Math.abs(editBox!.x - cardBox!.x)).toBeLessThan(120);
  await expect(edit.getByLabel('Текст заметки')).toHaveValue('Первая мысль');
  await edit.getByLabel('Текст заметки').fill('Уточнённая мысль');
  await edit.getByRole('button', { name: 'синий' }).click();
  await edit.getByRole('button', { name: 'Сохранить' }).click();

  // Текст обновился и на странице, и в списке заметок; цвет тоже применён.
  await expect(content(page).locator('.note-card').first()).toHaveText('Уточнённая мысль');
  await expect(page.getByTestId('notes-item-link')).toContainText('Уточнённая мысль');
  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-color', 'blue');
});

test('над существующей заметкой под инструментом «текст» курсор кликабельности', async ({
  page,
}) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Текст');
  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });
  const editor = page.getByTestId('text-card-editor');
  await editor.getByLabel('Текст заметки').fill('Мысль');
  await editor.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Новая карточка поверх существующей не ставится: клик открывает её меню,
  // но сама заметка кликабельна — курсор это показывает.
  await selectTool(page, 'Текст');
  const cursor = await content(page)
    .locator('.note-card')
    .first()
    .evaluate((element) => getComputedStyle(element).cursor);
  expect(cursor).toBe('pointer');
});

test('фигура рисуется протяжкой по странице', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Фигура');
  const pageEl = content(page).locator('.page').first();
  await pageEl.dragTo(pageEl, {
    sourcePosition: { x: 300, y: 260 },
    targetPosition: { x: 460, y: 360 },
  });

  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-type')).toHaveText('Фигура');
  await expect(content(page).locator('.note-shape line')).toHaveCount(1);

  // Фигура, как и подсветка, ложится умножением (на слое фигуры): текст под ней не выбеливается.
  const blend = await content(page)
    .locator('.note-shape')
    .first()
    .evaluate((element) => getComputedStyle(element).mixBlendMode);
  expect(blend).toBe('multiply');
});

test('на узком окне строка книги не переносится: всё в одной линии', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await openPdf(page, 3);

  const bar = await page.getByTestId('book-bar').boundingBox();
  const theme = await page.getByTestId('reader-theme-toggle').boundingBox();
  const zoom = await page.getByTestId('reader-zoom-group').boundingBox();
  const pages = await page.getByTestId('reader-pages').boundingBox();
  for (const box of [bar, theme, zoom, pages]) {
    expect(box).not.toBeNull();
  }

  // Строка — одна линия постоянной высоты, а не две.
  expect(bar!.height).toBeLessThanOrEqual(48);
  const rows = new Set([theme!, zoom!, pages!].map((box) => Math.round(box.y + box.height / 2)));
  expect(rows.size).toBe(1);

  // Каждый элемент целиком внутри строки: ничего не обрезано.
  for (const box of [theme!, zoom!, pages!]) {
    expect(box.x).toBeGreaterThanOrEqual(bar!.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(bar!.x + bar!.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(bar!.y + bar!.height + 1);
  }

  // Порядок справа: прогресс, масштаб, тема.
  expect(zoom!.x).toBeLessThan(theme!.x);
});

test('фигура-эллипс рисуется и переживает смену масштаба', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Фигура');
  // Вид фигуры выбирается в том же открытом меню: для фигуры там появляется её
  // вид — ряд иконок без подписей.
  await page.getByTestId('note-tool-shape').getByRole('button', { name: 'Эллипс' }).click();

  const pageEl = content(page).locator('.page').first();
  await pageEl.dragTo(pageEl, {
    sourcePosition: { x: 300, y: 260 },
    targetPosition: { x: 460, y: 360 },
  });
  await expect(content(page).locator('.note-shape ellipse')).toHaveCount(1);

  const ellipse = content(page).locator('.note-shape ellipse');
  // Эллипс — полупрозрачная заливка цветом заметки, без обводки (как цитата).
  await expect(ellipse).toHaveAttribute('fill', /^#|rgb/);
  await expect(ellipse).toHaveAttribute('stroke', 'none');
  const fillOpacity = await ellipse.evaluate((element) => getComputedStyle(element).fillOpacity);
  expect(Number(fillOpacity)).toBeLessThan(1);

  const before = await content(page)
    .locator('.note-shape')
    .first()
    .evaluate((element) => element.getBoundingClientRect().width);
  await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
  await expect
    .poll(async () =>
      content(page)
        .locator('.note-shape')
        .first()
        .evaluate((element) => element.getBoundingClientRect().width),
    )
    .toBeGreaterThan(before);
  await expect(content(page).locator('.note-shape ellipse')).toHaveCount(1);
});

test('текстовую карточку в PDF можно переместить через контекстное меню', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Текст');
  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });
  const editor = page.getByTestId('text-card-editor');
  await editor.getByLabel('Текст заметки').fill('Сдвинь меня');
  await editor.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  const card = content(page).locator('.note-card').first();
  await card.click();
  // Клик по карточке не открывает редактор, а лишь показывает меню заметки.
  // Инструмент при этом не меняется: после создания он сброшен на «цитату».
  await expect(page.getByTestId('note-menu')).toBeVisible();
  await expect(page.getByTestId('text-card-editor')).toHaveCount(0);
  await page.getByTestId('note-menu').getByRole('button', { name: 'Переместить' }).click();
  const guide = content(page).locator('.note-move-guide');
  await expect(guide).toBeVisible();
  // Рамка направляющих совпадает с карточкой, включая её рамку: у направляющих
  // не должно быть content-box, иначе рамка добавляет заметку справа и снизу.
  const cardBox = await card.boundingBox();
  const guideBox = await guide.boundingBox();
  expect(cardBox).not.toBeNull();
  expect(guideBox).not.toBeNull();
  expect(Math.abs(guideBox!.width - cardBox!.width)).toBeLessThan(2);
  expect(Math.abs(guideBox!.height - cardBox!.height)).toBeLessThan(2);

  const before = await card.evaluate((element) => element.style.left);
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 5, box!.y + 5);
  await page.mouse.down();
  await page.mouse.move(box!.x + 80, box!.y + 60, { steps: 8 });
  await page.mouse.up();

  await expect.poll(async () => card.evaluate((element) => element.style.left)).not.toBe(before);
});

test('клик по заметке не переключает инструмент', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Текст');
  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });
  const editor = page.getByTestId('text-card-editor');
  await editor.getByLabel('Текст заметки').fill('Сдвинь');
  await editor.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Инструмент фигуры активен: клик по карточке не меняет инструмент, а лишь
  // открывает меню заметки (и панель с выбранной заметкой).
  await selectTool(page, 'Фигура');
  // Выбранный тип виден в открытом меню: он не сбрасывается кликом по заметке.
  const toolMenu = page.getByTestId('note-tool-menu');
  await expect(toolMenu.getByRole('button', { name: 'Фигура' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(toolMenu.getByRole('button', { name: 'Текст' })).not.toHaveAttribute(
    'aria-current',
    'page',
  );

  const card = content(page).locator('.note-card').first();
  await card.click();
  await expect(page.getByTestId('note-menu')).toBeVisible();
  await expect(page.getByTestId('text-card-editor')).toHaveCount(0);

  await page.getByTestId('note-menu').getByRole('button', { name: 'Переместить' }).click();
  await expect(content(page).locator('.note-move-guide')).toBeVisible();

  const before = await card.evaluate((element) => element.style.left);
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 5, box!.y + 5);
  await page.mouse.down();
  await page.mouse.move(box!.x + 70, box!.y + 50, { steps: 8 });
  await page.mouse.up();

  await expect.poll(async () => card.evaluate((element) => element.style.left)).not.toBe(before);
});

test('фигуру в PDF можно выбрать кликом по контуру', async ({ page }) => {
  // Панель проектов стоит колонкой слева: странице нужно место под рисунок.
  await page.setViewportSize({ width: 1600, height: 900 });
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();

  await selectTool(page, 'Фигура');
  const pageEl = content(page).locator('.page').first();
  await pageEl.dragTo(pageEl, {
    sourcePosition: { x: 300, y: 260 },
    targetPosition: { x: 460, y: 340 },
  });
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Клик по прозрачной мишени контура открывает контекстное меню фигуры.
  // Клик идёт по координатам середины фигуры: наложение перерисовывается, и
  // проверка устойчивости Playwright на этом спотыкается.
  const box = await content(page).locator('.note-shape path').first().boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const menu = page.getByTestId('note-menu');
  await expect(menu).toBeVisible();
  // Меню привязано к самой фигуре, а не к SVG-слою во всю страницу.
  const menuBox = await menu.boundingBox();
  expect(menuBox).not.toBeNull();
  expect(menuBox!.y).toBeLessThan(box!.y + box!.height + 80);
  expect(menuBox!.y).toBeGreaterThan(box!.y);
  await menu.getByRole('button', { name: 'Переместить' }).click();
  await expect(content(page).locator('body')).toHaveAttribute('data-editing', 'move');
});

test('границы цитаты в PDF правятся маркерами по тексту', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);

  await content(page).locator('.overlay .note').first().click();
  await expect(page.getByTestId('note-menu')).toBeVisible();
  await page.getByTestId('note-menu').getByRole('button', { name: 'Изменить выделение' }).click();
  await expect(content(page).locator('.note-handle')).toHaveCount(2);
});

// Возврат из настроек возвращает область чтения из `display: none`. В WebKitGTK
// такая область может перестать считаться прокручиваемой, хотя содержимое выше
// окна: колесо прокручивает документ, а не страницу. Плагин на сообщение `show`
// переустанавливает `overflow`, заставляя движок пересчитать прокрутку, и это не
// сбрасывает положение.
test('прокрутка после возврата из настроек со сменой темы работает', async ({ page }) => {
  await openPdf(page, 6);

  // Тема переключается кнопкой панели чтения, затем раздел чтения скрывается
  // настройками и возвращается — прокрутка должна работать как прежде.
  await page.getByLabel('Тёмная тема области чтения').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');
  await page.getByLabel('Настройки', { exact: true }).click();
  await page.getByLabel('Закрыть настройки').click();
  await reopenProject(page);

  const viewer = content(page).locator('#viewer');
  const box = await viewer.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(async () => await viewer.evaluate((element) => (element as HTMLElement).scrollTop))
    .toBeGreaterThan(0);
});

// Слой выделения должен повторять геометрию нативного выделения по горизонтали
// и стыковаться по вертикали с межстрочным шагом (как в официальном просмотрщике
// pdf.js). Раньше заливка брала прямоугольники диапазона как есть: у встроенного
// шрифта бокс ниже шага (щели), у запасного — выше (нахлёст на соседние строки).
// Теперь полосы приводятся к шагу: стыкуются встык без щелей и нахлёста.
test('полоса выделения стыкуется по межстрочному шагу', async ({ page }) => {
  await openPdf(page, 1, true);

  const geometry = await content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const spans = Array.from(element.querySelectorAll('.textLayer span')).filter(
        (span) => span.firstChild,
      ) as HTMLElement[];
      if (spans.length < 2) {
        return null;
      }
      const doc = element.ownerDocument;
      const range = doc.createRange();
      range.setStartBefore(spans[0]);
      range.setEndAfter(spans[spans.length - 1]);
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      spans[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      const pageBounds = element.getBoundingClientRect();
      const nativeRects = Array.from(range.getClientRects()).filter(
        (rect) => rect.width > 0 && rect.height > 0,
      );
      return {
        nativeTop: Math.min(...nativeRects.map((rect) => rect.top - pageBounds.top)),
        nativeBottom: Math.max(...nativeRects.map((rect) => rect.bottom - pageBounds.top)),
        nativeLeft: Math.min(...nativeRects.map((rect) => rect.left - pageBounds.left)),
        nativeRight: Math.max(...nativeRects.map((rect) => rect.right - pageBounds.left)),
        pageWidth: pageBounds.width,
        pageHeight: pageBounds.height,
      };
    });
  expect(geometry).not.toBeNull();

  /* Заливка — полосы по строкам. Их прямоугольники и проверяются: раньше
     заливка была одним элементом с маской, и «полосами» служила только разметка
     для меток. */
  const bands = await content(page)
    .locator('.context-selection-band')
    .evaluateAll((elements) =>
      elements
        .map((element) => element.getBoundingClientRect())
        .sort((a, b) => a.top - b.top)
        .map((rect) => ({
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
        })),
    );
  expect(bands.length).toBeGreaterThanOrEqual(2);
  // Полосы соседних строк стыкуются по шагу: ни щелей, ни нахлёста. Прежний
  // контракт «заливка = нативные прямоугольники» давал щели (низкий бокс
  // встроенного шрифта) или нахлёст (высокий бокс запасного `monospace`).
  for (let index = 1; index < bands.length; index += 1) {
    const gap = bands[index].top - bands[index - 1].bottom;
    expect(gap).toBeLessThanOrEqual(1);
    expect(gap).toBeGreaterThanOrEqual(-1);
  }
  // Горизонталь совпадает с нативным выделением: полосы не сужаются.
  const maskLeft = Math.min(...bands.map((band) => band.left)) - geometry!.nativeLeft;
  const maskRight = Math.max(...bands.map((band) => band.right)) - geometry!.nativeRight;
  expect(Math.abs(maskLeft)).toBeLessThanOrEqual(2);
  expect(Math.abs(maskRight)).toBeLessThanOrEqual(2);
});

// Скан с невидимым OCR-слоем: невидимый текст спозиционирован короче растра.
// Правый край невидимой строки подгоняется под пятно чернил растра, иначе
// выделение (и цитата) справа короче видимой строки на одну-две буквы.
test('текстовый слой скана дотягивается до правого края растра', async ({ page }) => {
  await openPdf(page, 1, false, pdfScanBase64());

  const metrics = await content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const canvas = element.querySelector('canvas');
      const textLayer = element.querySelector('.textLayer');
      const span = textLayer?.querySelector('span');
      if (!(canvas instanceof HTMLCanvasElement) || !span) {
        return null;
      }
      const canvasRect = canvas.getBoundingClientRect();
      const spanRect = span.getBoundingClientRect();
      const ratio = canvasRect.width > 0 ? canvas.width / canvasRect.width : 1;
      const context = canvas.getContext('2d');
      if (!context) {
        return null;
      }
      const image = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let inkRight = -1;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const offset = (y * canvas.width + x) * 4;
          const luminance = (image[offset] + image[offset + 1] + image[offset + 2]) / 3;
          if (image[offset + 3] > 0 && luminance < 150 && x > inkRight) {
            inkRight = x;
          }
        }
      }
      if (inkRight < 0) {
        return null;
      }
      return {
        inkRight: (inkRight + 1) / ratio,
        spanRight: spanRect.right - canvasRect.left,
      };
    });

  expect(metrics).not.toBeNull();
  // Раньше невидимый слой не доходил до растра на ~9 px; теперь совпадает.
  expect(Math.abs(metrics!.spanRight - metrics!.inkRight)).toBeLessThanOrEqual(2);
});

// Цифровая страница со встроенным шрифтом: pdf.js раскладывал невидимый слой
// запасным шрифтом (`serif`/`sans-serif`), а ширину строки подгонял сжатием
// (`scaleX`). Пока метрики запасного шрифта близки к встроенному, буквы стоят
// верно; но в WebKitGTK запасной шрифт заметно шире, и буквы внутри длинной
// строки уезжали на целую букву — выделение и цитата смещались (выделение
// «века» давало «ека »). Слой должен стоять на встроенном шрифте страницы:
// тогда ширина любой подстроки в слое совпадает с ширинами PDF, и буква под
// точкой — та самая.
test('текстовый слой цифровой страницы ставит буквы по встроенному шрифту', async ({ page }) => {
  await openPdf(page, 1, false, pdfEmbeddedFontBase64());

  const measured = await content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const textLayer = element.querySelector('.textLayer');
      const span = textLayer?.querySelector('span');
      if (!span || !span.firstChild) {
        return null;
      }
      const pageWidth = element.getBoundingClientRect().width;
      const fontSize = 24;
      // Ширины глифов строки (1/1000 кегля) — те же, что в `/Widths` фикстуры.
      const widths = [
        301, 0, 0, 368, 435, 0, 502, 0, 266, 0, 0, 333, 400, 467, 0, 0, 0, 534, 298, 365, 432, 0, 0,
        0, 499,
      ];
      const text = 'misunderstandingly';
      const word = 'understandingly';
      const start = text.indexOf(word);
      const range = document.createRange();
      range.setStart(span.firstChild, start);
      range.setEnd(span.firstChild, start + word.length);
      let expected = 0;
      for (const character of word) {
        expected += widths[character.charCodeAt(0) - 97];
      }
      // Ширина слова в точках (1/1000 кегля) → в пикселях страницы.
      expected = (expected * fontSize * pageWidth) / (1000 * 612);
      return {
        fontFamily: getComputedStyle(span).fontFamily.split(',')[0].trim(),
        width: range.getBoundingClientRect().width,
        expected,
      };
    });

  expect(measured).not.toBeNull();
  // Слой стоит на встроенном шрифте страницы, а не на подстановочном.
  expect(measured!.fontFamily).not.toBe('sans-serif');
  // Ширина слова в слое совпадает с шириной по метрикам PDF: буквы не уехали.
  expect(Math.abs(measured!.width - measured!.expected)).toBeLessThanOrEqual(3);
});

// Высота полосы выделения берётся из инлайн-бокса шрифта слоя, а он может быть
// и ниже межстрочного шага (встроенный шрифт цифровой страницы — щели), и выше
// него (запасной `monospace` на сканах — нахлёст на соседние строки). Полосы
// приводятся к межстрочному шагу (см. `tileByLine` во вьюере): соседние полосы
// стыкуются встык при любой высоте бокса. Проверяется на шрифте с заниженными
// вертикальными метриками, где прежде между полосами была щель.
test('полосы выделения стыкуются по межстрочному шагу', async ({ page }) => {
  await openPdf(page, 1, false, pdfEmbeddedFontBase64());

  const gap = await content(page)
    .locator('.page')
    .first()
    .evaluate((element) => {
      const spans = Array.from(element.querySelectorAll('.textLayer span')).filter(
        (span) => span.firstChild && (span.textContent ?? '').trim().length > 1,
      ) as HTMLElement[];
      if (spans.length < 2) {
        return null;
      }
      const doc = element.ownerDocument;
      const range = doc.createRange();
      range.setStart(spans[0].firstChild!, 0);
      range.setEnd(spans[spans.length - 1].firstChild!, spans[spans.length - 1].firstChild!.length);
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      spans[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return new Promise<{ gap: number }>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const pageBox = element.getBoundingClientRect();
            const bands = Array.from(element.querySelectorAll('.context-selection-band'))
              .map((band) => {
                const rect = band.getBoundingClientRect();
                return {
                  top: rect.top - pageBox.top,
                  bottom: rect.bottom - pageBox.top,
                };
              })
              .sort((a, b) => a.top - b.top);
            // Зазор между полосами соседних строк: >0 — щель, <0 — нахлёст.
            const gaps = [];
            for (let index = 1; index < bands.length; index += 1) {
              gaps.push(bands[index].top - bands[index - 1].bottom);
            }
            resolve({ gap: Math.max(...gaps) });
          }),
        );
      });
    });

  expect(gap).not.toBeNull();
  // Соседние полосы стыкуются: ни щели, ни нахлёста на соседнюю строку.
  expect(gap!.gap).toBeLessThanOrEqual(0.5);
  expect(gap!.gap).toBeGreaterThanOrEqual(-0.5);
});

// Страница шире области чтения на 100 % не должна быть обрезана слева. Раньше
// `#pages` центрировала страницы (`align-items: center`), и широкая страница
// уходила влево за недостижимый край прокрутки: текст начинался «с середины
// слова». Теперь контейнер растягивается под страницу, и левый край виден.
test('страница шире области чтения доступна от левого края', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await openPdf(page, 1, false, pdfBase64Sized(900, 1300));

  const metrics = await content(page)
    .locator('#viewer')
    .evaluate(() => {
      const viewer = document.querySelector('#viewer') as HTMLElement;
      const pageEl = document.querySelector('.page') as HTMLElement;
      const viewerRect = viewer.getBoundingClientRect();
      const pageRect = pageEl.getBoundingClientRect();
      return {
        overflowX: viewer.scrollWidth > viewer.clientWidth + 1,
        leftGap: Math.round(pageRect.left - viewerRect.left),
      };
    });

  // Страница шире области чтения — есть горизонтальная прокрутка и левый край
  // страницы не обрезан.
  expect(metrics.overflowX).toBe(true);
  expect(metrics.leftGap).toBe(0);
});

test('серия нажатий масштаба даёт один переход', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openPdf(page, 3);
  await setZoom(page, 200);
  // Резкость до серии: растр должен быть плотнее CSS-пикселей.
  const density = () =>
    content(page)
      .locator('.page canvas')
      .first()
      .evaluate((canvas: HTMLCanvasElement) => ({
        px: canvas.width,
        css: Math.round(canvas.getBoundingClientRect().width),
      }));
  const before = await density();
  const frame = content(page);

  // Считаются сообщения масштаба, которые получает плагин: склейка отправляет
  // одно, а каждый отдельный шаг — своё. Ни канвасы, ни ширина страницы не
  // годятся: отрисовки отменяются по эпохе, а наблюдатель размера склеивает
  // изменения одного кадра.
  await frame.locator('#viewer').evaluate(() => {
    const counter = { zooms: 0 };
    (window as unknown as { __zoomMessages__?: typeof counter }).__zoomMessages__ = counter;
    window.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === 'zoom') {
        counter.zooms += 1;
      }
    });
  });

  // Серия — с человеческим темпом, но с запасом к пределу склейки
  // (`ZOOM_MAX_DELAY`): прежние 250 мс между кликами в сумме с накладными
  // расходами Playwright переваливали за предел, и на медленном раннере
  // исправная склейка законно распадалась на две серии.
  const smaller = page.getByRole('button', { name: 'Уменьшить масштаб' });
  for (let index = 0; index < 8; index += 1) {
    await smaller.click();
    await page.waitForTimeout(60);
  }

  // Счётчик перестал расти — сообщения доставлены; в сломанном случае каждая
  // ступень успевает отправить своё сообщение до этого момента.
  await expect
    .poll(
      async () => {
        const stable = () =>
          frame
            .locator('#viewer')
            .evaluate(
              () =>
                (window as unknown as { __zoomMessages__: { zooms: number } }).__zoomMessages__
                  .zooms,
            );
        const first = await stable();
        await page.waitForTimeout(400);
        const second = await stable();
        return first === second ? first : -1;
      },
      { timeout: 20000 },
    )
    .toBe(1);
  // Растр после серии той же плотности: масштаб не «прорисован» по шагам.
  const after = await density();
  expect(after.px / after.css).toBeCloseTo(before.px / before.css, 1);
});

test.describe('плотность растра на экране высокой плотности', () => {
  test.use({ deviceScaleFactor: 2 });

  test('растр PDF плотнее CSS-пикселей', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await openPdf(page, 2);
    const info = await content(page)
      .locator('.page canvas')
      .first()
      .evaluate((canvas: HTMLCanvasElement) => ({
        px: canvas.width,
        css: Math.round(canvas.getBoundingClientRect().width),
        dpr: window.devicePixelRatio,
      }));
    // Растр страницы должен быть плотнее одного пикселя на CSS-пиксель,
    // иначе текст выглядит ступенчатым на экране высокой плотности.
    expect(info.dpr).toBeGreaterThan(1);
    expect(info.px / info.css).toBeGreaterThan(1);
  });
});

test('быстрая серия кликов PDF не рисует промежуточные масштабы', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openPdf(page, 3);
  await setZoom(page, 300);
  // Считаем отрисовки страницы: каждая даёт новую ширину канваса.
  const widths: number[] = [];
  const until = Date.now() + 15000;
  let stop = false;
  const watch = (async () => {
    let last = -1;
    while (!stop && Date.now() < until) {
      const px = await content(page)
        .locator('.page canvas')
        .first()
        .evaluate((canvas: HTMLCanvasElement) => canvas.width);
      if (px !== last) {
        widths.push(px);
        last = px;
      }
      await page.waitForTimeout(40);
    }
  })();
  // Клики без паузы: пользователь жмёт подряд.
  for (let index = 0; index < 8; index += 1) {
    await page.getByRole('button', { name: 'Уменьшить масштаб' }).click();
  }
  await page.waitForTimeout(9000);
  stop = true;
  await watch;
  // Серия — один переход: промежуточные масштабы не отрисовываются.
  expect(widths.length, JSON.stringify(widths)).toBeLessThanOrEqual(2);
});

/** Протяжка мышью внутри области содержимого от точки к точке. */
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

/** Текущее выделение в области содержимого. */
async function selectedText(page: Page): Promise<string> {
  return content(page)
    .locator('#viewer')
    .evaluate((element) => element.ownerDocument.getSelection()?.toString() ?? '');
}

/** Геометрия первой страницы, её первого слова и видимой области. */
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

// Браузер достраивает выделение от ближайшего текста до указателя. Поэтому
// протяжка, начатая в поле страницы (мимо слова), выделяла не текст, а область
// всего документа. Выделение должно начинаться только на слове текстового слоя.
test('протяжка с поля страницы не выделяет текст PDF', async ({ page }) => {
  await openPdf(page, 3);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  // Начало — в поле страницы ниже слов, конец — на слове первой строки.
  await dragInContent(
    page,
    { x: geometry!.page.x + 30, y: geometry!.viewer.bottom - 40 },
    { x: geometry!.word.x + 30, y: geometry!.word.middle },
  );
  expect(await selectedText(page)).toBe('');
});

// Протяжка, уведённая за текст, раньше продолжала выделение по всем следующим
// страницам документа, и выделение становилось областью, а не текстом.
test('протяжка за пределы текста не захватывает соседнюю страницу PDF', async ({ page }) => {
  await openPdf(page, 3);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  await dragInContent(
    page,
    { x: geometry!.word.x + 2, y: geometry!.word.middle },
    { x: geometry!.word.x + 30, y: geometry!.viewer.bottom - 10 },
  );
  const text = await selectedText(page);
  expect(text).toContain('Page 1');
  expect(text).not.toContain('Page 2');
});

// Ограничение действует только на время протяжки: после неё нативное выделение
// возвращается, и обычные способы выделить текст работают как прежде.
test('после протяжки Ctrl+A выделяет весь документ PDF', async ({ page }) => {
  await openPdf(page, 2);
  const geometry = await pageGeometry(page);
  expect(geometry).not.toBeNull();
  await dragInContent(
    page,
    { x: geometry!.word.x + 2, y: geometry!.word.middle },
    { x: geometry!.word.right - 2, y: geometry!.word.middle },
  );
  expect(await selectedText(page)).toContain('Page 1');
  await page.keyboard.press('Control+a');
  const text = await selectedText(page);
  expect(text).toContain('Page 1');
  expect(text).toContain('Page 2');
});

/**
 * PDF из двух страниц с аннотацией-ссылкой на второй странице.
 *
 * Так выглядит оглавление в настоящих книгах: пункт содержания — не текст, а
 * аннотация `Link` с прямоугольником и целью перехода.
 */
function buildPdfWithLink(): string {
  const objects: string[] = [];
  objects.push('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj');
  objects.push('2 0 obj<</Type/Pages/Kids[3 0 R 5 0 R]/Count 2>>endobj');
  objects.push(
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 7 0 R>>>>/Annots[8 0 R]>>endobj',
  );
  const first = 'BT /F1 24 Tf 72 700 Td (Go to page 2) Tj ET';
  objects.push(`4 0 obj<</Length ${first.length}>>stream\n${first}\nendstream endobj`);
  objects.push(
    '5 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 6 0 R/Resources<</Font<</F1 7 0 R>>>>>>endobj',
  );
  const second = 'BT /F1 24 Tf 72 700 Td (Page 2) Tj ET';
  objects.push(`6 0 obj<</Length ${second.length}>>stream\n${second}\nendstream endobj`);
  objects.push('7 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj');
  objects.push(
    '8 0 obj<</Type/Annot/Subtype/Link/Rect[70 695 320 732]/Border[0 0 0]/Dest[5 0 R/XYZ null null null]>>endobj',
  );
  return `%PDF-1.4\n${objects.join('\n')}\ntrailer<</Root 1 0 R>>\n%%EOF`;
}

test('ссылка оглавления в PDF переводит на нужную страницу', async ({ page }) => {
  const data = Buffer.from(buildPdfWithLink(), 'binary').toString('base64');
  await openPdf(page, 2, false, data);

  // Аннотация превращена в нажимаемый прямоугольник поверх страницы.
  const link = content(page).locator('.page-link');
  await expect(link).toHaveCount(1);
  await link.click();

  // Переход выполнен: страница 2 у верха области чтения.
  await expect(page.getByTestId('reader-page-count')).toBeVisible();
  await expect
    .poll(async () =>
      content(page)
        .locator('.page')
        .first()
        .evaluate((element) => element.getBoundingClientRect().bottom < 0),
    )
    .toBe(true);
});

// Клавиши в книге формата пересылаются в приложение: собственной навигации у
// плагина нет, распознанная комбинация становится действием единого реестра.
test('клавиши прокрутки страничной книги обрабатывает реестр приложения', async ({ page }) => {
  await openPdf(page, 6);
  await expect(page.getByLabel('Текущая страница')).toHaveValue('1');

  // Фокус в книге: событие не доходит до окна приложения и пересылается плагином.
  await content(page).locator('#viewer').click();
  await page.keyboard.press('End');

  await expect
    .poll(async () => await page.getByLabel('Текущая страница').inputValue(), {
      timeout: 15000,
    })
    .toBe('6');

  await page.keyboard.press('Home');
  await expect
    .poll(async () => await page.getByLabel('Текущая страница').inputValue(), {
      timeout: 15000,
    })
    .toBe('1');
});

test('Ctrl+F в страничной книге открывает общую панель поиска', async ({ page }) => {
  await openPdf(page, 3);
  await content(page).locator('#viewer').click();

  await page.keyboard.press('Control+f');
  const search = page.getByTestId('reader-search');
  await expect(search).toBeVisible();
  await expect(search.getByRole('textbox')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
});

/** Основные цвета растра страницы внутри прямоугольника заметки. */
async function notePixels(page: Page) {
  return content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const pageEl = document.querySelector('.page') as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const note = pageEl.querySelector('.note') as HTMLElement;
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

test('подсветка заметки в тёмной теме остаётся цветной, а не красит буквы', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await content(page)
    .locator('.page')
    .first()
    .locator('.textLayer')
    .evaluate((layer) => {
      const span = Array.from(layer.querySelectorAll('span')).find((s) => s.firstChild);
      if (!span) {
        return;
      }
      const document = layer.ownerDocument;
      const range = document.createRange();
      range.selectNodeContents(span);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  // Синяя: у неё светлая подпись, и перевёрнутые цвета дают белое пятно.
  await page.getByTestId('quote-menu').getByTestId('note-color-blue').click();

  const light = await notePixels(page);
  expect(light).toEqual(['16,109,197', '247,243,236']);

  await page.getByTestId('reader-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-reader-theme', 'dark');

  // Та же пара цветов: заливка цветом заметки, текст — цветом подписи.
  // Дефект: подсветка брала перекрашенный растр, бумага и буквы менялись
  // местами, и выделение проваливалось в цвет подписи (белое пятно).
  await expect.poll(async () => notePixels(page)).toEqual(light);
});

test('мигание заметки двойное и короткое', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);

  // Наблюдатель ставится до клика: иначе первое гашение проходит, пока тест
  // дотягивается до области книги, и виден только второй.
  await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const state = { pulses: 0, was: false, first: 0, last: 0 };
      (window as unknown as { __pulse?: typeof state }).__pulse = state;
      const tick = () => {
        // Мишень ищется каждый кадр: наложения перерисовываются, и прежний
        // узел к следующему гашению уже не в документе.
        const note = document.querySelector('.page .note') as HTMLElement | null;
        const on = note?.dataset.flashHidden === 'true';
        if (on && !state.was) {
          state.pulses += 1;
          if (state.first === 0) {
            state.first = performance.now();
          }
        }
        if (on) {
          state.last = performance.now();
        }
        state.was = on;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  await page.getByTestId('notes-item-link').click();
  await page.waitForTimeout(1500);
  const pulses = await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const state = (
        window as unknown as { __pulse?: { pulses: number; first: number; last: number } }
      ).__pulse;
      return {
        pulses: state?.pulses ?? 0,
        duration: (state?.last ?? 0) - (state?.first ?? 0),
      };
    });
  // Гашение двойное: одиночное на пёстрой странице почти незаметно.
  expect(pulses.pulses).toBe(2);
  // И короткое: подсказка не должна задерживать взгляд на себе.
  expect(pulses.duration).toBeLessThan(400);
});

test('мигание гасит подсветку в растре, а не красит её', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTextOnPage(page, 1);
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  /** Есть ли цвет заметки в растре на месте подсветки. */
  const hasHighlight = () =>
    content(page)
      .locator('.page')
      .first()
      .evaluate(() => {
        const pageEl = document.querySelector('.page') as HTMLElement;
        const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
        const note = pageEl.querySelector('.note') as HTMLElement;
        const pageRect = pageEl.getBoundingClientRect();
        const noteRect = note.getBoundingClientRect();
        const ratio = canvas.width / pageRect.width;
        const data = canvas
          .getContext('2d')!
          .getImageData(
            Math.round((noteRect.left - pageRect.left) * ratio),
            Math.round((noteRect.top - pageRect.top) * ratio),
            Math.max(1, Math.round(noteRect.width * ratio)),
            Math.max(1, Math.round(noteRect.height * ratio)),
          ).data;
        let colored = 0;
        for (let offset = 0; offset < data.length; offset += 4) {
          // Жёлтая заливка: красный и зелёный много выше синего.
          if (data[offset] > 200 && data[offset + 1] > 160 && data[offset + 2] < 140) {
            colored += 1;
          }
        }
        return colored;
      });

  expect(await hasHighlight()).toBeGreaterThan(0);

  // Во время мигания подсветка в растре гаснет, потом возвращается.
  await page.getByTestId('notes-item-link').click();
  const seen = await content(page)
    .locator('.page')
    .first()
    .evaluate(async () => {
      const pageEl = document.querySelector('.page') as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const ratio = canvas.width / pageEl.getBoundingClientRect().width;
      const samples: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 1200) {
        const note = document.querySelector('.page .note') as HTMLElement | null;
        if (!note) {
          samples.push(-1);
        } else {
          const pageRect = pageEl.getBoundingClientRect();
          const noteRect = note.getBoundingClientRect();
          const data = canvas
            .getContext('2d')!
            .getImageData(
              Math.round((noteRect.left - pageRect.left) * ratio),
              Math.round((noteRect.top - pageRect.top) * ratio),
              Math.max(1, Math.round(noteRect.width * ratio)),
              Math.max(1, Math.round(noteRect.height * ratio)),
            ).data;
          let colored = 0;
          for (let offset = 0; offset < data.length; offset += 4) {
            if (data[offset] > 200 && data[offset + 1] > 160 && data[offset + 2] < 140) {
              colored += 1;
            }
          }
          samples.push(colored);
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return samples;
    });
  // В растре заливка действительно исчезала и возвращалась: мигание видно.
  expect(seen.some((value) => value === 0)).toBe(true);
  expect(seen.some((value) => value > 0)).toBe(true);
});

test('мигание текстовой заметки не перерисовывает страницу', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTool(page, 'Текст');
  await content(page)
    .locator('.page')
    .first()
    .click({ position: { x: 300, y: 260 } });
  const editor = page.getByTestId('text-card-editor');
  await editor.getByLabel('Текст заметки').fill('Мысль');
  await editor.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Карточка живёт в разметке, а не в растре: мигание не должно трогать растр,
  // иначе страница на миг гасла бы и читалась как подгрузка.
  await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const pageEl = document.querySelector('.page') as HTMLElement;
      const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement;
      const counters = { paints: 0 };
      (window as unknown as { __paintCounters?: typeof counters }).__paintCounters = counters;
      const proto = CanvasRenderingContext2D.prototype;
      const drawImage = proto.drawImage;
      proto.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
        if (canvas === this.canvas) {
          counters.paints += 1;
        }
        return (drawImage as (...a: unknown[]) => void).apply(this, args);
      };
    });

  const paints = () =>
    content(page)
      .locator('.page')
      .first()
      .evaluate(
        () =>
          (window as unknown as { __paintCounters?: { paints: number } }).__paintCounters?.paints ??
          -1,
      );

  const before = await paints();
  await page.getByTestId('notes-item-link').click();
  await page.waitForTimeout(1200);
  // Ни одной перерисовки растра за всё мигание.
  expect(await paints()).toBe(before);
});

test('мигает только выбранная заметка: соседние подсветки не гаснут', async ({ page }) => {
  await openPdf(page, 3, true);
  await page.getByTestId('project-notes-toggle').click();

  // Две цитаты: по первой и второй строке страницы.
  for (const index of [0, 1]) {
    await content(page)
      .locator('.page')
      .first()
      .locator('.textLayer')
      .evaluate((layer, i) => {
        const spans = Array.from(layer.querySelectorAll('span')).filter((s) => s.firstChild);
        const span = spans[i];
        if (!span) {
          return;
        }
        const document = layer.ownerDocument;
        const range = document.createRange();
        range.selectNodeContents(span);
        const selection = document.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }, index);
    await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();
  }
  await expect(page.getByTestId('notes-item')).toHaveCount(2);

  // Наблюдатель ставится до клика: каждый кадр он запоминает, какие заметки
  // были скрыты гашением. Мишень ищется каждый кадр: наложения перерисовываются.
  await content(page)
    .locator('.page')
    .first()
    .evaluate(() => {
      const hidden = new Map<string, number>();
      (window as unknown as { __hidden?: typeof hidden }).__hidden = hidden;
      const tick = () => {
        for (const note of Array.from(document.querySelectorAll('.page [data-note-id]'))) {
          const el = note as HTMLElement;
          const id = el.dataset.noteId ?? '';
          if (el.dataset.flashHidden === 'true') {
            hidden.set(id, (hidden.get(id) ?? 0) + 1);
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  const selected =
    (await content(page)
      .locator('.page')
      .first()
      .evaluate(() => (document.querySelector('.page .note') as HTMLElement).dataset.noteId)) ?? '';
  await page.getByTestId('notes-item-link').first().click();
  await page.waitForTimeout(1400);
  const hidden = await content(page)
    .locator('.page')
    .first()
    .evaluate(() => [
      ...((window as unknown as { __hidden?: Map<string, number> }).__hidden ?? new Map()),
    ]);
  const hiddenOf = (id: string) => hidden.find(([key]) => key === id)?.[1] ?? 0;
  // Мигающая заметка гасла: её скрывали в разметке.
  expect(hiddenOf(selected)).toBeGreaterThan(0);
  // Соседняя — нет: её гашение не включалось ни разу.
  for (const [id, count] of hidden) {
    if (id === selected) {
      continue;
    }
    expect(count).toBe(0);
  }
});

test('фигура при переходе получает рамку по своей области', async ({ page }) => {
  await openPdf(page, 3);
  await page.getByTestId('project-notes-toggle').click();
  await selectTool(page, 'Фигура');
  const pageEl = content(page).locator('.page').first();
  await pageEl.dragTo(pageEl, {
    sourcePosition: { x: 300, y: 260 },
    targetPosition: { x: 460, y: 360 },
  });
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Рамка живёт только во время мигания, поэтому её ловит наблюдатель.
  await pageEl.evaluate(() => {
    const seen: unknown[] = [];
    (window as unknown as { __frames?: unknown[] }).__frames = seen;
    const tick = () => {
      const frame = document.querySelector('.note-shape-frame') as HTMLElement | null;
      if (frame) {
        const box = frame.getBoundingClientRect();
        const item = {
          x: Math.round(box.x),
          y: Math.round(box.y),
          w: Math.round(box.width),
          h: Math.round(box.height),
        };
        if (!seen.some((value) => JSON.stringify(value) === JSON.stringify(item))) {
          seen.push(item);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await page.getByTestId('notes-item-link').click();
  await page.waitForTimeout(1400);
  const result = await pageEl.evaluate(() => {
    const graphic = document.querySelector(
      '.note-shape line, .note-shape rect, .note-shape ellipse',
    );
    const box = graphic?.getBoundingClientRect();
    return {
      frames: (window as unknown as { __frames?: unknown[] }).__frames ?? [],
      shape: box
        ? {
            x: Math.round(box.x),
            y: Math.round(box.y),
            w: Math.round(box.width),
            h: Math.round(box.height),
          }
        : null,
    };
  });
  // Рамка совпадает с областью фигуры. Дефект: рамка ставилась на SVG-слой,
  // который занимает всю страницу, и шла по её краю.
  expect(result.frames).toContainEqual(result.shape);
});
