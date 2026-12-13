/** Отрисовка заметок всех типов на страницах книги.
 *
 * Цитаты рисуются подсветкой по полосам строк, текстовые карточки — наложением
 * текста в месте якоря, фигуры — SVG своего вида. Цвет берётся мягким тоном
 * заметки из темы области чтения.
 */
import {
  NOTE_CARD_CLASS,
  NOTE_CLASS,
  NOTE_RESIZE_DRAFT_CLASS,
  NOTE_SHAPE_CLASS,
  SHAPE_FRAME_CLASS,
  overlayOf,
} from './dom';
import { editor } from './editing-state';
import { parseGeometry, shapeElement, shapeHitElement } from './geometry';
import { tileLineRects } from './lines';
import { TEXT_LAYER_CLASS } from './dom';
import { state, type RenderedEntry } from './state';
import { highlightPair, parseCssColor, parseTone } from './theme';
import { tintPaper } from '@context/selection';
import { isFlashHidden, isFraming } from './flash';
import type { NoteAnchor, Rect, Rgb, ShapeGeometry, ViewerNote } from './types';

/** Разбор якоря заметки; повреждённая строка даёт null. */
export function anchorOf(note: ViewerNote | null | undefined): NoteAnchor | null {
  if (!note || !note.anchor) {
    return null;
  }
  try {
    return JSON.parse(note.anchor) as NoteAnchor;
  } catch (error) {
    return null;
  }
}

/** Заметка по идентификатору из локального списка. */
export function noteById(notes: ViewerNote[], noteId: string): ViewerNote | null {
  return notes.find((note) => note.id === noteId) || null;
}

/** Полосы живого выделения по страницам, в долях страницы.
 *
 * Заливка рисуется в растре страницы, а не слоем над текстом: полоса слоем
 * ложится плёнкой на буквы, и текст мутнеет — на тёмной стороне это особенно
 * заметно. Хранятся здесь, потому что здесь же и рисуются.
 */
const selectionBands = new Map<HTMLElement, Rect[]>();

/** Полосы живого выделения страницы, в долях страницы. */
export function selectionBandsOf(pageEl: HTMLElement): Rect[] {
  return selectionBands.get(pageEl) ?? [];
}

