/** Точка входа модуля рисования плагина формата чтения `format-djvu`.
 *
 * Связывает модули: разбирает сообщения приложения, открывает книгу, применяет
 * масштаб и тему, навешивает обработчики указателя, прокрутки и размера области.
 */
import { status, viewer, pagesEl } from './dom';
import { loadEngine, openDocument } from './engine';
import {
  finishGesture,
  handlePagesClick,
  handlePagesPointerDown,
  handlePointerDown,
  handlePointerMove,
  handleSelectionChange,
  handleSelectionOrGesture,
  handleSelectionPointer,
} from './gestures';
import { closeNoteMenu, redrawAllNotes, startMove, startResize, stopEditing } from './note-ops';
import { noteById } from './notes';
import { decodeBase64, parseIncoming, post } from './protocol';
import { isTextEntry, matchBinding, postHotkey } from './hotkeys';
import {
  layoutPages,
  naturalPageSize,
  offsetOfPage,
  releaseWindowPages,
  repaintDirtyPages,
  reportState,
  resizePages,
  scheduleWindowRefresh,
  settleRender,
  wakeViewerScroll,
  warmWindowPages,
} from './render';
import { centerHorizontally, gotoNote, gotoPage, handleScroll, pageAtTop, pageToEdge, scrollToFraction } from './navigation';
import { LIST_PADDING_TOP, PAGE_GAP, pageAtOffset } from './list';
import { applyReaderTheme } from './theme';
import { state } from './state';
import { clampTextSelection, endTextSelection } from './text-selection';
import { gotoSearchHit, resetSearchTexts, searchBook, stepSearch } from './search';
import { setViewerLocale, viewerText } from './locale';
import { readBookmarksFromBytes } from './bookmarks';
import { resolveBookmarkNames } from './bookmark-names';
import { pageComponentNames } from './djvm';
import { resetThumbs, resetThumbsQueued, sendThumbs } from './thumbs';

/** Открытие книги: загрузка движка, документа и построение каркаса страниц. */
async function openBook(data: string, position: number, zoomValue: number): Promise<void> {
  status.textContent = viewerText('opening');
  status.hidden = false;
  pagesEl.replaceChildren();
  // Предыдущая книга: освобождаем её холсты, иначе карта держала бы их.
  state.rendered.clear();
  state.pending.clear();
  resetSearchTexts();
  resetThumbs();
  // Прежний документ освобождается: движок держит разобранные страницы в его
  // памяти, и без освобождения каждая новая книга оставляла бы всю прежнюю.
  state.doc?.free();
  state.doc = null;
  try {
    const bytes = decodeBase64(data);
    // Байты книги нужны и документу миниатюр: он отдельный, чтобы миниатюры не
    // занимали память читаемого документа.
    state.bytes = bytes;
    state.module = await loadEngine();
    state.doc = openDocument(state.module, bytes);
    state.pageCount = state.doc.page_count();
    // Размеры читаются лениво: у книги на тысячи страниц разбор всех сразу
    // занял бы секунды. Первая страница задаёт размер по умолчанию — она же
    // видна при открытии.
    state.naturalSizes = new Array(state.pageCount);
    const firstPage = state.doc.page(0);
    try {
      state.defaultSize = naturalPageSize(firstPage);
    } finally {
      // Дескриптор страницы освобождается: он держит разобранную страницу.
      firstPage.free();
    }
    state.naturalSizes[0] = state.defaultSize;
    // Как в PDF: 100 % — абсолютный естественный размер страницы файла.
    state.initialZoom = Number(zoomValue) || 100;
    state.zoom = state.initialZoom;
    layoutPages();
    scheduleWindowRefresh();
    status.hidden = true;
    scrollToFraction(position);
    centerHorizontally();
    state.currentPage = pageAtTop();
    reportState();
    // Соседние с видимой страницы готовятся в полном разрешении: первая
    // прокрутка не должна показывать размытый предпросмотр.
    warmWindowPages();
    // Оглавление книги: встроенные закладки файла. Пункты, ссылающиеся на файл
    // страницы составной книги, разрешаются по его каталогу.
    post({
      type: 'bookmarks',
      value: resolveBookmarkNames(readBookmarksFromBytes(bytes), pageComponentNames(bytes)),
    });
  } catch (error) {
    status.textContent = viewerText('openFailed') + error;
    post({ type: 'error', message: String(error) });
  }
}

/** Применение масштаба с удержанием центра области чтения на месте.
 *
 * Склейки серии нажатий здесь нет: её делает общий слой чтения
 * (`ReaderPage`), потому что кнопки масштаба общие для всех форматов. Плагин
 * получает уже окончательное значение серии.
 *
 * Опорой служит не номер страницы, а доля той страницы, что стоит в центре
 * области: при смене масштаба список страниц пересчитывается, и привязка к
 * верхней странице уводила содержимое вверх — пользователь видел не то место,
 * где было. Доля измеряется до пересчёта и восстанавливается после, поэтому
 * центр остаётся центром.
 */
