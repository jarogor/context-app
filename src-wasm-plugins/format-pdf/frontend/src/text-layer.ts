import type { PdfPage, PdfTextContent } from './engine';

const invisibleScan = new Map<number, boolean>();

export async function textContentWithPageFonts(page: PdfPage): Promise<PdfTextContent> {
  const content = await page.getTextContent();
  for (const name of Object.keys(content.styles)) {
    const style = content.styles[name];
    if (style.fontFamily && !style.fontFamily.includes(`"${name}"`)) {
      style.fontFamily = `"${name}", ${style.fontFamily}`;
    }
  }
  return content;
}

export async function waitForPageFonts(
  content: PdfTextContent,
  maxWaitMillis = 1500,
): Promise<void> {
  const names = Object.keys(content.styles);
  if (names.length === 0) {
    return;
  }
  try {
    const loads = names.map((name) =>
      document.fonts.load(`1em "${name}"`).catch(() => undefined),
    );
    await Promise.race([
      Promise.all(loads),
      new Promise<void>((resolve) => setTimeout(resolve, maxWaitMillis)),
    ]);
  } catch (error) {
  }
}

export async function isInvisibleScan(
  page: PdfPage,
  ops: Record<string, number>,
): Promise<boolean> {
  const number = page.pageNumber;
  if (invisibleScan.has(number)) {
    return invisibleScan.get(number) as boolean;
  }
  let result: boolean;
  try {
    const operations = await page.getOperatorList();
    let mode = 0;
    let images = 0;
    let texts = 0;
    let invisible = true;
    for (let index = 0; index < operations.fnArray.length; index += 1) {
      const fn = operations.fnArray[index];
      if (fn === ops.setTextRenderingMode) {
        mode = operations.argsArray[index][0] as number;
      } else if (fn === ops.showText) {
        texts += 1;
        if (mode !== 3) {
          invisible = false;
        }
      } else if (fn === ops.paintImageXObject || fn === ops.paintInlineImageXObject) {
        images += 1;
      }
    }
    result = images > 0 && texts > 0 && invisible;
  } catch (error) {
    result = false;
  }
  invisibleScan.set(number, result);
  return result;
}

export async function waitForRasterInk(
  canvas: HTMLCanvasElement,
  maxWaitMillis = 500,
): Promise<boolean> {
  const width = canvas.width;
  const height = canvas.height;
  if (width <= 0 || height <= 0) {
    return false;
  }
  const stepX = Math.max(1, Math.floor(width / 128));
  const stepY = Math.max(1, Math.floor(height / 128));
  const started = performance.now();
  const hasInk = (): boolean => {
    let context: CanvasRenderingContext2D | null;
    try {
      context = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    } catch (error) {
      return false;
    }
    if (!context) {
      return false;
    }
    let pixels: Uint8ClampedArray;
    try {
      pixels = context.getImageData(0, 0, width, height).data;
    } catch (error) {
      return true;
    }
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const index = (y * width + x) * 4;
        if (
          pixels[index + 3] > 0 &&
          (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3 < 150
        ) {
          return true;
        }
      }
    }
    return false;
  };
  for (;;) {
    if (hasInk()) {
      return true;
    }
    if (performance.now() - started >= maxWaitMillis) {
      return false;
    }
    await nextFrame();
  }
}

function nextFrame(): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) {
        return;
      }
      done = true;
      resolve();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(finish);
    }
    setTimeout(finish, 16);
  });
}

