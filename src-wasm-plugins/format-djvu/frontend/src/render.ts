import { newPixmap, renderRequest, type DjVuModule, type DjVuPage } from './engine';
import { SELECTION_LAYER_CLASS, TEXT_LAYER_CLASS, overlayOf, scrollProgress, viewer } from './dom';
import {
  listHeight,
  pageOffset,
  pageSize,
  realizeWindow,
  rebuildMetrics,
  resetList,
} from './list';
import { drawNotes } from './notes';
import { post } from './protocol';
import { renderSelection } from './selection';
import { state, type CanvasInfo, type RenderedEntry } from './state';
import { alignTextLayerToRaster, buildTextLayer, fitTextLayer } from './text-layer';
import { recolorCanvas, recolorPixels } from './theme';
import { markPage } from './search';
import { boundedRatio, desiredWindow, snapToDevice, type WindowBox } from './viewport';

export function pageNumber(pageEl: HTMLElement): number {
  return Number(pageEl.dataset.page);
}

export const CSS_DPI = 96;

export function naturalPageSize(page: DjVuPage): { width: number; height: number } {
  const stored = page.dpi() || 300;
  const dpi = effectiveDpi(page);
  return {
    width: (page.width_at(stored) * CSS_DPI) / dpi,
    height: (page.height_at(stored) * CSS_DPI) / dpi,
  };
}

export function resizePages(): void {
  rebuildMetrics();
  for (const [page, pageEl] of state.pages) {
    const size = pageSize(page - 1);
    pageEl.style.width = size.width + 'px';
    pageEl.style.height = size.height + 'px';
  }
}

export function layoutPages(): void {
  resetList();
  state.renderToken += 1;
  renderQueue = [];
  fullQueue = [];
  if (renderTimer !== null) {
    clearTimeout(renderTimer);
    renderTimer = null;
  }
  if (fullTimer !== null) {
    clearTimeout(fullTimer);
    fullTimer = null;
  }
  if (settleTimer !== null) {
    clearTimeout(settleTimer);
    settleTimer = null;
  }
  if (warmTimer !== null) {
    clearTimeout(warmTimer);
    warmTimer = null;
  }
  rebuildMetrics();
  realizeWindow();
}

export function reportState(): void {
  post({
    type: 'state',
    value: { page: state.currentPage, pages: state.pageCount, zoom: state.zoom },
  });
  post({ type: 'progress', value: scrollProgress() });
}

function nativePixelsPerCss(page: DjVuPage, viewport: { width: number; height: number }): number {
  const stored = Math.max(1, page.dpi() || 300);
  const width = page.width_at(Math.round(stored));
  return viewport.width > 0 ? width / viewport.width : 1;
}

function setupCanvas(
  pageEl: HTMLElement,
  viewport: { width: number; height: number },
  nativeRatio: number,
): {
  canvas: HTMLCanvasElement;
  info: CanvasInfo;
} {
  const canvas = document.createElement('canvas');
  const rect = pageEl.getBoundingClientRect();
  const viewerRect = viewer.getBoundingClientRect();
  const base: WindowBox = desiredWindow(
    rect,
    viewerRect,
    { width: viewer.clientWidth, height: viewer.clientHeight },
    viewport,
    window.devicePixelRatio || 1,
  );
  const ratio = Math.max(
    0.25,
    Math.min(boundedRatio(base.width, base.height, window.devicePixelRatio || 1), nativeRatio),
  );
  const absX0 = snapToDevice(rect.left + base.x0, ratio);
  const absY0 = snapToDevice(rect.top + base.y0, ratio);
  const absRight = snapToDevice(rect.left + base.x0 + base.width, ratio);
  const absBottom = snapToDevice(rect.top + base.y0 + base.height, ratio);
  const x = absX0 - rect.left;
  const y = absY0 - rect.top;
  const width = Math.max(1, absRight - absX0);
  const height = Math.max(1, absBottom - absY0);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.left = x + 'px';
  canvas.style.top = y + 'px';
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  return { canvas, info: { x, y, width, height, ratio } };
}

export function releaseWindowPages(): void {
  state.renderToken += 1;
  renderQueue = [];
  fullQueue = [];
  if (renderTimer !== null) {
    clearTimeout(renderTimer);
    renderTimer = null;
  }
  if (fullTimer !== null) {
    clearTimeout(fullTimer);
    fullTimer = null;
  }
  if (warmTimer !== null) {
    clearTimeout(warmTimer);
    warmTimer = null;
  }
  for (const pageEl of state.pages.values()) {
    if (!preserveOldRaster(pageEl)) {
      releasePage(pageEl);
    }
  }
}

