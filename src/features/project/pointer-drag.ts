import { pushDismissLayer } from '../hotkeys/dismiss-layer';

const DRAG_THRESHOLD_PX = 5;

const DRAG_ATTRIBUTE = 'data-dragging';

export interface PointerDragOptions {
  pointerId: number;
  startX: number;
  startY: number;
  hitTest: (x: number, y: number) => string | null;
  onStart: () => void;
  onMove: (targetId: string | null) => void;
  onEnd: (targetId: string | null, moved: boolean) => void;
}

function resetPageStyles(): void {
  document.documentElement.removeAttribute(DRAG_ATTRIBUTE);
}

export function trackPointerDrag(options: PointerDragOptions): void {
  const { pointerId, startX, startY } = options;
  let started = false;
  let targetId: string | null = null;
  let done = false;

  const suppressClick = (event: MouseEvent): void => {
    stopSuppressingClick();
    if (event.detail === 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
  };

  const suppressClickStart = (): void => {
    stopSuppressingClick();
  };

  function stopSuppressingClick(): void {
    window.removeEventListener('click', suppressClick, true);
    window.removeEventListener('pointerdown', suppressClickStart, true);
  }

  function suppressNextClick(): void {
    stopSuppressingClick();
    window.addEventListener('click', suppressClick, true);
    window.addEventListener('pointerdown', suppressClickStart, true);
  }

  const cleanup = (): void => {
    removeDismissLayer();
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    resetPageStyles();
  };

  const finish = (event: PointerEvent): void => {
    if (done || event.pointerId !== pointerId) {
      return;
    }
    done = true;
    const moved = started;
    cleanup();
    options.onEnd(targetId, moved);
    if (moved) {
      suppressNextClick();
    }
  };

  const cancel = (): void => {
    if (done) {
      return;
    }
    done = true;
    const moved = started;
    cleanup();
    options.onEnd(null, moved);
    suppressNextClick();
  };

  const move = (event: PointerEvent): void => {
    if (done || event.pointerId !== pointerId) {
      return;
    }
    if (!started) {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
        return;
      }
      started = true;
      document.documentElement.setAttribute(DRAG_ATTRIBUTE, 'true');
      options.onStart();
    }
    event.preventDefault();
    const next = options.hitTest(event.clientX, event.clientY);
    if (next !== targetId) {
      targetId = next;
      options.onMove(next);
    }
  };

  const removeDismissLayer = pushDismissLayer(cancel);

  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);
}