/** Совпадают ли полосы: тогда растр страницы не нужно перерисовывать. */
function sameBands(left: Rect[], right: Rect[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((rect, index) => {
    const other = right[index];
    return (
      rect.x === other.x &&
      rect.y === other.y &&
      rect.width === other.width &&
      rect.height === other.height
    );
  });
}

/** Участок растра, который нужно перерисовать после смены полос.
 *
 * Перерисовка всей страницы стоит около десяти миллисекунд (WebKit), а полосы
 * выделения меняются на каждом движении указателя — с такой ценой протяжка
 * тормозила бы. Достаточно перерисовать место, где полосы были и где стали.
 */
export interface BandsChange {
  /** Страница. */
  pageEl: HTMLElement;
  /** Участок в долях страницы; `null` — вся страница. */
  region: Rect | null;
}

/** Объединение полос в один прямоугольник, в долях страницы. */
export function unionOf(bands: Rect[]): Rect {
  let x = Number.POSITIVE_INFINITY;
  let y = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const rect of bands) {
    x = Math.min(x, rect.x);
    y = Math.min(y, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

/** Запись полос живого выделения страницы.
 *
 * Полосы живут только на одной странице: выделение не переходит через разрыв
 * между листами (оно живёт в одном текстовом слое), но прежние полосы со
 * страницы, где выделение было, нужно снять.
 *
 * Возвращает страницы, чей растр нужно перерисовать, и участок: их полосы
 * изменились. Неизменённые полосы перерисовки не требуют — на каждом движении
 * указателя это была бы лишняя работа.
 */
export function setSelectionBands(pageEl: HTMLElement, bands: Rect[] | null): BandsChange[] {
  const changed: BandsChange[] = [];
  for (const other of [...selectionBands.keys()]) {
    if (other !== pageEl) {
      const stale = selectionBands.get(other) ?? [];
      selectionBands.delete(other);
      if (stale.length > 0) {
        changed.push({ pageEl: other, region: unionOf(stale) });
      }
    }
  }
  const current = selectionBands.get(pageEl) ?? [];
  const next = bands ?? [];
  if (sameBands(current, next)) {
    return changed;
  }
  if (next.length === 0) {
    selectionBands.delete(pageEl);
  } else {
    selectionBands.set(pageEl, next);
  }
  const touched = [...current, ...next];
  changed.unshift({ pageEl, region: touched.length > 0 ? unionOf(touched) : null });
  return changed;
}

/** Полосы найденного поиском по страницам, в долях страницы.
 *
 * Заливка рисуется в растре страницы, как и живое выделение: полоса слоем над
 * текстом гасит буквы, а поиск должен показывать место, а не закрывать его.
 */
const searchBands = new Map<HTMLElement, SearchBand[]>();

/** Полоса найденного: место в долях страницы и признак выбранного вхождения. */
export interface SearchBand {
  /** Прямоугольник в долях страницы. */
  rect: Rect;
  /** Вхождение, к которому ведёт переход: тон плотнее. */
  active: boolean;
}

/** Полосы найденного страницы. */
export function searchBandsOf(pageEl: HTMLElement): SearchBand[] {
  return searchBands.get(pageEl) ?? [];
}

/** Запись полос найденного страницы.
 *
 * Возвращает страницы, чей растр нужно перерисовать: подсветка живёт в растре,
 * поэтому её изменение — причина перерисовать кадр.
 *
 * Полосы других страниц не снимаются: показ обходит все отрисованные страницы
 * (см. `markRenderedPages`), и снятие чужих полос при каждом заходе убирало
 * подсветку с той страницы, куда читатель только что перешёл. Снимает полосы
 * страницы тот, кто её обходит.
 */
export function setSearchBands(pageEl: HTMLElement, bands: SearchBand[] | null): BandsChange[] {
  const changed: BandsChange[] = [];
  const current = searchBands.get(pageEl) ?? [];
  const next = bands ?? [];
  if (sameSearchBands(current, next)) {
    return changed;
  }
  if (next.length === 0) {
    searchBands.delete(pageEl);
  } else {
    searchBands.set(pageEl, next);
  }
  const touched = [...current, ...next].map((band) => band.rect);
  changed.unshift({ pageEl, region: touched.length > 0 ? unionOf(touched) : null });
  return changed;
}

/** Снятие полос найденного со всех страниц и их прежние участки. */
export function clearSearchBands(): BandsChange[] {
  const pages: BandsChange[] = [];
  for (const [pageEl, bands] of searchBands) {
    if (bands.length > 0) {
      pages.push({ pageEl, region: unionOf(bands.map((band) => band.rect)) });
    }
  }
  searchBands.clear();
  return pages;
}

/** Совпадают ли полосы найденного: тогда растр не перерисовывается. */
function sameSearchBands(left: SearchBand[], right: SearchBand[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((band, index) => {
    const other = right[index];
    return (
      band.active === other.active &&
      band.rect.x === other.rect.x &&
      band.rect.y === other.rect.y &&
      band.rect.width === other.rect.width &&
      band.rect.height === other.rect.height
    );
  });
}

/** Снятие полос живого выделения со всех страниц и их прежние участки. */
export function clearSelectionBands(): BandsChange[] {
  const pages: BandsChange[] = [];
  for (const [pageEl, bands] of selectionBands) {
    if (bands.length > 0) {
      pages.push({ pageEl, region: unionOf(bands) });
    }
  }
  selectionBands.clear();
  return pages;
}

/** Участок канваса под участком страницы, в пикселях растра.
 *
 * Доли страницы переводятся в пиксели канваса так же, как полосы выделения:
 * через плотность растра и смещение окна страницы при сильном увеличении.
 * Пиксель запаса по краям убирает щель от округления долей.
 */
function canvasBox(
  region: Rect,
  canvas: HTMLCanvasElement,
  pageEl: HTMLElement,
  entry: RenderedEntry,
): { x: number; y: number; width: number; height: number } | null {
  const pageWidth = pageEl.clientWidth;
  const pageHeight = pageEl.clientHeight;
  if (!pageWidth || !pageHeight) {
    return null;
  }
  const ratioX = canvas.width / entry.info.width;
  const ratioY = canvas.height / entry.info.height;
  const offsetX = -entry.info.x * ratioX;
  const offsetY = -entry.info.y * ratioY;
  const left = Math.max(0, Math.floor(offsetX + region.x * pageWidth * ratioX) - 1);
  const top = Math.max(0, Math.floor(offsetY + region.y * pageHeight * ratioY) - 1);
  const right = Math.min(
    canvas.width,
    Math.ceil(offsetX + (region.x + region.width) * pageWidth * ratioX) + 1,
  );
  const bottom = Math.min(
    canvas.height,
    Math.ceil(offsetY + (region.y + region.height) * pageHeight * ratioY) + 1,
  );
  if (right <= left || bottom <= top) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Межстрочный шаг страницы в CSS-пикселях; 0 — шаг неизвестен.
 *
 * Шаг измерен слоем по всем строкам страницы (`data-line-pitch`) и не зависит
 * от состава выделения: полосы цитаты, как и живого выделения, должны идти по
 * строке, а не по высоте букв.
 */
function pageLinePitch(pageEl: HTMLElement): number {
  const layer = pageEl.querySelector<HTMLElement>(`.${TEXT_LAYER_CLASS}`);
  const value = layer ? Number.parseFloat(layer.dataset.linePitch ?? '') : Number.NaN;
  // Полосы цитат заданы долями страницы: шаг из CSS-пикселей приводится к ним.
  const height = pageEl.clientHeight;
  return Number.isFinite(value) && value > 0 && height > 0 ? value / height : 0;
}

/** Перерисовка растра страницы с подсветками цитат.
 *
 * Подсветка накладывается **в растре** (`multiply` на канвасе), а не слоем над
 * текстом: в WebKitGTK CSS-наложение не применяется, и непрозрачная подсветка
 * закрывала строку целиком. В канвасе умножение работает всегда, поэтому текст
 * остаётся прежним цветом, а бумага становится цветной.
 *
 * Кадр строится от чистой копии растра: повторная перерисовка не копит цвет.
 *
 * Правимая цитата в растр не попадает: при тяге границы растр перерисовывался
 * бы на каждое движение указателя (`getImageData`/`putImageData` всей полосы),
 * и страница мигала и тормозила. Её черновик рисуется слоем над текстом
 * (`drawResizeDraft`), а в растр она попадает по отпусканию.
 */
function paintHighlights(
  canvas: HTMLCanvasElement,
  entry: RenderedEntry,
  pageEl: HTMLElement,
  notes: ViewerNote[],
  region: Rect | null = null,
): void {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return;
  }
  context.globalCompositeOperation = 'source-over';
  // Кадр строится от чистой копии растра: рисуется вся страница или только
  // участок, который затронуло изменение полос.
  const box = region ? canvasBox(region, canvas, pageEl, entry) : null;
  if (box) {
    context.clearRect(box.x, box.y, box.width, box.height);
    context.drawImage(
      entry.base(),
      box.x,
      box.y,
      box.width,
      box.height,
      box.x,
      box.y,
      box.width,
      box.height,
    );
  } else {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(entry.base(), 0, 0);
  }

  const index = Number(pageEl.dataset.page);
  const pageWidth = pageEl.clientWidth;
  const pageHeight = pageEl.clientHeight;
  if (!pageWidth || !pageHeight) {
    return;
  }
  const ratioX = canvas.width / entry.info.width;
  const ratioY = canvas.height / entry.info.height;
  const offsetX = -entry.info.x * ratioX;
  const offsetY = -entry.info.y * ratioY;

  /* Шкала тона: на светлой стороне бумага белая, на тёмной — цвета темы;
     чернила на тёмной стороне светлее бумаги. Общая для выделения и найденного:
     обе подсветки ложатся только на бумагу. */
  const darkSide = state.readerTheme === 'dark';
  const paperLuminance = darkSide
    ? 0.299 * state.pageColors.paper.r +
      0.587 * state.pageColors.paper.g +
      0.114 * state.pageColors.paper.b
    : 255;
  const inkLuminance = darkSide
    ? 0.299 * state.pageColors.ink.r +
      0.587 * state.pageColors.ink.g +
      0.114 * state.pageColors.ink.b
    : 0;

  /* Живое выделение — первым слоем, заметки поверх. Заливка рисуется здесь, в
     растре: полоса слоем над текстом ложится плёнкой на буквы, и текст мутнеет.
     Тон ложится на бумагу, а чернила остаются ровно своего цвета: полупрозрачная
     заливка поверх растра уменьшала яркость и букв тоже, и текст под выделением
     выцветал. Перерисовывается только объединённый участок полос. */
  const selection = selectionBandsOf(pageEl);
  if (selection.length > 0) {
    const tone = parseCssColor(selectionColor());
    if (tone) {
      /* Каждая полоса тонируется отдельно: объединение полос захватило бы
         промежуток между абзацами, и выделение закрасило бы пустое место.
         Кадр строится от чистой копии — повторное наложение не копит тон. */
      for (const rect of selection) {
        const box = canvasBox(rect, canvas, pageEl, entry);
        if (!box) {
          continue;
        }
        context.clearRect(box.x, box.y, box.width, box.height);
        context.drawImage(
          entry.base(),
          box.x,
          box.y,
          box.width,
          box.height,
          box.x,
          box.y,
          box.width,
          box.height,
        );
        paintSelectionTint(context, box, tone, tone.a, paperLuminance, inkLuminance);
      }
    }
  }

  /* Найденное поиском — тем же способом: тон ложится только на бумагу, и
     буквы под подсветкой остаются своего цвета. Полоса слоем над текстом
     гасила его, и найденное место становилось нечитаемым. */
  const search = searchBandsOf(pageEl);
  if (search.length > 0) {
    for (const band of search) {
      const tone = searchTone(band.active);
      if (!tone) {
        continue;
      }
      const box = canvasBox(band.rect, canvas, pageEl, entry);
      if (!box) {
        continue;
      }
      context.clearRect(box.x, box.y, box.width, box.height);
      context.drawImage(
        entry.base(),
        box.x,
        box.y,
        box.width,
        box.height,
        box.x,
        box.y,
        box.width,
        box.height,
      );
      tintPaper(context, box, tone, tone.a, { paper: paperLuminance, ink: inkLuminance });
    }
  }

  for (const note of notes) {
    const anchor = anchorOf(note);
    if (!anchor || (note.type || 'quote') !== 'quote' || anchor.page !== index) {
      continue;
    }
    // Фаза мигания: заметка на миг слабеет, но не пропадает. Полное
    // исчезновение читается как сбой отрисовки, а притухание — как знак
    // «смотри сюда», при этом цвет остаётся своим.
    const dimmed = isFlashHidden(note.id);
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id) {
      continue;
    }
    for (const rect of tileLineRects(anchor.rects || [], pageLinePitch(pageEl))) {
      const x = offsetX + rect.x * pageWidth * ratioX;
      const y = offsetY + rect.y * pageHeight * ratioY;
      const width = rect.width * pageWidth * ratioX;
      const height = rect.height * pageHeight * ratioY;
      // Участок перекрашивается в пару «заливка и подпись» метки заметки:
      // бумага становится заливкой, буквы — цветом подписи. Подсветка на
      // странице и метка в списке читаются одним цветом, а текст под ней
      // остаётся читаемым: у синего подпись светлая, у жёлтого и красного —
      // тёмная, как в лейблах.
      const pair = highlightPair(note.color);
      // Источник — светлый растр, как было до перекраски страницы: пара
      // «заливка и подпись» считает бумагу светлой. На перекрашенном растре
      // бумага и буквы меняются местами, и выделение проваливалось в цвет
      // подписи (в палитрах со светлой подписью — в белую заливку), а текст
      // красился заливкой.
      paintDuotone(
        context,
        entry.light,
        x,
        y,
        width,
        height,
        pair.fill,
        pair.ink,
        dimmed ? 0.2 : 1,
      );
    }
  }
  context.globalCompositeOperation = 'source-over';
}

/** Перекраска участка страницы в пару «заливка и подпись».
 *
 * Заливка ложится на бумагу, а буквы получают цвет подписи: яркость исходного
 * пикселя задаёт долю между ними. Так подсветка точно совпадает с меткой
 * заметки, а текст под ней остаётся того же цвета, что у метки. Работает в
 * самом растре, потому что CSS-наложение в WebKitGTK не применяется.
 */
function paintDuotone(
  context: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  ink: string,
  strength = 1,
): void {
  const fillColor = parseTone(fill);
  const inkColor = parseTone(ink);
  const box = {
    x: Math.max(0, Math.floor(x)),
    y: Math.max(0, Math.floor(y)),
    width: Math.max(1, Math.ceil(width)),
    height: Math.max(1, Math.ceil(height)),
  };
  const sourceContext = source.getContext('2d', { willReadFrequently: true });
  if (!fillColor || !inkColor || !sourceContext) {
    return;
  }
  let image: ImageData;
  try {
    image = sourceContext.getImageData(box.x, box.y, box.width, box.height);
  } catch (error) {
    return;
  }
  const data = image.data;
  for (let offset = 0; offset < data.length; offset += 4) {
    // Яркость исходного пикселя: тёмные буквы дают единицу, бумага — ноль.
    const darkness =
      1 - (0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]) / 255;
    // Цвет подсветки: заливка на бумаге, подпись на буквах.
    const target = (fill: number, ink: number): number => fill + (ink - fill) * darkness;
    // Сила меньше единицы смешивает цвет с исходным пикселем: заметка притухает,
    // оставаясь своим цветом. Смешение идёт по всему цвету, а не только по
    // бумаге: иначе на буквах оставался бы исходный пиксель и подсветка
    // «проваливалась» в чёрное.
    const mix = (value: number, goal: number): number =>
      Math.round(value + (goal - value) * strength);
    data[offset] = mix(data[offset], target(fillColor.r, inkColor.r));
    data[offset + 1] = mix(data[offset + 1], target(fillColor.g, inkColor.g));
    data[offset + 2] = mix(data[offset + 2], target(fillColor.b, inkColor.b));
    data[offset + 3] = 255;
  }
  context.putImageData(image, box.x, box.y);
}

/** Тонирование бумаги под выделением без затемнения букв.
 *
 * Заливка полупрозрачным цветом поверх растра уменьшает яркость и букв, и
 * бумаги: текст под выделением мутнеет. Здесь тон ложится только на бумагу —
 * доля тона в пикселе равна его близости к бумаге, поэтому чернила остаются
 * ровно своего цвета и остаются резкими.
 *
 * Шкала «чернила ↔ бумага» задаётся вызывающим: на светлой стороне бумага
 * белая, а на тёмной — цвет `paper` из темы. Перепутать их значит не наложить
 * тон вовсе: белая бумага не считается бумагой на тёмной шкале.
 */
function paintSelectionTint(
  context: CanvasRenderingContext2D,
  box: { x: number; y: number; width: number; height: number },
  tone: Rgb,
  strength: number,
  paperLuminance: number,
  inkLuminance: number,
): void {
  if (box.width <= 0 || box.height <= 0) {
    return;
  }
  let image: ImageData;
  try {
    image = context.getImageData(box.x, box.y, box.width, box.height);
  } catch (error) {
    return;
  }
  const data = image.data;
  const span = paperLuminance - inkLuminance;
  const scale = Math.abs(span) > 1 ? 1 / span : 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    // 1 — бумага, 0 — чернила.
    const paper = Math.max(0, Math.min(1, (luminance - inkLuminance) * scale));
    if (paper <= 0) {
      continue;
    }
    const weight = paper * strength;
    data[offset] = Math.round(data[offset] + (tone.r - data[offset]) * weight);
    data[offset + 1] = Math.round(data[offset + 1] + (tone.g - data[offset + 1]) * weight);
    data[offset + 2] = Math.round(data[offset + 2] + (tone.b - data[offset + 2]) * weight);
  }
  context.putImageData(image, box.x, box.y);
}

/** Тон найденного поиском: из темы, отдельный для выбранного вхождения. */
function searchTone(active: boolean): ReturnType<typeof parseCssColor> {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(active ? '--reader-search-active' : '--reader-search')
    .trim();
  return parseCssColor(value || (active ? 'rgba(236, 196, 66, 0.7)' : 'rgba(236, 196, 66, 0.55)'));
}

/** Цвет живой полосы выделения: токен темы или запасной тон. */

function selectionColor(): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--reader-selection')
    .trim();
  return value || 'rgba(37, 99, 235, 0.35)';
}