function preserveOldRaster(pageEl: HTMLElement): boolean {
  const entry = state.rendered.get(pageEl);
  if (!entry) {
    return false;
  }
  entry.textLayer.remove();
  const wholePage = Math.abs(entry.info.x) < 0.5 && Math.abs(entry.info.y) < 0.5;
  state.rendered.delete(pageEl);
  delete pageEl.dataset.rendered;
  if (!wholePage) {
    entry.canvas.remove();
    return true;
  }
  entry.canvas.style.left = '0';
  entry.canvas.style.top = '0';
  entry.canvas.style.width = '100%';
  entry.canvas.style.height = '100%';
  return true;
}

export function releasePage(pageEl: HTMLElement): void {
  state.pending.delete(pageEl);
  const entry = state.rendered.get(pageEl);
  delete pageEl.dataset.rendered;
  const selectionLayer = pageEl.querySelector(`.${SELECTION_LAYER_CLASS}`);
  if (selectionLayer) {
    selectionLayer.remove();
  }
  if (!entry) {
    for (const stale of Array.from(pageEl.querySelectorAll('canvas'))) {
      stale.remove();
    }
    return;
  }
  entry.canvas.remove();
  entry.textLayer.remove();
  state.rendered.delete(pageEl);
}

function detachForRerender(pageEl: HTMLElement): RenderedEntry | null {
  const entry = state.rendered.get(pageEl);
  state.rendered.delete(pageEl);
  delete pageEl.dataset.rendered;
  if (entry) {
    entry.textLayer.remove();
  }
  return entry || null;
}

function restoreRendered(pageEl: HTMLElement, entry: RenderedEntry | null): void {
  if (entry && pageEl.isConnected && !state.rendered.has(pageEl)) {
    state.rendered.set(pageEl, entry);
    pageEl.dataset.rendered = '1';
  }
}

const PREVIEW_SCALE = 1 / 2;

function effectiveDpi(page: DjVuPage): number {
  const stored = page.dpi() || 300;
  return stored >= 24 && stored <= 1200 ? stored : 300;
}

function rasterDpi(page: DjVuPage, canvas: HTMLCanvasElement): number {
  const native = Math.max(1, Math.round(page.dpi() || 300));
  const nativeWidth = page.width_at(native);
  if (!(nativeWidth > 0) || !(canvas.width > 0)) {
    return native;
  }
  const fromCanvas = Math.round((native * canvas.width) / nativeWidth);
  return Math.max(native, Math.max(1, fromCanvas));
}

