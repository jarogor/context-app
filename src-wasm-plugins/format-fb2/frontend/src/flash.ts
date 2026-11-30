/** Вспышка заметки при переходе из списка.
 *
 * Механика вспышки — общая для всех форматов (`@context/flash`): здесь только
 * поиск элементов заметки в документе книги и оформление вспышки.
 */
import { flashElements, type FlashMarks } from '@context/flash';
import { FLASH_CLASS, SHAPE_FRAME_CLASS } from './document';
import { NOTE_OVERLAY_CLASS, NOTE_SHAPE_CLASS } from './overlay';

/** Документ книги внутри песочницы. */
type DocumentGetter = () => Document;

/**
 * Мигание заметки: два гашения.
 *
 * Фигуры получают ещё и рамку области: жёлтая линия на белой бумаге видна плохо,
 * и мигание её не спасает — нужен контрастный контур области.
 *
 * @param doc Документ книги.
 * @param noteId Идентификатор заметки.
 */
export function flashNote(doc: DocumentGetter, noteId: string): void {
  const shapes = (): Element[] =>
    Array.from(doc().querySelectorAll(`.${NOTE_OVERLAY_CLASS}[data-note-id="${noteId}"]`)).filter(
      (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    );
  const others = (): Element[] =>
    Array.from(doc().querySelectorAll(`[data-note-id="${noteId}"]`)).filter(
      (element) => !element.classList.contains(NOTE_SHAPE_CLASS),
    );
  // «Показать» — снять гашение, «скрыть» — надеть его. Класс гашения только
  // снимает заливку подсветки: цвет заметки остаётся прежним.
  const marks: FlashMarks = {
    on: (element) => element.classList.remove(FLASH_CLASS),
    off: (element) => element.classList.add(FLASH_CLASS),
    frame: (element) => element.classList.add(SHAPE_FRAME_CLASS),
    unframe: (element) => element.classList.remove(SHAPE_FRAME_CLASS),
  };
  flashElements(
    noteId,
    () => [...others(), ...shapes()],
    (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    marks,
  );
}
