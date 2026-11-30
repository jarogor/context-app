/** Двойная вспышка заметки при переходе к ней — общая для всех форматов.
 *
 * Заметка должна привлечь внимание, но не отвлечь от чтения: вспышка двойная —
 * два импульса с короткой паузой. Одиночное приглушение на пёстрой странице
 * почти незаметно, поэтому мигание одинаково устроено во всех модулях рисования:
 * текстовые форматы гасят подсветку, страничные — наложение, фигуры получают
 * ещё и рамку области.
 *
 * Вспышка держится **состоянием**, а не только атрибутом узла: страничные
 * форматы перерисовывают наложения (при прокрутке, смене темы, выделении), и
 * атрибут на прежнем узле пропадал бы вместе с ним. Модуль рисования спрашивает
 * `isFlashing` и `isFraming`, когда создаёт элемент, и восстанавливает на новом
 * узле то, что должно гореть.
 */

/** Длительность одного импульса в миллисекундах. */
export const PULSE_MS = 280;
/** Пауза между импульсами. */
export const PULSE_GAP_MS = 60;
/** Полная длительность вспышки: оба импульса и пауза между ними. */
export const FLASH_MS = PULSE_MS * 2 + PULSE_GAP_MS;

/** Оформление вспышки: как включить и снять её у элемента. */
export interface FlashMarks {
  /** Включение вспышки элемента. */
  on: (element: Element) => void;
  /** Снятие вспышки элемента. */
  off: (element: Element) => void;
  /** Включение рамки области фигуры. */
  frame: (element: Element) => void;
  /** Снятие рамки области фигуры. */
  unframe: (element: Element) => void;
}

/** Состояние вспышки заметки: горит ли импульс и стоит ли рамка фигуры. */
interface FlashState {
  /** Горит ли импульс сейчас. */
  pulse: boolean;
  /** Стоит ли рамка области фигуры. */
  frame: boolean;
  /** Номер запуска: таймеры прежнего запуска не трогают новый. */
  run: number;
}

/** Заметки, которые мигают прямо сейчас. */
const flashing = new Map<string, FlashState>();

/** Номер последнего запуска вспышки: устаревшие таймеры свою работу не делают. */
const nextRun = { value: 0 };

/** Горит ли вспышка заметки сейчас.
 *
 * По этому признаку вспышка восстанавливается на элементе, созданном заново
 * после перерисовки наложений. В паузе между импульсами признак ложный: иначе
 * восстановленная вспышка не давала бы заметке погаснуть.
 */
export function isFlashing(noteId: string): boolean {
  return flashing.get(noteId)?.pulse === true;
}

/** Стоит ли у заметки рамка области фигуры. */
export function isFraming(noteId: string): boolean {
  return flashing.get(noteId)?.frame === true;
}

/** Двойная вспышка одного элемента. */
export function flashTwice(on: () => void, off: () => void): void {
  on();
  setTimeout(() => {
    off();
    setTimeout(() => {
      on();
      setTimeout(off, PULSE_MS);
    }, PULSE_GAP_MS);
  }, PULSE_MS);
}

/**
 * Двойная вспышка элементов заметки.
 *
 * @param noteId Идентификатор заметки: по нему вспышка восстанавливается на
 * элементах, созданных заново.
 * @param find Поиск элементов заметки: вызывается перед каждым импульсом.
 * @param isShape Является ли элемент фигурой (ей нужна рамка области).
 * @param marks Как включать и снимать вспышку и рамку.
 */
export function flashElements(
  noteId: string,
  find: () => Element[],
  isShape: (element: Element) => boolean,
  marks: FlashMarks,
): void {
  // Новый запуск отменяет прежний: его таймеры увидят чужой номер и ничего не
  // сделают. Иначе поздний таймер прежней вспышки гасил бы новую.
  const run = ++nextRun.value;
  const current = (): boolean => flashing.get(noteId)?.run === run;
  /** Включение или снятие вспышки у всех найденных элементов. */
  const paint = (on: boolean): void => {
    const state = flashing.get(noteId);
    if (state) {
      state.pulse = on;
    }
    for (const element of find()) {
      if (on) {
        marks.on(element);
      } else {
        marks.off(element);
      }
    }
  };
  /** Включение или снятие рамки области у найденных фигур. */
  const frame = (active: boolean): void => {
    const state = flashing.get(noteId);
    if (state) {
      state.frame = active;
    }
    for (const element of find()) {
      if (!isShape(element)) {
        continue;
      }
      if (active) {
        marks.frame(element);
      } else {
        marks.unframe(element);
      }
    }
  };
  flashing.set(noteId, { pulse: false, frame: false, run });
  // Рамка стоит всё время вспышки, а не гаснет вместе с импульсом: она нужна
  // фигуре как постоянный контур области, пока пользователь ищет глазами.
  frame(true);
  paint(true);
  setTimeout(() => {
    if (!current()) {
      return;
    }
    paint(false);
    setTimeout(() => {
      if (!current()) {
        return;
      }
      paint(true);
      setTimeout(() => {
        if (!current()) {
          return;
        }
        paint(false);
        frame(false);
        flashing.delete(noteId);
      }, PULSE_MS);
    }, PULSE_GAP_MS);
  }, PULSE_MS);
}