/** Наложение текстовой карточки по точке её якоря на странице. */
function drawTextCard(overlay: Element, note: ViewerNote, anchor: NoteAnchor): void {
  const element = document.createElement('div');
  element.className = NOTE_CARD_CLASS;
  element.dataset.noteId = note.id;
  element.style.left = (anchor.x ?? 0) * 100 + '%';
  element.style.top = (anchor.y ?? 0) * 100 + '%';
  // Карточка берёт ту же пару «заливка и подпись», что цитата и метка в
  // списке: цвет текста на карточке — цвет подписи метки, а не темы.
  const pair = highlightPair(note.color);
  element.style.background = pair.fill;
  element.style.color = pair.ink;
  element.textContent = note.text || '';
  // Наложения перерисовываются, и вспышка ставится на новый узел: иначе второй
  // импульс мигал бы в отсоединённом элементе.
  if (isFlashHidden(note.id)) {
    element.dataset.flashHidden = 'true';
  }
  overlay.appendChild(element);
}

/** Рамка области фигуры на время мигания: пунктирный контур по её границам.
 *
 * Отдельный элемент, а не `outline` у SVG-слоя: слой занимает всю страницу, и
 * контур шёл бы по её краю, а не вокруг фигуры.
 */
function shapeFrame(noteId: string, geometry: ShapeGeometry): HTMLElement {
  const left = Math.min(geometry.x1, geometry.x2);
  const top = Math.min(geometry.y1, geometry.y2);
  const width = Math.abs(geometry.x2 - geometry.x1);
  const height = Math.abs(geometry.y2 - geometry.y1);
  const frame = document.createElement('div');
  frame.className = SHAPE_FRAME_CLASS;
  frame.dataset.noteId = noteId;
  frame.style.left = left * 100 + '%';
  frame.style.top = top * 100 + '%';
  frame.style.width = width * 100 + '%';
  frame.style.height = height * 100 + '%';
  return frame;
}

