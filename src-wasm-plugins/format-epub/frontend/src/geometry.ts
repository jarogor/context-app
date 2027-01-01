
import { CHAPTER_CLASS } from './document';

export interface DocRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function pointFraction(
  section: Element,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = section.getBoundingClientRect();
  const x = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
  const y = rect.height > 0 ? (clientY - rect.top) / rect.height : 0;
  return { x: clamp01(x), y: clamp01(y) };
}

export function chapterAt(doc: Document | null, clientX: number, clientY: number): Element | null {
  const element = doc?.elementFromPoint(clientX, clientY) as Element | null;
  return element?.closest?.(`.${CHAPTER_CLASS}`) ?? null;
}

export function charOffset(root: Node, node: Node, offset: number): number | null {
  const owner = root.ownerDocument;
  if (!owner || !root.contains(node)) {
    return null;
  }
  const range = owner.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function rangeHandleRect(
  section: Element,
  range: Range | null,
  edge: 'start' | 'end',
): DocRect | null {
  if (!range) {
    return null;
  }
  const rects = Array.from(range.getClientRects());
  const rect = edge === 'start' ? rects[0] : (rects[rects.length - 1] ?? rects[0]);
  const bounds = section.getBoundingClientRect();
  if (!rect) {
    return null;
  }
  return {
    x: rect.left - bounds.left,
    y: rect.top - bounds.top,
    width: rect.width,
    height: rect.height,
  };
}