export function renderPage(
  pageEl: HTMLElement,
  preserve: RenderedEntry | null = null,
  token: number = state.renderToken,
): void {
  const doc = state.doc;
  if (state.rendered.has(pageEl) || state.pending.has(pageEl) || !doc) {
    restoreRendered(pageEl, preserve);
    return;
  }
  const index = pageNumber(pageEl) - 1;
  state.pending.add(pageEl);
  let page: DjVuPage;
  try {
    page = doc.page(index);
  } catch {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  if (!state.naturalSizes[index]) {
    const measured = naturalPageSize(page);
    state.naturalSizes[index] = measured;
    if (
      Math.abs(measured.width - state.defaultSize.width) > 1 ||
      Math.abs(measured.height - state.defaultSize.height) > 1
    ) {
      rebuildMetrics();
      scheduleWindowRefresh();
    }
  }
  const viewport = pageSize(index);
  pageEl.style.width = viewport.width + 'px';
  pageEl.style.height = viewport.height + 'px';

  const setup = setupCanvas(pageEl, viewport, nativePixelsPerCss(page, viewport));
  const canvas = setup.canvas;
  const info = setup.info;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const overlay = overlayOf(pageEl);
  if (!context || !overlay) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  const dpi = rasterDpi(page, canvas);
  const preview = document.createElement('canvas');
  const previewSide = Math.max(64, Math.round(info.width * PREVIEW_SCALE));
  preview.width = Math.max(1, previewSide);
  preview.height = Math.max(1, Math.round((previewSide * info.height) / Math.max(1, info.width)));
  preview.style.left = info.x + 'px';
  preview.style.top = info.y + 'px';
  preview.style.width = info.width + 'px';
  preview.style.height = info.height + 'px';
  try {
    drawRaster(page, preview, info, viewport, Math.max(1, Math.round(dpi * PREVIEW_SCALE)));
    recolorCanvas(preview, state.readerTheme, state.pageColors);
  } catch {
    const previewContext = preview.getContext('2d');
    previewContext?.clearRect(0, 0, preview.width, preview.height);
  }
  if (token !== state.renderToken) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  for (const stale of Array.from(pageEl.querySelectorAll('canvas'))) {
    stale.remove();
  }
  pageEl.insertBefore(preview, overlay);
  if (preserve) {
    preserve.canvas.remove();
    preserve.textLayer.remove();
  }

  fullQueue.push({ page, pageEl, info, viewport, dpi, token });
  scheduleFullQueue();
}

interface FullJob {
  page: DjVuPage;
  pageEl: HTMLElement;
  info: CanvasInfo;
  viewport: { width: number; height: number };
  dpi: number;
  token: number;
}

function renderFullPage(
  pageEl: HTMLElement,
  page: DjVuPage,
  info: CanvasInfo,
  viewport: { width: number; height: number },
  dpi: number,
  token: number,
): void {
  if (token !== state.renderToken || !pageEl.isConnected) {
    state.pending.delete(pageEl);
    return;
  }
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    state.pending.delete(pageEl);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(info.width * info.ratio));
  canvas.height = Math.max(1, Math.round(info.height * info.ratio));
  canvas.style.left = info.x + 'px';
  canvas.style.top = info.y + 'px';
  canvas.style.width = info.width + 'px';
  canvas.style.height = info.height + 'px';
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    state.pending.delete(pageEl);
    return;
  }
  const pixelsPerCss = page.width_at(dpi) / Math.max(1, viewport.width);
  const textLayerEl = document.createElement('div');
  textLayerEl.className = TEXT_LAYER_CLASS;
  const lightCanvas = document.createElement('canvas');
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = 0;
  darkCanvas.height = 0;
  const entry: RenderedEntry = {
    canvas,
    light: lightCanvas,
    dark: darkCanvas,
    base: () => sideCanvas(entry),
    textLayer: textLayerEl,
    info,
    paint: state.paintKey,
  };

  try {
    drawRaster(page, canvas, info, viewport, dpi);
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
    lightCanvas.getContext('2d', { willReadFrequently: true })?.drawImage(canvas, 0, 0);
    if (state.readerTheme === 'dark') {
      recolorCanvas(canvas, 'dark', state.pageColors);
    }

    const zones = page.text_zones_json(dpi);
    if (zones) {
      const built = buildTextLayer(zones, pixelsPerCss, viewport);
      textLayerEl.append(...Array.from(built.childNodes));
    }
    if (token !== state.renderToken) {
      textLayerEl.remove();
      return;
    }
    for (const stale of Array.from(pageEl.querySelectorAll(`.${TEXT_LAYER_CLASS}`))) {
      stale.remove();
    }
    for (const stale of Array.from(pageEl.querySelectorAll('canvas'))) {
      stale.remove();
    }
    pageEl.insertBefore(canvas, overlay);
    pageEl.insertBefore(textLayerEl, overlay);
    state.rendered.set(pageEl, entry);
    pageEl.dataset.rendered = '1';
    drawNotes(pageEl, state.notes);
    markPage(pageEl);
    setTimeout(() => finalizeTextLayer(pageEl, textLayerEl, canvas, token), 0);
  } catch (error) {
    if (state.rendered.get(pageEl) === entry) {
      state.rendered.delete(pageEl);
      delete pageEl.dataset.rendered;
    }
    textLayerEl.remove();
  } finally {
    state.pending.delete(pageEl);
  }
}