/** Наложение фигуры по её виду и геометрии на странице. */
function drawShape(overlay: Element, note: ViewerNote, geometryValue: string | undefined): void {
  const geometry = parseGeometry(geometryValue ?? note.geometry);
  if (!geometry) {
    return;
  }
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', NOTE_SHAPE_CLASS);
  svg.setAttribute('viewBox', '0 0 1 1');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.dataset.noteId = note.id;
  // Фигура — тот же цвет, что заливка подсветки: заметка одного цвета
  // выглядит одинаково в любом своём виде.
  const color = highlightPair(note.color).fill;
  const shape = note.shape || 'line';
  const element = shapeElement(shape, geometry);
  if (shape === 'line') {
    // Линия — толстый полупрозрачный штрих: заливки у неё нет.
    element.setAttribute('stroke', color);
    element.setAttribute('stroke-width', '4');
    element.setAttribute('fill', 'none');
  } else {
    // Прямоугольник и эллипс — мягкая заливка без обводки, как цитата.
    element.setAttribute('fill', color);
    element.setAttribute('stroke', 'none');
  }
  svg.appendChild(element);
  // Прозрачная мишень по всей фигуре: попасть по тонкому штриху сложно.
  const hit = shapeHitElement(shape, geometry);
  hit.setAttribute('class', 'note-shape-hit');
  svg.appendChild(hit);
  if (isFlashHidden(note.id)) {
    (svg as unknown as HTMLElement).dataset.flashHidden = 'true';
  }
  overlay.appendChild(svg);
  if (isFraming(note.id)) {
    overlay.appendChild(shapeFrame(note.id, geometry));
  }
}

