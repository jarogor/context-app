/** Навигация по книге: текущая страница, переходы и вспышка заметки.
 *
 * Прокрутка к доле книги, к странице и к самой заметке; вспышка заметки при
 * переходе из списка повторяется, пока её элемент не появится (страница при
 * переходе может ещё отрисовываться).
 */
import { pagesEl, viewer } from './dom';
import { reportState, scheduleWindowRefresh } from './render';
import { showMoveGuide } from './note-ops';
import { editor } from './editing-state';
import { state } from './state';
import { flashNote as flashElements } from './flash';
import { NOTE_SHAPE_CLASS } from './dom';

/** Страница, находящаяся у верха области чтения. */
export function pageAtTop(): number {
  const top = viewer.scrollTop;
  let result = 1;
  for (const node of pagesEl.children) {
    const pageEl = node as HTMLElement;
    const offset = pageEl.offsetTop;
    if (offset <= top + 8) {
      result = Number(pageEl.dataset.page);
    } else {
      break;
    }
  }
  return result;
}

/** Номер страницы, на которую попадает смещение по вертикали (0-based индекс). */
export function pageIndexAtOffset(top: number): number {
  let result = 0;
  for (let index = 0; index < pagesEl.children.length; index += 1) {
    const pageEl = pagesEl.children[index] as HTMLElement;
    if (pageEl.offsetTop <= top) {
      result = index;
    } else {
      break;
    }
  }
  return result;
}

/** Обновление текущей страницы и прогресса после прокрутки. */
export function handleScroll(): void {
  if (!state.doc || state.scrollScheduled) {
    return;
  }
  state.scrollScheduled = true;
  requestAnimationFrame(() => {
    state.scrollScheduled = false;
    const page = pageAtTop();
    if (page !== state.currentPage) {
      state.currentPage = page;
    }
    reportState();
    scheduleWindowRefresh();
    if (editor.moveGuide) {
      showMoveGuide();
    }
  });
}

/** Прокрутка к доле книги в процентах. */
export function scrollToFraction(percent: number): void {
  const max = viewer.scrollHeight - viewer.clientHeight;
  viewer.scrollTop = max * (Math.max(0, Math.min(100, percent)) / 100);
}

/** Прокрутка к странице (постраничный режим помещает её в область видимости). */
export function gotoPage(page: number): void {
  const target = Math.max(1, Math.min(state.pageCount, Math.trunc(page)));
  const pageEl = pagesEl.children[target - 1] as HTMLElement | undefined;
  if (pageEl) {
    pageEl.scrollIntoView({ block: 'start' });
    state.currentPage = target;
    reportState();
    scheduleWindowRefresh();
  }
}

/**
 * Прокрутка к началу или концу книги клавишами `Home`/`End`.
 *
 * Прокрутка выполняется напрямую (`scrollTop`), а не `scrollIntoView`: после
 * ручной прокрутки к краю браузер не должен «застревать» на последней цели
 * `scrollIntoView`, из-за чего следующая клавиша не срабатывала. `End` ставит
 * прокрутку в самый низ (конец последней страницы), `Home` — в самое начало.
 */
export function pageToEdge(edge: 'start' | 'end'): void {
  const max = viewer.scrollHeight - viewer.clientHeight;
  viewer.scrollTop = edge === 'start' ? 0 : Math.max(0, max);
  const page = pageAtTop();
  if (page !== state.currentPage) {
    state.currentPage = page;
  }
  reportState();
  scheduleWindowRefresh();
}

/** Прокрутка к самой заметке: её полоса оказывается у верха области.
 *
 * Прокрутка идёт к элементу заметки, а не к началу страницы: при увеличенной
 * странице цитата внизу страницы иначе оставалась бы за экраном. Заметка может
 * быть ещё не нарисована (страница при переходе рендерится заново) — тогда
 * прокрутка повторяется, пока элемент не появится. Направление прокрутки
 * учитывается, чтобы область чтения смещалась именно в сторону заметки.
 */
export function gotoNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  const element = document.querySelector(`[data-note-id="${noteId}"]`);
  const pageEl = element ? (element.closest('.page') as HTMLElement | null) : null;
  if (!element || !pageEl) {
    if (attempt < 40) {
      setTimeout(() => gotoNote(noteId, attempt + 1), 50);
    }
    return;
  }
  const viewerBounds = viewer.getBoundingClientRect();
  const target = element.classList.contains('note-shape')
    ? element.querySelector('line,rect,ellipse') || element
    : element;
  const bounds = target.getBoundingClientRect();
  // Полоса заметки — на строку ниже верха области: она видна, но над ней
  // остаётся контекст соседних строк.
  const offset = Math.round(bounds.height);
  const delta = bounds.top - viewerBounds.top - offset;
  if (delta !== 0) {
    viewer.scrollTop += delta;
  }
  const page = Number(pageEl.dataset.page);
  if (Number.isFinite(page)) {
    state.currentPage = page;
    reportState();
  }
  scheduleWindowRefresh();
  flashNote(noteId);
}

/** Вспышка заметки при переходе из списка.
 *
 * Заметка может быть ещё не нарисована: страница при переходе рендерится заново.
 * Тогда вспышка повторяется, пока её элемент не появится, иначе мигала бы сама
 * страница, а не заметка.
 */
export function flashNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  const elements = document.querySelectorAll(`[data-note-id="${noteId}"]`);
  if (elements.length === 0) {
    if (attempt < 40) {
      setTimeout(() => flashNote(noteId, attempt + 1), 50);
    }
    return;
  }
  // Вспышка двойная: одиночное приглушение на пёстрой странице почти незаметно.
  // Фигуры дополнительно получают рамку области: линия цвета заметки на белой
  // бумаге видна плохо, и мигание её не спасает.
  const list = Array.from(elements);
  flashElements(
    list.filter((element) => !element.classList.contains(NOTE_SHAPE_CLASS)),
    list.filter((element) => element.classList.contains(NOTE_SHAPE_CLASS)),
    (element) => ((element as HTMLElement).dataset.flash = 'true'),
    (element) => delete (element as HTMLElement).dataset.flash,
    (element) => ((element as HTMLElement).dataset.flashFrame = 'true'),
    (element) => delete (element as HTMLElement).dataset.flashFrame,
  );
}