function applyZoom(value: number): void {
  if (!state.doc) {
    return;
  }
  const next = Number(value) || 100;
  if (next === state.zoom) {
    return;
  }
  // Центр области чтения в координатах списка и доля страницы под ним.
  const centerY = viewer.scrollTop + viewer.clientHeight / 2;
  const anchorPage = pageAtOffset(Math.max(0, centerY - LIST_PADDING_TOP));
  const anchorTop = offsetOfPage(anchorPage);
  const anchorHeight = Math.max(1, offsetOfPage(anchorPage + 1) - anchorTop - PAGE_GAP);
  const fraction = Math.max(0, Math.min(1, (centerY - anchorTop) / anchorHeight));
  state.zoom = next;
  // Смена масштаба пересчитывает виртуальную раскладку и сбрасывает растры
  // окна: перерисовываются только его страницы. Прежний растр остаётся видимым
  // до готовности нового, поэтому пустой страницы на время отрисовки нет.
  releaseWindowPages();
  resizePages();
  const newTop = offsetOfPage(anchorPage);
  const newHeight = Math.max(1, offsetOfPage(anchorPage + 1) - newTop - PAGE_GAP);
  viewer.scrollTop = newTop + newHeight * fraction - viewer.clientHeight / 2;
  // Размер области после смены содержимого не менялся: запоминаем его, чтобы
  // `ResizeObserver` не запустил пересчёт второй раз на то же изменение.
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  settleRender();
  reportState();
}

/** Перерисовка при смене плотности экрана (перемещение между мониторами). */
function handleRatioChange(): void {
  const ratio = window.devicePixelRatio || 1;
  if (ratio === state.lastRatio) {
    return;
  }
  state.lastRatio = ratio;
  releaseWindowPages();
  scheduleWindowRefresh();
}

/** Пересчёт окон при изменении области просмотра (панели, размер окна). */
function handleViewerResize(): void {
  if (
    viewer.clientWidth === state.lastViewerWidth &&
    viewer.clientHeight === state.lastViewerHeight
  ) {
    return;
  }
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  // Размер страницы не зависит от окна: пересчитываются только канвасы.
  scheduleWindowRefresh();
}

/** Обработка сообщений приложения. */
async function handleMessage(event: MessageEvent): Promise<void> {
  const message = parseIncoming(event.data);
  if (!message) {
    return;
  }
  switch (message.type) {
    case 'open':
      await openBook(message.data, message.position, message.zoom);
      break;
    case 'zoom':
      applyZoom(message.value);
      break;
    case 'goto': {
      // Переход к заметке из списка закрывает меню и правку прежней заметки.
      closeNoteMenu();
      stopEditing();
      const value = message.value || {};
      let anchor: { page?: number } | null = null;
      if (typeof value.anchor === 'string') {
        try {
          anchor = JSON.parse(value.anchor) as { page?: number };
        } catch (error) {
          anchor = null;
        }
      }
      if (typeof value.noteId === 'string' && value.noteId) {
        // Сперва страница заметки (нужно для неотрисованных страниц), затем
        // прокрутка к самой заметке.
        if (anchor && anchor.page) {
          gotoPage(anchor.page);
        }
        gotoNote(value.noteId);
      } else if (typeof value.page === 'number') {
        gotoPage(value.page);
      } else if (anchor && anchor.page) {
        gotoPage(anchor.page);
      }
      break;
    }
    case 'note-menu-action': {
      // Команда меню оболочки: перемещение заметки, правка границ цитаты или
      // отмена правки по Escape.
      const value = message.value || {};
      if (value.action === 'cancel') {
        stopEditing();
        post({ type: 'note-edit-end' });
        break;
      }
      const note = value.noteId ? noteById(state.notes, value.noteId) : null;
      closeNoteMenu();
      if (!note) {
        break;
      }
      if (value.action === 'move') {
        startMove(note);
      } else if (value.action === 'resize') {
        startResize(note, state.notes);
      }
      break;
    }
    case 'notes':
      state.notes = message.value;
      redrawAllNotes(state.notes);
      break;
    case 'tool':
      // Смена инструмента закрывает меню и правку заметки.
      closeNoteMenu();
      stopEditing();
      state.tool = message.value;
      document.body.dataset.tool = state.tool.type;
      break;
    case 'reader-theme': {
      const applied = applyReaderTheme(message.value);
      state.readerTheme = applied.theme;
      state.paintKey = applied.paintKey;
      state.pageColors = applied.pageColors;
      /* Обе стороны страницы готовы заранее, поэтому смена темы — копирование
         готовых кадров: страницы не декодируются заново и не идут очередью, и
         переключение видно сразу, а серия нажатий не «догоняет» предыдущие. */
      repaintDirtyPages();
      // Подсветки и заметки лежат в растре: кадр собран заново — рисунок тоже.
      redrawAllNotes(state.notes);
      break;
    }
    case 'show':
      // Область чтения снова видима: довести отрисовку под текущую раскраску.
      wakeViewerScroll();
      repaintDirtyPages();
      break;
    case 'search':
      await searchBook(message.value.query ?? '', {
        caseSensitive: message.value.caseSensitive,
        wholeWord: message.value.wholeWord,
      });
      break;
    case 'search-goto':
      gotoSearchHit(message.value.index ?? 0);
      break;
    case 'search-step':
      stepSearch(message.value.delta === -1 ? -1 : 1);
      break;
    case 'hotkey-bindings':
      state.bindings = message.value;
      break;
    case 'command':
      runCommand(message.value.id ?? '');
      break;
    case 'reader-locale':
      setViewerLocale(message.value);
      status.textContent = viewerText('opening');
      break;
    case 'thumbs-reset':
      // Перегенерация: прежние картинки забываются, следующие заказы рисуют
      // страницы заново. Сброс идёт через очередь отрисовки.
      void resetThumbsQueued();
      break;
    case 'thumbs':
      // Миниатюры рисуются после ответа на запрос: список в панели наполняется
      // порциями, а чтение не ждёт их готовности.
      void sendThumbs(message.value.pages ?? [], message.value.width ?? 96);
      break;
  }
}