/** Подпись уже нарисованного растра по странице.
 *
 * Перерисовка растра — это `clearRect` и `drawImage` всей страницы: на кадр она
 * делает страницу пустой, и текст моргает. Жест меняет только наложения: правимая
 * цитата рисуется черновиком слоем, карточка и фигура — тоже слоем. Пока подпись
 * та же (состав подсветок и тема), растр не трогается вовсе.
 */
const paintedSignature = new WeakMap<HTMLCanvasElement, string>();

/** Подпись подсветок страницы: что именно нарисовано в растре. */
function highlightSignature(pageEl: HTMLElement, notes: ViewerNote[]): string {
  const index = Number(pageEl.dataset.page);
  // Полосы живого выделения тоже рисуются в растре: их изменение — причина
  // перерисовать кадр, иначе выделение не появлялось бы до прокрутки.
  const parts: string[] = [String(state.readerTheme), JSON.stringify(selectionBandsOf(pageEl))];
  for (const note of notes) {
    if ((note.type || 'quote') !== 'quote') {
      continue;
    }
    // Правимая цитата в растре не рисуется: её показывает черновик слоем.
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id) {
      continue;
    }
    const anchor = anchorOf(note);
    if (!anchor || anchor.page !== index) {
      continue;
    }
    // Скрытость — часть подписи: без неё перерисовка на фазе гашения не
    // применилась бы, и подсветка осталась бы на месте.
    parts.push(
      `${note.id}:${note.color ?? ''}:${isFlashHidden(note.id) ? 'hidden' : 'shown'}:${JSON.stringify(anchor.rects || [])}`,
    );
  }
  return parts.join('|');
}

