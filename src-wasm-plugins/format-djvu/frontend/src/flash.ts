/** Вспышка заметки при переходе из списка.
 *
 * Механика вспышки — общая для всех форматов (`@context/flash`): здесь только
 * поиск элементов заметки и оформление, которым вспышка показывается.
 */
import { flashElements, isFlashing, isFraming, type FlashMarks } from '@context/flash';
import { NOTE_SHAPE_CLASS } from './dom';

/** Селектор элементов заметки: подсветка цитаты, карточка и фигура. */
const NOTE_SELECTOR = '.note, .note-card, .note-shape';

/** Мигает ли заметка сейчас: по этому признаку вспышка ставится на элемент,
 * созданный заново после перерисовки наложений. */
export { isFlashing, isFraming };

/** Элементы заметки на странице. */
function noteElements(noteId: string): Element[] {
  return Array.from(document.querySelectorAll(`[data-note-id="${noteId}"]`));
}

/** Вспышка заметки: два импульса, фигурам — ещё и рамка области. */
export function flashNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  if (noteElements(noteId).length === 0) {
    // Заметка может быть ещё не нарисована: страница при переходе рендерится
    // заново. Тогда вспышка повторяется, пока её элемент не появится.
    if (attempt < 40) {
      setTimeout(() => flashNote(noteId, attempt + 1), 50);
    }
    return;
  }
  const marks: FlashMarks = {
    on: (element) => ((element as HTMLElement).dataset.flash = 'true'),
    off: (element) => delete (element as HTMLElement).dataset.flash,
    frame: (element) => ((element as HTMLElement).dataset.flashFrame = 'true'),
    unframe: (element) => delete (element as HTMLElement).dataset.flashFrame,
  };
  // Элементы ищутся заново перед каждым импульсом: наложения перерисовываются,
  // и вспышка в отсоединённом узле была бы невидимой.
  flashElements(
    noteId,
    () => noteElements(noteId).filter((element) => element.matches(NOTE_SELECTOR)),
    (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    marks,
  );
}
