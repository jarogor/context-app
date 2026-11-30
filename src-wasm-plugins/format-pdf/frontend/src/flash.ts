/** Мигание заметки при переходе из списка.
 *
 * Механика мигания — общая для всех форматов (`@context/flash`): здесь только
 * поиск элементов, скрытие подсветки в растре и оформление.
 */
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

/** Селектор элементов заметки: подсветка цитаты, карточка и фигура. */
const NOTE_SELECTOR = '.note, .note-card, .note-shape';

/** Мигают ли элементы заметки сейчас: по этому признаку гашение
 * восстанавливается на узле, созданном заново после перерисовки наложений. */
export { isFlashHidden, isFlashing, isFraming };

/** Нужен ли растр для мигания: подсветка цитаты живёт в растре, а карточка и
 * фигура — в разметке. Перерисовка растра ради них только мигала бы страницей. */
function needsRaster(noteId: string): boolean {
  const note = state.notes.find((item) => item.id === noteId);
  return !!note && (note.type || 'quote') === 'quote';
}

/** Перерисовка растра мигающей цитаты: остальные заметки не трогаются.
 *
 * Полная перерисовка страницы снимала и создавала заново наложения ВСЕЙ
 * страницы, и на кадр соседние заметки пропадали — они «моргали» вместе с
 * мигающей. Здесь перерисовывается только её участок.
 */
function redrawNote(noteId: string): void {
  const note = state.notes.find((item) => item.id === noteId);
  if (!note) {
    return;
  }
  // Фаза берётся из общего состояния: при гашении заметка скрыта, и её
  // подсветка не рисуется.
  const visible = !isFlashHidden(noteId);
  for (const pageEl of pagesEl.children) {
    if (pageEl.querySelector(`[data-note-id="${noteId}"]`)) {
      repaintQuote(pageEl as HTMLElement, note, visible);
      return;
    }
  }
}

/** Рамка области фигуры: поставить или снять.
 *
 * Рамка — отдельный элемент по границам фигуры, а не часть растра и не
 * `outline` у SVG-слоя (слой занимает всю страницу). Ставится напрямую, потому
 * что перерисовка для фигуры не нужна: её наложение живёт в разметке.
 */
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
  // Границы берутся у самого графического элемента: слой занимает всю страницу,
  // и его рамка шла бы по её краю.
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

/** Элементы заметки на странице. */
function noteElements(noteId: string): Element[] {
  return Array.from(document.querySelectorAll(`[data-note-id="${noteId}"]`));
}

/** Мигание заметки: два гашения, фигурам — ещё и рамка области. */
export function flashNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  if (noteElements(noteId).length === 0) {
    // Заметка может быть ещё не нарисована: страница при переходе рендерится
    // заново. Тогда мигание повторяется, пока её элемент не появится.
    if (attempt < 40) {
      setTimeout(() => flashNote(noteId, attempt + 1), 50);
    }
    return;
  }
  // Цвет заметки не трогается: гашение — это снятие подсветки, а не смена
  // цвета. Подсветка цитаты живёт в растре страницы, поэтому страница
  // перерисовывается без неё; карточка и фигура скрываются в разметке.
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
  // Элементы ищутся заново перед каждым импульсом: наложения перерисовываются,
  // и признак на отсоединённом узле ничего бы не дал.
  flashElements(
    noteId,
    () => noteElements(noteId).filter((element) => element.matches(NOTE_SELECTOR)),
    (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    marks,
  );
}