/** Перерисовка растра одной цитаты: мигание не трогает соседние заметки.
 *
 * Полная перерисовка (`drawNotes`) снимает и создаёт заново наложения ВСЕЙ
 * страницы, и на кадр соседние заметки пропадают — они «моргают» вместе с
 * мигающей. Здесь перерисовывается только участок одной цитаты и рисуется только
 * она; разметка прочих заметок не меняется вовсе.
 */
export function repaintQuote(pageEl: HTMLElement, note: ViewerNote, visible: boolean): void {
  const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
  const entry = state.rendered.get(pageEl);
  if (!canvas || !entry) {
    return;
  }
  const anchor = anchorOf(note);
  const rects = anchor?.rects ?? [];
  if (rects.length === 0) {
    return;
  }
  // При гашении участок восстанавливается из чистого растра, и сама заметка не
  // рисуется: подсветка исчезает. Вместе с ней рисуются прочие заметки страницы:
  // иначе восстановление участка стёрло бы соседнюю подсветку, попавшую в тот
  // же прямоугольник.
  const page = Number(pageEl.dataset.page);
  const others = state.notes.filter(
    (item) =>
      item.id !== note.id &&
      !isFlashHidden(item.id) &&
      (item.type || 'quote') === 'quote' &&
      anchorOf(item)?.page === page,
  );
  paintHighlights(canvas, entry, pageEl, visible ? [note, ...others] : others, unionOf(rects));
}

