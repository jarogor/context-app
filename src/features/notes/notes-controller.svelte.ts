/** Контроллер заметок активной книги: состояние набора и операции хранилища.
 *
 * Оболочка владеет только книгой активной вкладки (её ключом и доступными
 * типами) и отображением; загрузка наборов, заметок и их изменение выполняются
 * здесь. Контроллер инкапсулирует состояние (`notes`/`sets`/`setId`), отбрасывает
 * ответы устаревших запросов по номеру и повторяет прежние эффекты загрузки:
 * при смене книги и при внешнем изменении хранилища (`revision`).
 */

import {
  addQuote,
  addShapeNote,
  addTextNote,
  changeNoteColor,
  createSet,
  deleteNote,
  deleteSet,
  defaultSetName,
  getSet,
  listSets,
  loadSets,
  noteList,
  renameSet,
  resolveActiveSetId,
  setActiveSet,
  updateNoteDetails,
  updateNotePlacement,
  updateNoteText,
  type Note,
  type NoteColor,
  type NoteSetSummary,
  type NoteType,
  type ShapeKind,
} from './notes';
import type { QuoteAnchor } from '../reader/reader/anchor';

/** Результат создания контроллера заметок активной книги. */
export type NotesController = ReturnType<typeof createNotesController>;

/** Функция-геттер ключа книги активной вкладки. */
type BookKeyGetter = () => string | null;

/** Функция-геттер доступных типов заметок активной книги. */
type AllowedTypesGetter = () => readonly NoteType[];

/** Функция-геттер отображаемого имени книги активной вкладки. */
type BookTitleGetter = () => string;

/** Функция-геттер выбранного набора заметок активной вкладки. */
type TabSetGetter = () => string | null;

/** Обработчик смены выбранного набора вкладки: оболочка пишет его во вкладку. */
type TabSetHandler = (setId: string | null) => void;

/** Обработчик показа набора в открытой книге: оболочка запоминает проект набора. */
type SetShownHandler = (setId: string) => void;

/** Создание контроллера заметок активной книги.
 *
 * @param bookKeyOf Ключ книги активной вкладки (для набора и хранилища).
 * @param allowedTypesOf Доступные типы заметок текущего формата.
 * @param bookTitleOf Отображаемое имя книги для создаваемого набора.
 * @param onSetShown Уведомление о показе набора в книге: оболочка запоминает проект.
 * @param tabSetOf Набор, выбранный во вкладке; `null` — выбор по книге.
 * @param onTabSet Смена выбранного набора вкладки.
 */
