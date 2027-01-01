import { flashElements, type FlashMarks } from '@context/flash';
import { FLASH_CLASS, SHAPE_FRAME_CLASS } from './document';
import { NOTE_OVERLAY_CLASS, NOTE_SHAPE_CLASS } from './overlay';

type DocumentGetter = () => Document;

export function flashNote(doc: DocumentGetter, noteId: string): void {
  const shapes = (): Element[] =>
    Array.from(doc().querySelectorAll(`.${NOTE_OVERLAY_CLASS}[data-note-id="${noteId}"]`)).filter(
      (element) => element.classList.contains(NOTE_SHAPE_CLASS),
    );
  const others = (): Element[] =>
    Array.from(doc().querySelectorAll(`[data-note-id="${noteId}"]`)).filter(
      (element) => !element.classList.contains(NOTE_SHAPE_CLASS),
    );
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