/** Подсветка заметок и наложения карточек и фигур на странице.
 *
 * `region` — участок страницы, который затронуло изменение: тогда растр
 * перерисовывается только в нём (см. `setSelectionBands`). `null` — вся страница.
 */
export function drawNotes(
  pageEl: HTMLElement,
  notes: ViewerNote[],
  region: Rect | null = null,
): void {
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    return;
  }
  // Слой фигур сохраняется: во время протяжки по нему ведётся предпросмотр,
  // а замена содержимого разрушила бы захваченный указатель.
  overlay
    .querySelectorAll(
      `.${NOTE_CLASS}, .${NOTE_CARD_CLASS}, .${NOTE_SHAPE_CLASS}, .${NOTE_RESIZE_DRAFT_CLASS}, .${SHAPE_FRAME_CLASS}`,
    )
    .forEach((element) => element.remove());
  const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
  const entry = state.rendered.get(pageEl);
  if (canvas && entry) {
    const signature = highlightSignature(pageEl, notes);
    if (paintedSignature.get(canvas) !== signature) {
      paintHighlights(canvas, entry, pageEl, notes, region);
      paintedSignature.set(canvas, signature);
    }
  }
  const index = Number(pageEl.dataset.page);
  for (const note of notes) {
    if (!note.anchor) {
      continue;
    }
    let anchor: NoteAnchor | null;
    try {
      anchor = JSON.parse(note.anchor) as NoteAnchor;
    } catch (error) {
      continue;
    }
    // Черновик перемещения или сдвига границ подменяет сохранённое место.
    let geometry = note.geometry;
    let rects = anchor.rects || [];
    if (editor.moveDrag && editor.moveDrag.note.id === note.id) {
      anchor = editor.moveDrag.draftAnchor || anchor;
      geometry = editor.moveDrag.draftGeometry || geometry;
    }
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id && editor.resizeDrag.draft) {
      rects = editor.resizeDrag.draft;
    }
    // Цитаты привязаны к странице, карточки и фигуры — к точке на ней.
    if (!anchor || anchor.page !== index) {
      continue;
    }
    const type = note.type || 'quote';
    if (type === 'text' && anchor.kind === 'point') {
      drawTextCard(overlay, note, anchor);
    } else if (type === 'shape' && anchor.kind === 'point') {
      drawShape(overlay, note, geometry);
    } else if (anchor.kind === 'page') {
      /* Правимая цитата рисуется черновиком слоем: в растр она попадает только
         по отпусканию маркера, иначе страница перерисовывалась бы на каждое
         движение указателя. */
      const resizing = editor.resizeDrag && editor.resizeDrag.note.id === note.id;
      if (resizing) {
        drawResizeDraft(overlay, note, rects, pageLinePitch(pageEl));
        continue;
      }
      for (const rect of tileLineRects(rects, pageLinePitch(pageEl))) {
        const element = document.createElement('div');
        element.className = NOTE_CLASS;
        element.dataset.noteId = note.id;
        element.style.left = rect.x * 100 + '%';
        element.style.top = rect.y * 100 + '%';
        element.style.width = rect.width * 100 + '%';
        element.style.height = rect.height * 100 + '%';
        if (isFlashHidden(note.id)) {
          element.dataset.flashHidden = 'true';
        }
        overlay.appendChild(element);
      }
    }
  }
}

/** Черновик правимой цитаты: полупрозрачные полосы поверх текста.
 *
 * Наложение умножением, как у подсветки: цвет берётся из темы области чтения,
 * а буквы остаются читаемыми. В растр черновик не пишется — там подсветка
 * появится по отпусканию, когда правка закончится.
 */
function drawResizeDraft(overlay: Element, note: ViewerNote, rects: Rect[], pitch: number): void {
  const pair = highlightPair(note.color);
  const layer = document.createElement('div');
  layer.className = NOTE_RESIZE_DRAFT_CLASS;
  layer.dataset.noteId = note.id;
  for (const rect of tileLineRects(rects, pitch)) {
    const element = document.createElement('div');
    element.className = 'note-resize-band';
    element.style.left = rect.x * 100 + '%';
    element.style.top = rect.y * 100 + '%';
    element.style.width = rect.width * 100 + '%';
    element.style.height = rect.height * 100 + '%';
    element.style.background = pair.fill;
    layer.appendChild(element);
  }
  overlay.appendChild(layer);
}
