import type { PdfDocument, PdfPage, PdfViewport } from './engine';
import { gotoPage } from './navigation';
import { post } from './protocol';

export const LINK_LAYER_CLASS = 'link-layer';
export const LINK_CLASS = 'page-link';

const ANNOTATION_LINK = 2;

interface LinkAnnotation {
  subtype?: string;
  annotationType?: number;
  rect?: number[];
  dest?: unknown;
  url?: string;
  unsafeUrl?: string;
  title?: string;
}

interface LinkBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

function isLinkAnnotation(annotation: LinkAnnotation): boolean {
  return annotation.subtype === 'Link' || annotation.annotationType === ANNOTATION_LINK;
}

async function resolveDestinationPage(
  doc: PdfDocument,
  dest: unknown,
): Promise<number | null> {
  let value = dest;
  if (typeof value === 'string') {
    try {
      value = await doc.getDestination(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const ref = value[0];
  let index: number | null = null;
  if (typeof ref === 'number') {
    index = ref;
  } else if (ref && typeof ref === 'object') {
    try {
      index = await doc.getPageIndex(ref as never);
    } catch {
      return null;
    }
  }
  if (index === null || !Number.isFinite(index)) {
    return null;
  }
  return index + 1;
}

function linkBox(annotation: LinkAnnotation, viewport: PdfViewport): LinkBox | null {
  const rect = annotation.rect;
  if (!Array.isArray(rect) || rect.length < 4) {
    return null;
  }
  const [x1, y1, x2, y2] = rect.map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) {
    return null;
  }
  const first = viewport.convertToViewportPoint(Math.min(x1, x2), Math.min(y1, y2));
  const second = viewport.convertToViewportPoint(Math.max(x1, x2), Math.max(y1, y2));
  const corners = [first[0], first[1], second[0], second[1]];
  const left = Math.min(corners[0], corners[2]);
  const top = Math.min(corners[1], corners[3]);
  const width = Math.abs(corners[2] - corners[0]);
  const height = Math.abs(corners[3] - corners[1]);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { left, top, width, height };
}

export function linkLayerOf(pageEl: Element): HTMLElement | null {
  return pageEl.querySelector(`.${LINK_LAYER_CLASS}`);
}

export function clearLinkLayer(pageEl: Element): void {
  linkLayerOf(pageEl)?.remove();
}

function activateLink(
  event: MouseEvent,
  doc: PdfDocument,
  url: string,
  dest: unknown,
): void {
  event.preventDefault();
  event.stopPropagation();
  if (url) {
    post({ type: 'open-link', value: { href: url } });
    return;
  }
  if (dest === undefined) {
    return;
  }
  void resolveDestinationPage(doc, dest).then((page) => {
    if (page !== null) {
      gotoPage(page);
    }
  });
}

export async function renderLinks(
  doc: PdfDocument,
  page: PdfPage,
  pageEl: HTMLElement,
  viewport: PdfViewport,
): Promise<void> {
  let annotations: LinkAnnotation[];
  try {
    annotations = (await page.getAnnotations({ intent: 'display' })) as LinkAnnotation[];
  } catch {
    return;
  }
  const links = annotations.filter(isLinkAnnotation);
  if (links.length === 0) {
    clearLinkLayer(pageEl);
    return;
  }
  const layer = document.createElement('div');
  layer.className = LINK_LAYER_CLASS;
  for (const annotation of links) {
    const box = linkBox(annotation, viewport);
    if (!box) {
      continue;
    }
    const url = annotation.url ?? annotation.unsafeUrl ?? '';
    const dest = annotation.dest;
    if (!url && dest === undefined) {
      continue;
    }
    const anchor = document.createElement('a');
    anchor.className = LINK_CLASS;
    anchor.href = '#';
    anchor.style.left = `${box.left}px`;
    anchor.style.top = `${box.top}px`;
    anchor.style.width = `${box.width}px`;
    anchor.style.height = `${box.height}px`;
    if (annotation.title) {
      anchor.title = annotation.title;
    }
    anchor.addEventListener('click', (event) => activateLink(event, doc, url, dest));
    layer.append(anchor);
  }
  clearLinkLayer(pageEl);
  if (!layer.children.length) {
    return;
  }
  const overlay = pageEl.querySelector('.overlay');
  pageEl.insertBefore(layer, overlay);
}