function drawRaster(
  page: DjVuPage,
  canvas: HTMLCanvasElement,
  info: CanvasInfo,
  viewport: { width: number; height: number },
  dpi: number,
): void {
  if (!state.module) {
    return;
  }
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return;
  }
  const pixelsPerCss = page.width_at(dpi) / Math.max(1, viewport.width);
  const request = renderRequest(state.module as DjVuModule, dpi);
  const whole =
    Math.abs(info.x) < 0.5 &&
    Math.abs(info.y) < 0.5 &&
    Math.abs(info.width * pixelsPerCss - page.width_at(dpi)) <= 1 &&
    Math.abs(info.height * pixelsPerCss - page.height_at(dpi)) <= 1;
  if (!whole) {
    const pageWidth = page.width_at(dpi);
    const pageHeight = page.height_at(dpi);
    const x = Math.min(Math.max(0, Math.round(info.x * pixelsPerCss)), pageWidth - 1);
    const y = Math.min(Math.max(0, Math.round(info.y * pixelsPerCss)), pageHeight - 1);
    const width = Math.min(
      Math.max(1, Math.round(info.width * pixelsPerCss)),
      pageWidth - x,
    );
    const height = Math.min(
      Math.max(1, Math.round(info.height * pixelsPerCss)),
      pageHeight - y,
    );
    request.set_region(x, y, width, height);
  }
  const pixmap = newPixmap(state.module as DjVuModule);
  page.render_request(request, pixmap);
  const pixels = new Uint8ClampedArray(pixmap.view());
  const source = new ImageData(pixels, pixmap.width(), pixmap.height());
  if (pixmap.width() === canvas.width && pixmap.height() === canvas.height) {
    context.putImageData(source, 0, 0);
    return;
  }
  const stage = document.createElement('canvas');
  let width = pixmap.width();
  let height = pixmap.height();
  stage.width = width;
  stage.height = height;
  stage.getContext('2d')?.putImageData(source, 0, 0);
  while (width > canvas.width * 2 && height > canvas.height * 2) {
    const next = document.createElement('canvas');
    width = Math.max(canvas.width, Math.round(width / 2));
    height = Math.max(canvas.height, Math.round(height / 2));
    next.width = width;
    next.height = height;
    const step = next.getContext('2d');
    if (!step) {
      break;
    }
    step.imageSmoothingEnabled = true;
    step.imageSmoothingQuality = 'high';
    step.drawImage(stage, 0, 0, width, height);
    stage.width = width;
    stage.height = height;
    stage.getContext('2d')?.drawImage(next, 0, 0);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(stage, 0, 0, canvas.width, canvas.height);
}

function finalizeTextLayer(
  pageEl: HTMLElement,
  textLayerEl: HTMLElement,
  canvas: HTMLCanvasElement,
  token: number,
): void {
  if (token !== state.renderToken || !pageEl.isConnected) {
    return;
  }
  fitTextLayer(textLayerEl);
  alignTextLayerToRaster(textLayerEl, canvas, state.readerTheme === 'dark');
  renderSelection();
}

interface QueueItem {
  pageEl: HTMLElement;
  preserve: RenderedEntry | null;
}

let renderQueue: QueueItem[] = [];
let fullQueue: FullJob[] = [];
let fullTimer: ReturnType<typeof setTimeout> | null = null;
let renderTimer: ReturnType<typeof setTimeout> | null = null;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let warmTimer: ReturnType<typeof setTimeout> | null = null;

function enqueue(pageEl: HTMLElement, preserve: RenderedEntry | null = null): void {
  if (!renderQueue.some((item) => item.pageEl === pageEl)) {
    renderQueue.push({ pageEl, preserve });
  }
}

function runRenderQueue(): void {
  renderTimer = null;
  const token = state.renderToken;
  while (renderQueue.length > 0) {
    if (token !== state.renderToken) {
      renderQueue = [];
      return;
    }
    const item = renderQueue.shift() as QueueItem;
    if (
      !item.pageEl.isConnected ||
      state.rendered.has(item.pageEl) ||
      state.pending.has(item.pageEl)
    ) {
      continue;
    }
    renderPage(item.pageEl, item.preserve, token);
    break;
  }
  if (renderQueue.length > 0) {
    renderTimer = setTimeout(runRenderQueue, 16);
  }
}

function scheduleFullQueue(): void {
  if (fullTimer !== null || fullQueue.length === 0) {
    return;
  }
  fullTimer = setTimeout(runFullQueue, renderQueue.length > 0 ? 32 : 0);
}

function runFullQueue(): void {
  fullTimer = null;
  if (renderQueue.length > 0) {
    scheduleFullQueue();
    return;
  }
  const token = state.renderToken;
  while (fullQueue.length > 0) {
    if (token !== state.renderToken) {
      fullQueue = [];
      return;
    }
    const job = fullQueue.shift() as FullJob;
    if (!job.pageEl.isConnected || job.token !== token) {
      continue;
    }
    if (state.pages.get(pageNumber(job.pageEl)) !== job.pageEl) {
      continue;
    }
    renderFullPage(job.pageEl, job.page, job.info, job.viewport, job.dpi, token);
    break;
  }
  if (fullQueue.length > 0) {
    fullTimer = setTimeout(runFullQueue, 16);
  }
}