export function alignTextLayer(
  textLayerEl: HTMLElement,
  canvas: HTMLCanvasElement,
  pageBounds: DOMRect,
  dark = false,
): number {
  const canvasRect = canvas.getBoundingClientRect();
  const ratio = canvasRect.width > 0 ? canvas.width / canvasRect.width : 1;
  const cw = canvas.width;
  const ch = canvas.height;
  if (cw <= 0 || ch <= 0 || ratio <= 0) {
    return 0;
  }
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      context = canvas.getContext('2d');
    }
  } catch (error) {
    return 0;
  }
  if (!context) {
    return 0;
  }
  let pixels: Uint8ClampedArray;
  try {
    pixels = context.getImageData(0, 0, cw, ch).data;
  } catch (error) {
    return 0;
  }
  const isInk = (x: number, y: number): boolean => {
    const index = (y * cw + x) * 4;
    if (pixels[index + 3] === 0) {
      return false;
    }
    const luminance = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
    return dark ? luminance > 150 : luminance < 150;
  };
  const measured: { span: HTMLElement; rect: DOMRect }[] = [];
  for (const span of textLayerEl.querySelectorAll('span')) {
    if (!span || (span.textContent || '').trim().length <= 1) {
      continue;
    }
    const rect = (span as HTMLElement).getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      continue;
    }
    measured.push({ span: span as HTMLElement, rect });
  }
  measured.sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
  const lines: { top: number; bottom: number; spans: { span: HTMLElement; rect: DOMRect }[] }[] = [];
  for (const item of measured) {
    const line = lines[lines.length - 1];
    if (line) {
      const overlap =
        Math.min(line.bottom, item.rect.bottom) - Math.max(line.top, item.rect.top);
      const minHeight = Math.min(line.bottom - line.top, item.rect.height);
      if (overlap > minHeight * 0.5) {
        line.top = Math.min(line.top, item.rect.top);
        line.bottom = Math.max(line.bottom, item.rect.bottom);
        line.spans.push(item);
        continue;
      }
    }
    lines.push({ top: item.rect.top, bottom: item.rect.bottom, spans: [item] });
  }
  let aligned = 0;
  for (const line of lines) {
    const fontSize = parseFloat(getComputedStyle(line.spans[0].span).fontSize) || 0;
    if (fontSize <= 0) {
      continue;
    }
    const y0 = Math.max(0, Math.floor((line.top - canvasRect.top) * ratio));
    const y1 = Math.min(ch - 1, Math.ceil((line.bottom - canvasRect.top) * ratio));
    if (y0 > y1) {
      continue;
    }
    const bandTop = Math.min(...line.spans.map((item) => item.rect.left));
    const x0 = Math.max(0, Math.floor((bandTop - canvasRect.left) * ratio) - 1);
    const x1 = cw - 1;
    if (x0 > x1) {
      continue;
    }
    const columns = new Uint8Array(x1 - x0 + 1);
    const rowInk = new Int32Array(y1 - y0 + 1);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        if (isInk(x, y)) {
          columns[x - x0] = 1;
          rowInk[y - y0] += 1;
        }
      }
    }
    const bandWidth = x1 - x0 + 1;
    let ruled = false;
    for (const count of rowInk) {
      if (count > bandWidth * 0.7) {
        ruled = true;
        break;
      }
    }
    if (ruled) {
      continue;
    }
    const pageWidth = pageBounds.width;
    const tail = line.spans.reduce((a, b) => (b.rect.right > a.rect.right ? b : a));
    const maxGap = Math.max(2, Math.round(0.7 * fontSize * ratio));
    const spanBoxRight = Math.min(
      columns.length - 1,
      Math.ceil((tail.rect.right - canvasRect.left) * ratio) - x0,
    );
    let anchor = -1;
    for (let x = spanBoxRight; x >= 0; x -= 1) {
      if (columns[x] === 1) {
        anchor = x;
        break;
      }
    }
    if (anchor < 0) {
      continue;
    }
    let runEnd = anchor;
    let gap = 0;
    for (let x = anchor + 1; x < columns.length; x += 1) {
      if (columns[x] === 1) {
        runEnd = x;
        gap = 0;
      } else if (++gap > maxGap) {
        break;
      }
    }
    if (runEnd >= columns.length - 1) {
      continue;
    }
    const inkRight =
      ((x0 + runEnd + 1) / ratio + canvasRect.left - pageBounds.left) / pageWidth;
    const lineLeft = Math.min(...line.spans.map((item) => item.rect.left));
    const lineRight = Math.max(...line.spans.map((item) => item.rect.right));
    const lineStart = (lineLeft - pageBounds.left) / pageWidth;
    const lineEnd = (lineRight - pageBounds.left) / pageWidth;
    const lineWidth = lineEnd - lineStart;
    const inkWidth = inkRight - lineStart;
    if (lineWidth <= 0.001 || inkWidth <= lineWidth) {
      continue;
    }
    const ratioToInk = inkWidth / lineWidth;
    if (ratioToInk > 1.4) {
      continue;
    }
    let changed = false;
    for (const item of line.spans) {
      const matrix = getComputedStyle(item.span).transform;
      const base =
        matrix === 'none'
          ? [1, 0, 0, 1, 0, 0]
          : matrix
              .slice(matrix.indexOf('(') + 1, -1)
              .split(',')
              .map(Number);
      if (!base[0] || base[1] !== 0 || base[2] !== 0) {
        continue;
      }
      const spanLeft = (item.rect.left - pageBounds.left) / pageWidth;
      const newLeft = lineStart + (spanLeft - lineStart) * ratioToInk;
      item.span.style.left = `${newLeft * pageWidth}px`;
      item.span.style.transformOrigin = '0% 0%';
      item.span.style.transform = `matrix(${base[0] * ratioToInk}, ${base[1]}, ${base[2]}, ${base[3]}, ${base[4]}, ${base[5]})`;
      changed = true;
    }
    if (changed) {
      aligned += 1;
    }
  }
  return aligned;
}
