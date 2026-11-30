/** Двойное мигание заметки при переходе к ней — общее для всех форматов.
 *
 * Мигание, а не смена цвета: заметка гаснет и появляется снова, дважды. Цвет
 * заметки при этом не меняется — подсветка просто исчезает на миг, чтобы взгляд
 * нашёл нужное место. Плашка поверх заметки цветом не годится: пользователь
 * ищет свою заметку, а не чужой цвет.
 *
 * Одинаково устроено во всех модулях рисования: текстовые форматы снимают
 * заливку подсветки, страничные перерисовывают растр без неё, карточки и фигуры
 * скрываются. Фигуры ещё и получают рамку области на всё время мигания.
 *
 * Состояние хранится по идентификатору заметки, а не только на узле: страничные
 * форматы перерисовывают наложения, и признак на прежнем узле пропадал бы
 * вместе с ним. Модуль рисования спрашивает `isFlashHidden`, когда создаёт
 * элемент, и восстанавливает на новом узле то, что сейчас должно быть скрыто.
 */

/** Длительность одного гашения в миллисекундах. */
export const PULSE_MS = 170;
/** Пауза между гашениями: заметка видна. */
export const PULSE_GAP_MS = 45;
/** Полная длительность мигания: два гашения, паузы и возврат заметки. */
export const FLASH_MS = PULSE_MS * 3 + PULSE_GAP_MS * 2;

/** Оформление мигания: показать заметку и скрыть её. */
export interface FlashMarks {
  /** Показать заметку: подсветка на месте. */
  on: (element: Element) => void;
  /** Скрыть заметку: подсветка погасла. */
  off: (element: Element) => void;
  /** Включение рамки области фигуры. */
  frame: (element: Element) => void;
  /** Снятие рамки области фигуры. */
  unframe: (element: Element) => void;
  /** Перерисовать заметку после смены фазы (страничные форматы). */
  redraw?: () => void;
}

/** Состояние мигания заметки. */
interface FlashState {
  /** Скрыта ли заметка сейчас (идёт гашение). */
  hidden: boolean;
  /** Стоит ли рамка области фигуры. */
  frame: boolean;
  /** Номер запуска: таймеры прежнего запуска не трогают новый. */
  run: number;
}

/** Заметки, которые мигают прямо сейчас. */
const flashing = new Map<string, FlashState>();

/** Номер последнего запуска мигания. */
const nextRun = { value: 0 };

/** Скрыта ли заметка сейчас: по этому признаку гашение восстанавливается на
 * элементе, созданном заново после перерисовки наложений. */
export function isFlashHidden(noteId: string): boolean {
  return flashing.get(noteId)?.hidden === true;
}

/** Стоит ли у заметки рамка области фигуры. */
export function isFraming(noteId: string): boolean {
  return flashing.get(noteId)?.frame === true;
}

/** Мигает ли заметка сейчас (в любой фазе). */
export function isFlashing(noteId: string): boolean {
  return flashing.has(noteId);
}

/** Двойное мигание одного элемента: скрыть и показать дважды. */
export function flashTwice(hide: () => void, show: () => void): void {
  hide();
  setTimeout(() => {
    show();
    setTimeout(() => {
      hide();
      setTimeout(show, PULSE_MS);
    }, PULSE_GAP_MS);
  }, PULSE_MS);
}

/**
 * Двойное мигание элементов заметки.
 *
 * Заметка видна в начале и в конце: два гашения с паузой между ними.
 *
 * @param noteId Идентификатор заметки: по нему состояние восстанавливается на
 * элементах, созданных заново.
 * @param find Поиск элементов заметки: вызывается перед каждой фазой.
 * @param isShape Является ли элемент фигурой (ей нужна рамка области).
 * @param marks Как показать и скрыть заметку и её рамку.
 */
export function flashElements(
  noteId: string,
  find: () => Element[],
  isShape: (element: Element) => boolean,
  marks: FlashMarks,
): void {
  // Новый запуск отменяет прежний: его таймеры увидят чужой номер и ничего не
  // сделают. Иначе поздний таймер прежнего мигания гасил бы новое.
  const run = ++nextRun.value;
  const current = (): boolean => flashing.get(noteId)?.run === run;
  /** Показ или гашение заметки у всех найденных элементов. */
  const show = (visible: boolean): void => {
    const state = flashing.get(noteId);
    if (state) {
      state.hidden = !visible;
    }
    for (const element of find()) {
      if (visible) {
        marks.on(element);
      } else {
        marks.off(element);
      }
    }
    // Страничные форматы рисуют подсветку в растре: без перерисовки гашение
    // осталось бы только в разметке и было бы невидимым.
    marks.redraw?.();
  };
  /** Показ или снятие рамки области у найденных фигур. */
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
  flashing.set(noteId, { hidden: false, frame: false, run });
  // Рамка стоит всё время мигания, а не гаснет вместе с заметкой: она нужна
  // фигуре как постоянный контур области, пока пользователь ищет глазами.
  frame(true);
  show(false);
  setTimeout(() => {
    if (!current()) {
      return;
    }
    show(true);
    setTimeout(() => {
      if (!current()) {
        return;
      }
      show(false);
      setTimeout(() => {
        if (!current()) {
          return;
        }
        show(true);
        frame(false);
        flashing.delete(noteId);
      }, PULSE_MS);
    }, PULSE_GAP_MS);
  }, PULSE_MS);
}
