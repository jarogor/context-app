import { TEXT_LAYER_CLASS, elementOf } from './dom';
import type { Caret, NoteAnchor, Rect } from './types';

export function edgeRects(
  rects: Rect[] | null | undefined,
): { first: Rect; last: Rect } | null {
  const sorted = (rects || []).slice().sort((a, b) => a.y - b.y || a.x - b.x);
  if (sorted.length === 0) {
    return null;
  }
  return { first: sorted[0], last: sorted[sorted.length - 1] };
}

interface TextSpan {
  span: Element;
  text: Text;
  bounds: DOMRect;
}

interface TextLine {
  spans: TextSpan[];
  bounds: { top: number; bottom: number; left: number; right: number };
}

function textLines(layer: Element): TextLine[] {
  const spans: TextSpan[] = Array.from(layer.querySelectorAll('span'))
    .filter((span) => span.firstChild && span.firstChild.nodeType === Node.TEXT_NODE)
    .map((span) => ({
      span,
      text: span.firstChild as Text,
      bounds: span.getBoundingClientRect(),
    }))
    .filter((span) => span.bounds.width > 0 && span.bounds.height > 0)
    .sort((a, b) => a.bounds.top - b.bounds.top || a.bounds.left - b.bounds.left);
  const lines: TextLine[] = [];
  for (const span of spans) {
    const line = lines[lines.length - 1];
    const height = line ? Math.min(line.bounds.bottom - line.bounds.top, span.bounds.height) : 0;
    const overlap = line
      ? Math.min(line.bounds.bottom, span.bounds.bottom) -
        Math.max(line.bounds.top, span.bounds.top)
      : 0;
    if (line && height > 0 && overlap > height * 0.5) {
      line.spans.push(span);
      line.bounds.top = Math.min(line.bounds.top, span.bounds.top);
      line.bounds.bottom = Math.max(line.bounds.bottom, span.bounds.bottom);
      line.bounds.left = Math.min(line.bounds.left, span.bounds.left);
      line.bounds.right = Math.max(line.bounds.right, span.bounds.right);
      continue;
    }
    lines.push({
      spans: [span],
      bounds: {
        top: span.bounds.top,
        bottom: span.bounds.bottom,
        left: span.bounds.left,
        right: span.bounds.right,
      },
    });
  }
  for (const line of lines) {
    line.spans.sort((a, b) => a.bounds.left - b.bounds.left);
  }
  return lines;
}

function lineAt(lines: TextLine[], clientY: number, forward?: boolean): TextLine | null {
  let best: TextLine | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    const distance =
      clientY < line.bounds.top
        ? line.bounds.top - clientY
        : clientY > line.bounds.bottom
          ? clientY - line.bounds.bottom
          : 0;
    if (distance < bestDistance) {
      best = line;
      bestDistance = distance;
      continue;
    }
    if (distance === bestDistance && forward !== undefined && best) {
      const earlier = line.bounds.top < best.bounds.top;
      if (forward !== earlier) {
        best = line;
      }
    }
  }
  return best;
}

export function lineEdgeCaretAtPoint(
  layer: Element,
  clientY: number,
): { node: Text; offset: number } | null {
  const lines = textLines(layer);
  if (lines.length === 0) {
    return null;
  }
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const line of lines) {
    top = Math.min(top, line.bounds.top);
    bottom = Math.max(bottom, line.bounds.bottom);
  }
  if (clientY >= top && clientY <= bottom) {
    return null;
  }
  const above = clientY < top;
  let edge = lines[0];
  for (const line of lines) {
    if (above ? line.bounds.top < edge.bounds.top : line.bounds.bottom > edge.bounds.bottom) {
      edge = line;
    }
  }
  const span = above ? edge.spans[0] : edge.spans[edge.spans.length - 1];
  if (!span) {
    return null;
  }
  return { node: span.text, offset: above ? 0 : span.text.data.length };
}

function positionInLine(
  line: TextLine,
  clientX: number,
): { node: Text; offset: number } | null {
  const first = line.spans[0];
  const last = line.spans[line.spans.length - 1];
  if (!first || !last) {
    return null;
  }
  if (clientX <= first.bounds.left) {
    return { node: first.text, offset: 0 };
  }
  if (clientX >= last.bounds.right) {
    return { node: last.text, offset: last.text.data.length };
  }
  let best = first;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const span of line.spans) {
    const distance =
      clientX < span.bounds.left
        ? span.bounds.left - clientX
        : clientX > span.bounds.right
          ? clientX - span.bounds.right
          : 0;
    if (distance < bestDistance) {
      best = span;
      bestDistance = distance;
    }
    if (distance === 0) {
      break;
    }
  }
  const ratio = best.bounds.width > 0 ? (clientX - best.bounds.left) / best.bounds.width : 0;
  const offset = Math.max(
    0,
    Math.min(best.text.data.length, Math.round(ratio * best.text.data.length)),
  );
  return { node: best.text, offset };
}