function scheduleRenderQueue(): void {
  if (renderTimer !== null || renderQueue.length === 0) {
    return;
  }
  renderTimer = setTimeout(runRenderQueue, 0);
}

function renderWindow(): void {
  const viewerRect = viewer.getBoundingClientRect();
  const visible: HTMLElement[] = [];
  const rerender: Array<[HTMLElement, RenderedEntry | null]> = [];
  for (let page = state.windowStart; page <= state.windowEnd; page += 1) {
    const pageEl = state.pages.get(page);
    if (!pageEl) {
      continue;
    }
    const rect = pageEl.getBoundingClientRect();
    const onScreen = rect.bottom > viewerRect.top && rect.top < viewerRect.bottom;
    if (!onScreen) {
      continue;
    }
    const entry = state.rendered.get(pageEl);
    if (!entry) {
      rerender.push([pageEl, detachForRerender(pageEl)]);
      continue;
    }
    if (entry.paint !== state.paintKey) {
      paintEntry(pageEl, entry);
    }
    if (!coversVisible(rect, viewerRect, entry)) {
      rerender.push([pageEl, detachForRerender(pageEl)]);
      continue;
    }
    visible.push(pageEl);
  }
  renderQueue = [];
  for (const [pageEl, preserve] of rerender) {
    enqueue(pageEl, preserve);
  }
  for (const pageEl of visible) {
    if (!state.rendered.has(pageEl)) {
      enqueue(pageEl);
    }
  }
  scheduleRenderQueue();
}

const COVER_TOLERANCE = 1.5;

function coversVisible(
  rect: DOMRect,
  viewerRect: DOMRect,
  entry: RenderedEntry,
): boolean {
  const info = entry.info;
  const top = Math.max(rect.top, viewerRect.top) - rect.top;
  const bottom = Math.min(rect.bottom, viewerRect.bottom) - rect.top;
  const left = Math.max(rect.left, viewerRect.left) - rect.left;
  const right = Math.min(rect.right, viewerRect.right) - rect.left;
  return (
    top >= info.y - COVER_TOLERANCE &&
    bottom <= info.y + info.height + COVER_TOLERANCE &&
    left >= info.x - COVER_TOLERANCE &&
    right <= info.x + info.width + COVER_TOLERANCE
  );
}

export function refreshWindows(): void {
  state.windowScheduled = false;
  if (!state.doc) {
    return;
  }
  realizeWindow();
  renderWindow();
}

export function scheduleWindowRefresh(): void {
  if (state.windowScheduled || state.resizePending) {
    return;
  }
  state.windowScheduled = true;
  requestAnimationFrame(refreshWindows);
}

export function warmWindowPages(): void {
  if (!state.doc) {
    return;
  }
  warmNearbyPreviews();
}

export function notifyScrolling(): void {
  const realized = realizeWindow();
  if (realized > 0) {
    drawVisiblePreviews();
  }
  warmNearbyPreviews();
  if (settleTimer !== null) {
    clearTimeout(settleTimer);
  }
  settleTimer = setTimeout(() => {
    settleTimer = null;
    refreshWindows();
  }, 90);
}

function warmNearbyPreviews(): void {
  if (warmTimer !== null || state.doc === null) {
    return;
  }
  warmTimer = setTimeout(() => {
    warmTimer = null;
    if (!state.doc) {
      return;
    }
    const viewerRect = viewer.getBoundingClientRect();
    for (let page = state.windowStart; page <= state.windowEnd; page += 1) {
      const pageEl = state.pages.get(page);
      if (!pageEl || state.pending.has(pageEl) || state.rendered.has(pageEl)) {
        continue;
      }
      const rect = pageEl.getBoundingClientRect();
      if (rect.bottom > viewerRect.top && rect.top < viewerRect.bottom) {
        continue;
      }
      enqueue(pageEl);
    }
    scheduleRenderQueue();
  }, 120);
}

function drawVisiblePreviews(): void {
  const doc = state.doc;
  if (!doc) {
    return;
  }
  const viewerRect = viewer.getBoundingClientRect();
  for (let page = state.windowStart; page <= state.windowEnd; page += 1) {
    const pageEl = state.pages.get(page);
    if (!pageEl || state.pending.has(pageEl) || state.rendered.has(pageEl)) {
      continue;
    }
    if (pageEl.querySelector('canvas')) {
      continue;
    }
    const rect = pageEl.getBoundingClientRect();
    if (!(rect.bottom > viewerRect.top && rect.top < viewerRect.bottom)) {
      continue;
    }
    drawPreviewFor(pageEl, page);
  }
}

