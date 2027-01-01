export const PULSE_MS = 85;
export const PULSE_GAP_MS = 22;
export const FLASH_MS = PULSE_MS * 3 + PULSE_GAP_MS * 2;

export interface FlashMarks {
  on: (element: Element) => void;
  off: (element: Element) => void;
  frame: (element: Element) => void;
  unframe: (element: Element) => void;
  redraw?: () => void;
}

interface FlashState {
  hidden: boolean;
  frame: boolean;
  run: number;
}

const flashing = new Map<string, FlashState>();

const nextRun = { value: 0 };

export function isFlashHidden(noteId: string): boolean {
  return flashing.get(noteId)?.hidden === true;
}

export function isFraming(noteId: string): boolean {
  return flashing.get(noteId)?.frame === true;
}

export function isFlashing(noteId: string): boolean {
  return flashing.has(noteId);
}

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

export function flashElements(
  noteId: string,
  find: () => Element[],
  isShape: (element: Element) => boolean,
  marks: FlashMarks,
): void {
  const run = ++nextRun.value;
  const current = (): boolean => flashing.get(noteId)?.run === run;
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
    marks.redraw?.();
  };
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
