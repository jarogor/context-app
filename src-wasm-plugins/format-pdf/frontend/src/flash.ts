import {
  flashElements,
  isFlashHidden,
  isFlashing,
  isFraming,
  type FlashMarks,
} from '@context/flash';
import { NOTE_SHAPE_CLASS, pagesEl } from './dom';
import { repaintQuote } from './notes';
import { state } from './state';

const NOTE_SELECTOR = '.note, .note-card, .note-shape';

export { isFlashHidden, isFlashing, isFraming };

function needsRaster(noteId: string): boolean {
  const note = state.notes.find((item) => item.id === noteId);
  return !!note && (note.type || 'quote') === 'quote';
}

function redrawNote(noteId: string): void {
  const note = state.notes.find((item) => item.id === noteId);
  if (!note) {
    return;
  }
  const visible = !isFlashHidden(noteId);
  for (const pageEl of pagesEl.children) {
    if (pageEl.querySelector(`[data-note-id="${noteId}"]`)) {
      repaintQuote(pageEl as HTMLElement, note, visible);
      return;
    }
  }
}

function setShapeFrame(element: Element, active: boolean): void {
  if (!element.classList.contains(NOTE_SHAPE_CLASS)) {
    return;
  }
  const overlay = element.parentElement;
  const noteId = (element as HTMLElement).dataset.noteId ?? '';
  if (!overlay || !noteId) {
    return;
  }
  overlay.querySelector(`.note-shape-frame[data-note-id="${noteId}"]`)?.remove();
  if (!active) {
    return;
  }
  const graphic = element.querySelector('line, rect, ellipse');
  if (!graphic) {
    return;
  }
  const bounds = graphic.getBoundingClientRect();
  const page = element.closest('.page') as HTMLElement | null;
  if (!page) {
    return;
  }
  const pageRect = page.getBoundingClientRect();
  if (!pageRect.width || !pageRect.height) {
    return;
  }
  const frame = document.createElement('div');
  frame.className = 'note-shape-frame';
  frame.dataset.noteId = noteId;
  frame.style.left = ((bounds.left - pageRect.left) / pageRect.width) * 100 + '%';
  frame.style.top = ((bounds.top - pageRect.top) / pageRect.height) * 100 + '%';
  frame.style.width = (bounds.width / pageRect.width) * 100 + '%';
  frame.style.height = (bounds.height / pageRect.height) * 100 + '%';
  overlay.append(frame);
}

function noteElements(noteId: string): Element[] {
  return Array.from(document.querySelectorAll(`[data-note-id="${noteId}"]`));
}

export function flashNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  if (noteElements(noteId).length === 0) {
    if (attempt < 40) {
      setTimeout(() => flashNote(noteId, attempt + 1), 50);
    }
    return;
  }
  const marks: FlashMarks = {
    on: (element) => delete (element as HTMLElement).dataset.flashHidden,
    off: (element) => ((element as HTMLElement).dataset.flashHidden = 'true'),
    frame: (element) => setShapeFrame(element, true),
    unframe: (element) => setShapeFrame(element, false),
    redraw: () => {
      if (needsRaster(noteId)) {
        redrawNote(noteId);
      }
    },
  };
  flashElements(
    noteId,
    () => noteElements(noteId).filter((element) => element.matches(NOTE_SELECTOR)),
    (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    marks,
  );
}