function drawPreviewFor(pageEl: HTMLElement, page: number): void {
  const doc = state.doc;
  if (!doc) {
    return;
  }
  let pageView: DjVuPage;
  try {
    pageView = doc.page(page - 1);
  } catch {
    return;
  }
  const viewport = pageSize(page - 1);
  pageEl.style.width = viewport.width + 'px';
  pageEl.style.height = viewport.height + 'px';
  const setup = setupCanvas(pageEl, viewport, nativePixelsPerCss(pageView, viewport));
  const preview = document.createElement('canvas');
  const previewSide = Math.max(64, Math.round(setup.info.width * PREVIEW_SCALE));
  preview.width = Math.max(1, previewSide);
  preview.height = Math.max(
    1,
    Math.round((previewSide * setup.info.height) / Math.max(1, setup.info.width)),
  );
  preview.style.left = setup.info.x + 'px';
  preview.style.top = setup.info.y + 'px';
  preview.style.width = setup.info.width + 'px';
  preview.style.height = setup.info.height + 'px';
  try {
    const dpi = rasterDpi(pageView, setup.canvas);
    drawRaster(pageView, preview, setup.info, viewport, Math.max(1, Math.round(dpi * PREVIEW_SCALE)));
    recolorCanvas(preview, state.readerTheme, state.pageColors);
  } catch {
    return;
  }
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    return;
  }
  for (const stale of Array.from(pageEl.querySelectorAll('canvas'))) {
    stale.remove();
  }
  pageEl.insertBefore(preview, overlay);
}

const SETTLE_DELAY = 140;

export function settleRender(): void {
  if (settleTimer !== null) {
    clearTimeout(settleTimer);
  }
  settleTimer = setTimeout(() => {
    settleTimer = null;
    refreshWindows();
  }, SETTLE_DELAY);
}

function sideCanvas(entry: RenderedEntry): HTMLCanvasElement {
  if (state.readerTheme !== 'dark') {
    return entry.light;
  }
  if (!entry.dark.width || entry.dark.height === 0) {
    entry.dark.width = entry.light.width;
    entry.dark.height = entry.light.height;
    const context = entry.dark.getContext('2d', { willReadFrequently: true });
    if (context) {
      context.drawImage(entry.light, 0, 0);
      recolorPixels(context, entry.dark.width, entry.dark.height, state.pageColors);
    }
  }
  return entry.dark;
}

export function repaintForTheme(): void {
  if (!state.doc) {
    return;
  }
  const viewerRect = viewer.getBoundingClientRect();
  if (viewerRect.width <= 0 || viewerRect.height <= 0) {
    return;
  }
  for (const pageEl of state.rendered.keys()) {
    const entry = state.rendered.get(pageEl);
    if (!entry) {
      continue;
    }
    const rect = pageEl.getBoundingClientRect();
    if (rect.bottom <= viewerRect.top || rect.top >= viewerRect.bottom) {
      continue;
    }
    const source = sideCanvas(entry);
    const context = entry.canvas.getContext('2d');
    if (!source.width || !source.height || !context) {
      entry.paint = '';
      continue;
    }
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    context.drawImage(source, 0, 0);
    entry.paint = state.paintKey;
  }
}

export function repaintDirtyPages(): void {
  if (!state.doc) {
    return;
  }
  repaintForTheme();
  scheduleWindowRefresh();
}

function paintEntry(pageEl: HTMLElement, entry: RenderedEntry): void {
  const source = sideCanvas(entry);
  const context = entry.canvas.getContext('2d');
  if (!source.width || !source.height || !context) {
    entry.paint = '';
    return;
  }
  context.globalCompositeOperation = 'source-over';
  context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
  context.drawImage(source, 0, 0);
  entry.paint = state.paintKey;
  drawNotes(pageEl, state.notes);
}

export function currentListHeight(): number {
  return listHeight();
}

export function offsetOfPage(page: number): number {
  return pageOffset(page);
}

export function wakeViewerScroll(): void {
  const overflow = viewer.style.overflow;
  viewer.style.overflow = 'hidden';
  void viewer.offsetHeight;
  viewer.style.overflow = overflow;
}
