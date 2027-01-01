
export const viewer = document.getElementById('viewer') as HTMLElement;
export const pagesEl = document.getElementById('pages') as HTMLElement;
export const status = document.getElementById('status') as HTMLElement;

export function scrollProgress(): number {
  const max = viewer.scrollHeight - viewer.clientHeight;
  return max > 0 ? Math.max(0, Math.min(100, (viewer.scrollTop / max) * 100)) : 0;
}

export const PAGE_CLASS = 'page';
export const OVERLAY_CLASS = 'overlay';
export const TEXT_LAYER_CLASS = 'textLayer';
export const SELECTION_LAYER_CLASS = 'context-selection-layer';
export const NOTE_CLASS = 'note';
export const NOTE_CARD_CLASS = 'note-card';
export const NOTE_SHAPE_CLASS = 'note-shape';
export const NOTE_HANDLE_CLASS = 'note-handle';
export const MOVE_GUIDE_CLASS = 'note-move-guide';
export const NOTE_PREVIEW_CLASS = 'note-preview';
export const SHAPE_FRAME_CLASS = 'note-shape-frame';
export const NOTE_RESIZE_DRAFT_CLASS = 'note-resize-draft';

export function overlayOf(pageEl: Element): Element | null {
  return pageEl.querySelector(`.${OVERLAY_CLASS}`);
}

export function pageOf(node: Node | null): HTMLElement | null {
  const element = elementOf(node);
  return element ? (element.closest(`.${PAGE_CLASS}`) as HTMLElement | null) : null;
}

export function elementOf(node: Node | null): Element | null {
  if (!node) {
    return null;
  }
  return node.nodeType === Node.ELEMENT_NODE
    ? (node as Element)
    : node.parentElement;
}

export function locateNote(noteId: string): {
  element: Element | null;
  pageEl: HTMLElement | null;
  overlay: Element | null;
} {
  const element = document.querySelector(`[data-note-id="${noteId}"]`);
  const pageEl = element ? (element.closest(`.${PAGE_CLASS}`) as HTMLElement | null) : null;
  const overlay = pageEl ? overlayOf(pageEl) : null;
  return { element, pageEl, overlay };
}