export function createNotesController(
  bookKeyOf: BookKeyGetter,
  allowedTypesOf: AllowedTypesGetter,
  bookTitleOf: BookTitleGetter,
  onSetShown: SetShownHandler = () => {},
  tabSetOf: TabSetGetter = () => null,
  onTabSet: TabSetHandler = () => {},
) {
  /** Заметки набора активной книги. */
  let notes: Note[] = $state([]);

  /** Идёт ли загрузка заметок книги. */
  let loading = $state(false);

  /** Наборы заметок книги активной вкладки. */
  let sets: NoteSetSummary[] = $state([]);

  /** Идентификатор активного набора заметок книги. */
  let setId: string | null = $state(null);

  /** Ошибка операций заметок для сообщения в шапке. */
  let error = $state<string | null>(null);

  /** Номер внешнего изменения заметок из события хранилища. */
  let revision = $state(0);

  /** Активный набор заметок по книге: ключ книги → идентификатор выбранного набора. */
  let activeSetByBook: Record<string, string> = {};

  /** Загруженные заметки наборов книги: идентификатор набора → заметки. */
  let loadedNotesSets: Record<string, Note[]> = {};

  /** Идентификатор книги, к которой относятся загруженные наборы. */
  let loadedNotesBook: string | null = null;

  /** Номер последнего запроса заметок: ответы устаревших запросов отбрасываются. */
  let loadToken = 0;

  /** Элементы списка заметок для панели: только доступные типы текущего формата.
   *
   * В текучем формате (EPUB) недоступные типы (текст, фигура) не показываются
   * ни в панели, ни в книге — те же элементы идут и в читалку. Данные сохраняются.
   */
  const items = $derived(noteList(notes.filter((note) => allowedTypesOf().includes(note.type))));

  /** Показ заметок набора, запоминание выбора и кеш загруженных наборов.
   *
   * Выбор пишется во вкладку: у двух вкладок одной книги свои рабочие места и
   * свои наборы, поэтому общий «активный набор книги» их бы смешал. В хранилище
   * выбор тоже дублируется — по книге, для первого открытия новой вкладки.
   */
  function showSetNotes(key: string | null, nextSetId: string, value: Note[], explicit = false) {
    setId = nextSetId;
    notes = value;
    loadedNotesSets = { ...loadedNotesSets, [nextSetId]: value };
    // Во вкладку выбор пишется только когда его сделал пользователь. Автовыбор
    // при открытии вкладки не записывается: иначе вкладка без своего выбора
    // присвоила бы набор соседней вкладки той же книги.
    if (explicit && tabSetOf() !== nextSetId) {
      onTabSet(nextSetId);
    }
    if (key) {
      // Выбор дублируется в хранилище — по книге: первое открытие новой вкладки
      // этой книги начинает с него, а дальше у каждой вкладки свой выбор.
      void setActiveSet(key, nextSetId).catch((cause) => {
        error = String(cause);
      });
    }
    // Набор виден в открытой книге — значит, он открыт в этом проекте:
    // оболочка запоминает проект, чтобы реестр вёл сюда и старые наборы получали
    // привязку при первом открытии книги, а не только при переходе из реестра.
    if (key && bookKeyOf() === key) {
      onSetShown(nextSetId);
    }
  }

  /** Сброс состояния заметок, относящегося к прежней книге.
   *
   * Наборы принадлежат книге, поэтому при смене ключа книги список наборов и
   * заметки активного набора очищаются синхронно, не дожидаясь ответа хранилища.
   * Иначе до ответа (или при ошибке загрузки) панель показывала бы наборы и
   * заметки прежней книги — «протечка» между книгами.
   */
  function resetForBook(key: string | null) {
    loadedNotesBook = key;
    loadedNotesSets = {};
    sets = [];
    notes = [];
    setId = null;
    loading = false;
    loadToken += 1;
  }

  /** Загрузка наборов заметок книги и заметок выбранного набора.
   *
   * Набор выбирается вкладкой: у двух вкладок одной книги свои рабочие места и
   * свои наборы. Если вкладка набора не выбрала, берётся сохранённый в хранилище
   * выбор книги, иначе — первый набор. Заметки берутся из кеша, если уже
   * загружались: переключение вкладок не перечитывает их. Ответы устаревших
   * запросов отбрасываются по номеру, чтобы фоновое событие не перетёрло
   * результат только что созданного или выбранного набора.
   */
  async function load() {
    const key = bookKeyOf();
    const tabSet = tabSetOf();
    if (!key) {
      resetForBook(null);
      return;
    }
    if (loadedNotesBook !== key) {
      resetForBook(key);
    }
    const token = ++loadToken;
    const preferredId = tabSet ?? activeSetByBook[key] ?? null;
    loading = preferredId === null || loadedNotesSets[preferredId] === undefined;
    try {
      const { sets: loaded, activeSetId } = await loadSets(key);
      if (token !== loadToken) {
        return;
      }
      // Выбор вкладки главнее сохранённого в хранилище: так две вкладки одной
      // книги показывают каждая свой набор.
      const preferred = tabSet ?? activeSetByBook[key] ?? activeSetId ?? null;
      const activeId = resolveActiveSetId(loaded, preferred);
      sets = loaded;
      if (!activeId) {
        setId = null;
        notes = [];
        error = null;
        return;
      }
      const cached = loadedNotesSets[activeId];
      if (cached !== undefined) {
        showSetNotes(key, activeId, cached);
        error = null;
        return;
      }
      const set = await getSet(activeId);
      if (token !== loadToken) {
        return;
      }
      showSetNotes(key, activeId, set.notes);
      error = null;
    } catch (cause) {
      if (token !== loadToken) {
        return;
      }
      error = String(cause);
    } finally {
      if (token === loadToken) {
        loading = false;
      }
    }
  }

  /** Переключение активного набора книги. */
  async function selectSet(nextSetId: string) {
    const key = bookKeyOf();
    if (!key || nextSetId === setId) {
      return;
    }
    // Выбор вкладки меняется синхронно, до чтения заметок: иначе фоновый
    // `load` с прежним выбором вкладки успевал перетереть только что
    // выбранный набор, пока `getSet` ещё не ответил.
    if (tabSetOf() !== nextSetId) {
      onTabSet(nextSetId);
    }
    const token = ++loadToken;
    const cached = loadedNotesSets[nextSetId];
    if (cached !== undefined) {
      showSetNotes(key, nextSetId, cached, true);
      error = null;
      loading = false;
      return;
    }
    setId = nextSetId;
    loading = true;
    try {
      const set = await getSet(nextSetId);
      if (token !== loadToken) {
        return;
      }
      showSetNotes(key, nextSetId, set.notes, true);
      error = null;
    } catch (cause) {
      if (token !== loadToken) {
        return;
      }
      error = String(cause);
    } finally {
      if (token === loadToken) {
        loading = false;
      }
    }
  }

  /** Создание набора книги с непустым именем; он становится активным и пустым. */
  async function createSetForActiveBook(name: string) {
    const key = bookKeyOf();
    const trimmed = name.trim();
    if (!key || !trimmed) {
      return;
    }
    try {
      const set = await createSet(key, trimmed, bookTitleOf());
      // Пользователь мог переключить книгу, пока набор создавался: результат
      // принадлежит прежней книге и в текущей панели показываться не должен.
      if (bookKeyOf() !== key) {
        return;
      }
      // Новый набор — самый свежий запрос: фоновое событие `notes:changed`
      // не должно перетереть показанный пустой набор прежним активным.
      loadToken += 1;
      sets = await listSets(key);
      if (bookKeyOf() !== key) {
        return;
      }
      showSetNotes(key, set.id, set.notes, true);
      error = null;
      loading = false;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Переименование набора книги. */
  async function renameSetForActiveBook(nextSetId: string, name: string) {
    const key = bookKeyOf();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    try {
      await renameSet(nextSetId, trimmed);
      if (key && bookKeyOf() === key) {
        const loaded = await listSets(key);
        if (bookKeyOf() === key) {
          sets = loaded;
        }
      }
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Удаление набора книги; активным становится оставшийся набор. */
  async function removeSetForActiveBook(removeId: string) {
    const key = bookKeyOf();
    if (!key) {
      return;
    }
    try {
      await deleteSet(removeId);
      // Список и активный набор пересчитываются только для той же книги:
      // ответ по прежней книге не должен подменять текущую панель.
      if (bookKeyOf() !== key) {
        return;
      }
      loadToken += 1;
      const remaining = { ...loadedNotesSets };
      delete remaining[removeId];
      loadedNotesSets = remaining;
      const remembered = activeSetByBook[key] === removeId ? null : (activeSetByBook[key] ?? null);
      const loaded = await listSets(key);
      if (bookKeyOf() !== key) {
        return;
      }
      const activeId = resolveActiveSetId(loaded, remembered);
      sets = loaded;
      if (!activeId) {
        setId = null;
        notes = [];
        const cleared = { ...activeSetByBook };
        delete cleared[key];
        activeSetByBook = cleared;
        error = null;
        return;
      }
      const active = remaining[activeId];
      if (active !== undefined) {
        showSetNotes(key, activeId, active, true);
        error = null;
        return;
      }
      notes = (await getSet(activeId)).notes;
      if (bookKeyOf() !== key) {
        return;
      }
      showSetNotes(key, activeId, notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Набор, к которому относится действие: выбранный вкладкой, иначе показанный.
   *
   * Вкладка главнее книги: у двух вкладок одной книги разные наборы, и заметка
   * должна попасть в набор той вкладки, где её поставили.
   */
  function currentSetId(key: string): string | null {
    return tabSetOf() ?? activeSetByBook[key] ?? setId;
  }

  /** Получение активного набора книги, при отсутствии — его создание. */
  async function ensureActiveSet(key: string): Promise<string | null> {
    let activeId = currentSetId(key);
    if (!activeId) {
      const set = await createSet(key, defaultSetName(), bookTitleOf());
      activeId = set.id;
      sets = await listSets(key);
    }
    return activeId;
  }

  /** Добавление заметки-цитаты, созданной выделением в книге, в активный набор. */
  async function addQuoteFromSelection(anchor: QuoteAnchor, color: NoteColor) {
    const key = bookKeyOf();
    if (!key) {
      return;
    }
    try {
      let activeId = currentSetId(key);
      if (!activeId) {
        const set = await createSet(key, defaultSetName(), bookTitleOf());
        activeId = set.id;
        sets = await listSets(key);
      }
      const updated = await addQuote(
        key,
        anchor,
        {
          id: activeId,
          bookKey: key,
          bookTitle: bookTitleOf(),
          name: '',
          createdAtMillis: 0,
          notes,
        },
        color,
      );
      showSetNotes(key, activeId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Добавление текстовой карточки в точке книги в активный набор. */
  async function addTextNoteAtPoint(anchor: QuoteAnchor, text: string, color: NoteColor) {
    const key = bookKeyOf();
    const activeId = key ? await ensureActiveSet(key) : null;
    if (!key || !activeId) {
      return;
    }
    try {
      const updated = await addTextNote(key, activeId, anchor, text, color);
      showSetNotes(key, activeId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Добавление заметки-фигуры, нарисованной в книге, в активный набор. */
  async function addShapeFromDrawing(
    anchor: QuoteAnchor,
    shape: ShapeKind,
    geometry: string,
    color: NoteColor,
  ) {
    const key = bookKeyOf();
    const activeId = key ? await ensureActiveSet(key) : null;
    if (!key || !activeId) {
      return;
    }
    try {
      const updated = await addShapeNote(key, activeId, anchor, shape, geometry, color);
      showSetNotes(key, activeId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Идентификатор активного набора книги, к которому относится заметка. */
  function activeSetForNote(): { key: string; setId: string } | null {
    const key = bookKeyOf();
    if (!key) {
      return null;
    }
    const activeId = currentSetId(key);
    return activeId ? { key, setId: activeId } : null;
  }

  /** Смена цвета подсветки существующей заметки. */
  async function recolor(noteId: string, color: NoteColor) {
    const active = activeSetForNote();
    if (!active) {
      return;
    }
    try {
      const updated = await changeNoteColor(active.key, active.setId, noteId, color);
      showSetNotes(active.key, active.setId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Изменение названия и комментария существующей заметки. */
  async function editDetails(noteId: string, details: { title: string; comment: string }) {
    const active = activeSetForNote();
    if (!active) {
      return;
    }
    try {
      const updated = await updateNoteDetails(active.key, active.setId, noteId, details);
      showSetNotes(active.key, active.setId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Изменение текста и цвета текстовой карточки из её контекстного меню.
   *
   * Правка доступна прямо на странице: текст и цвет идут одним патчем, а
   * обновлённые заметки немедленно отражаются на карточке в книге и в списке.
   */
  async function editText(noteId: string, text: string, color: NoteColor) {
    const active = activeSetForNote();
    if (!active) {
      return;
    }
    try {
      const updated = await updateNoteText(active.key, active.setId, noteId, { text, color });
      showSetNotes(active.key, active.setId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Перемещение заметки на странице или сдвиг границ её цитаты. */
  async function place(noteId: string, anchor: QuoteAnchor, geometry?: string) {
    const active = activeSetForNote();
    if (!active) {
      return;
    }
    try {
      const updated = await updateNotePlacement(active.key, active.setId, noteId, {
        anchor: JSON.stringify(anchor),
        quote: anchor.quote,
        chapter: String(anchor.chapter),
        percent: anchor.percent,
        geometry,
      });
      showSetNotes(active.key, active.setId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Удаление заметки-цитаты. */
  async function remove(noteId: string) {
    const active = activeSetForNote();
    if (!active) {
      return;
    }
    try {
      const updated = await deleteNote(active.key, active.setId, noteId);
      showSetNotes(active.key, active.setId, updated.notes, true);
      error = null;
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Поиск заметки в активном наборе по идентификатору. */
  function findNote(noteId: string): Note | undefined {
    return notes.find((candidate) => candidate.id === noteId);
  }

  /** Загрузка заметок при смене книги или выбранного набора активной вкладки.
   *
   * Набор принадлежит вкладке: у двух вкладок одной книги он разный, поэтому
   * эффект следит и за книгой, и за выбором вкладки. Без этого переключение на
   * соседнюю вкладку той же книги оставляло заметки прежней.
   *
   * Состояние прежней книги сбрасывается внутри самой загрузки, поэтому панель
   * не показывает наборы и заметки прошлой книги даже до ответа хранилища.
   */
  $effect(() => {
    const key = bookKeyOf();
    const tabSet = tabSetOf();
    if (!key) {
      resetForBook(null);
      return;
    }
    // Кеш заметок живёт по книге; выбор вкладки читается из него же.
    void tabSet;
    void load();
  });

  /** Перечитывание заметок при внешнем изменении хранилища. */
  $effect(() => {
    const marker = revision;
    if (marker === 0) {
      return;
    }
    // Внешнее изменение могло затронуть любой набор: кеш заметок книги
    // сбрасывается, чтобы панель показала актуальное состояние.
    loadedNotesSets = {};
    void load();
  });

  /** Отметка внешнего изменения заметок для перечитывания. */
  function markChanged() {
    revision += 1;
  }

  /** Запоминание активного набора книги до загрузки её заметок.
   *
   * Используется при переходе из реестра заметок: набор становится активным для
   * книги ещё до появления вкладки, поэтому `load` выберет именно его. Если
   * книга уже открыта и показан другой набор, выбор применяется сразу — иначе
   * переход к заметке ждал бы смены набора, которой не будет.
   */
  function rememberActiveSet(key: string, setId: string) {
    activeSetByBook = { ...activeSetByBook, [key]: setId };
    void setActiveSet(key, setId).catch((cause) => {
      error = String(cause);
    });
    if (bookKeyOf() === key) {
      void selectSet(setId);
    }
  }

  return {
    /** Заметки набора активной книги. */
    get notes() {
      return notes;
    },
    /** Элементы списка заметок для панели. */
    get items() {
      return items;
    },
    /** Наборы заметок книги. */
    get sets() {
      return sets;
    },
    /** Идентификатор активного набора. */
    get setId() {
      return setId;
    },
    /** Идёт ли загрузка. */
    get loading() {
      return loading;
    },
    /** Ошибка операций заметок. */
    get error() {
      return error;
    },
    load,
    selectSet,
    createSet: createSetForActiveBook,
    renameSet: renameSetForActiveBook,
    removeSet: removeSetForActiveBook,
    addQuote: addQuoteFromSelection,
    addTextNote: addTextNoteAtPoint,
    addShape: addShapeFromDrawing,
    recolor,
    editDetails,
    editText,
    place,
    remove,
    findNote,
    markChanged,
    rememberActiveSet,
  };
}