function caretRangeAtPoint(clientX: number, clientY: number): Range | null {
  if (typeof document.caretRangeFromPoint === 'function') {
    return document.caretRangeFromPoint(clientX, clientY);
  }
  if (typeof document.caretPositionFromPoint === 'function') {
    const position = document.caretPositionFromPoint(clientX, clientY);
    if (!position) {
      return null;
    }
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    range.setEnd(position.offsetNode, position.offset);
    return range;
  }
  return null;
}

function engineCaretInLayer(
  layer: Element,
  clientX: number,
  clientY: number,
): { node: Text; offset: number } | null {
  const range = caretRangeAtPoint(clientX, clientY);
  const node = range?.startContainer;
  if (!range || !node || node.nodeType !== Node.TEXT_NODE || !layer.contains(node)) {
    return null;
  }
  return { node: node as Text, offset: range.startOffset };
}

export function layerCaretAtPoint(
  layer: Element,
  clientX: number,
  clientY: number,
  forward = true,
): { node: Text; offset: number; inside: boolean } | null {
  const lines = textLines(layer);
  if (lines.length === 0) {
    const engine = engineCaretInLayer(layer, clientX, clientY);
    return engine ? { ...engine, inside: true } : null;
  }
  const line = lineAt(lines, clientY, forward);
  if (!line) {
    return null;
  }
  const inside = clientY >= line.bounds.top && clientY <= line.bounds.bottom;
  const position = positionInLine(line, clientX);
  if (!position) {
    return null;
  }
  return { ...position, inside };
}

export function lineRangeAtPoint(
  layer: Element,
  clientY: number,
  forward = true,
): Range | null {
  const lines = textLines(layer);
  if (lines.length === 0) {
    return null;
  }
  const line = lineAt(lines, clientY, forward);
  if (!line) {
    return null;
  }
  const first = line.spans[0];
  const last = line.spans[line.spans.length - 1];
  if (!first || !last) {
    return null;
  }
  const range = document.createRange();
  try {
    range.setStart(first.text, 0);
    range.setEnd(last.text, last.text.data.length);
  } catch (error) {
    return null;
  }
  return range.toString().length > 0 ? range : null;
}

function caretFromEngine(
  pageEl: HTMLElement,
  clientX: number,
  clientY: number,
): Caret | null {
  const bounds = pageEl.getBoundingClientRect();
  const pointX = Math.max(bounds.left + 1, Math.min(bounds.right - 1, clientX));
  const pointY = Math.max(bounds.top + 1, Math.min(bounds.bottom - 1, clientY));
  const range = caretRangeAtPoint(pointX, pointY);
  const node = range?.startContainer;
  if (!range || !node || node.nodeType !== Node.TEXT_NODE) {
    return null;
  }
  const layer = elementOf(node)?.closest(`.${TEXT_LAYER_CLASS}`);
  if (!layer || !pageEl.contains(layer)) {
    return null;
  }
  return { node, offset: range.startOffset, layer };
}

export function caretAtPoint(
  pageEl: HTMLElement,
  clientX: number,
  clientY: number,
): Caret | null {
  const layer = pageEl.querySelector(`.${TEXT_LAYER_CLASS}`);
  if (!layer) {
    return null;
  }
  const lines = textLines(layer);
  if (lines.length === 0) {
    return null;
  }
  const line = lineAt(lines, clientY);
  if (!line) {
    return null;
  }
  const exact = caretFromEngine(pageEl, clientX, clientY);
  if (exact && line.spans.some((span) => span.span.contains(exact.node))) {
    return exact;
  }
  const position = positionInLine(line, clientX);
  if (!position) {
    return null;
  }
  return { node: position.node, offset: position.offset, layer };
}

export function rangeBetweenCarets(startCaret: Caret, endCaret: Caret): Range | null {
  const build = (from: Caret, to: Caret): Range | null => {
    if (from.node.nodeType !== Node.TEXT_NODE || to.node.nodeType !== Node.TEXT_NODE) {
      return null;
    }
    const range = document.createRange();
    try {
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
    } catch (error) {
      return null;
    }
    return range.toString().length > 0 ? range : null;
  };
  return build(startCaret, endCaret) || build(endCaret, startCaret);
}

export function resolveResizeCarets(
  anchor: NoteAnchor,
  pageEl: HTMLElement,
): { start: Caret; end: Caret } | null {
  const edges = edgeRects(anchor.rects);
  if (!edges) {
    return null;
  }
  const bounds = pageEl.getBoundingClientRect();
  const start = caretAtPoint(
    pageEl,
    bounds.left + edges.first.x * bounds.width + 1,
    bounds.top + (edges.first.y + edges.first.height / 2) * bounds.height,
  );
  const end = caretAtPoint(
    pageEl,
    bounds.left + (edges.last.x + edges.last.width) * bounds.width - 1,
    bounds.top + (edges.last.y + edges.last.height / 2) * bounds.height,
  );
  return start && end ? { start, end } : null;
}