/** Навешивание обработчиков указателя, прокрутки, выделения и размера. */
function bindEvents(): void {
  viewer.addEventListener('scroll', handleScroll, { passive: true });
  /* Создание цитаты — на `pointerup`: нажатие отменяется (выделение ведёт
     вьюер), и после отмены движок `mouseup` не присылает. `mouseup` остаётся для
     событий без указателя; повтор одного жеста отсекается флагом. */
  pagesEl.addEventListener('pointerup', handleSelectionPointer);
  viewer.addEventListener('mouseup', handleSelectionOrGesture);
  viewer.addEventListener('pointerdown', handlePointerDown);
  pagesEl.addEventListener('pointerdown', handlePagesPointerDown);
  pagesEl.addEventListener('pointermove', handlePointerMove);
  pagesEl.addEventListener('pointerup', finishGesture);
  pagesEl.addEventListener('pointercancel', finishGesture);
  // Протяжка выделения заканчивается вместе с нажатием: ограничение слоя
  // снимается, иначе следующее нативное выделение (Ctrl+A, меню) обрезалось бы.
  pagesEl.addEventListener('pointerup', endTextSelection);
  pagesEl.addEventListener('pointercancel', endTextSelection);
  viewer.addEventListener('mouseup', endTextSelection);
  document.addEventListener('selectionchange', clampTextSelection);
  document.addEventListener('selectionchange', handleSelectionChange);
  /* Клик по заметке: приложение выбирает её, а вьюер показывает меню действий. */
  pagesEl.addEventListener('click', handlePagesClick);
  addEventListener('keydown', handleKeyDown);
  addEventListener('resize', handleRatioChange);
  addEventListener('resize', handleViewerResize);
  new ResizeObserver(() => {
    if (viewer.clientWidth > 0 && viewer.clientHeight > 0) {
      handleViewerResize();
    }
  }).observe(viewer);
}

/**
 * Пересылка клавиш приложению.
 *
 * Собственной навигации по клавишам у формата нет: что означает нажатие, решает
 * единый реестр приложения, поэтому модуль лишь распознаёт привязку по присланным
 * описаниям и сообщает, какое действие нажато. Поля ввода не перехватываются,
 * чтобы правка номера страницы работала как обычно.
 */
function handleKeyDown(event: KeyboardEvent): void {
  if (!state.doc || event.defaultPrevented || event.isComposing || isTextEntry(event.target)) {
    return;
  }
  const binding = matchBinding(state.bindings, event);
  if (!binding) {
    return;
  }
  event.preventDefault();
  postHotkey(binding.id);
}

/** Выполнение команды действия над содержимым книги.
 *
 * Приложение уже решило, что нажатие значит; прокрутка принадлежит модулю, потому
 * что только он знает высоту области чтения и положение страниц. Клавиши сами
 * управляют `scrollTop`, а не полагаются на прокрутку браузера: иначе после
 * ручного перехода к краю следующая клавиша игнорировалась бы.
 */
function runCommand(id: string): void {
  if (!state.doc) {
    return;
  }
  switch (id) {
    case 'reader.screen.next':
      viewer.scrollTop = viewer.scrollTop + viewer.clientHeight;
      handleScroll();
      break;
    case 'reader.screen.prev':
      viewer.scrollTop = Math.max(0, viewer.scrollTop - viewer.clientHeight);
      handleScroll();
      break;
    case 'reader.book.start':
      pageToEdge('start');
      break;
    case 'reader.book.end':
      pageToEdge('end');
      break;
  }
}

/** Начальная загрузка модуля рисования. */
function start(): void {
  state.lastRatio = window.devicePixelRatio || 1;
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  bindEvents();
  addEventListener('message', (event) => {
    void handleMessage(event);
  });
  post({ type: 'capabilities', value: { zoom: true, pages: true, selection: true, thumbnails: true, bookmarks: true } });
  post({ type: 'ready' });
}

start();
