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

export type NotesController = ReturnType<typeof createNotesController>;

type BookKeyGetter = () => string | null;

type AllowedTypesGetter = () => readonly NoteType[];

type BookTitleGetter = () => string;

type TabSetGetter = () => string | null;

type TabSetHandler = (setId: string | null) => void;

type SetShownHandler = (setId: string) => void;

export function createNotesController(
  bookKeyOf: BookKeyGetter,
  allowedTypesOf: AllowedTypesGetter,
  bookTitleOf: BookTitleGetter,
  onSetShown: SetShownHandler = () => {},
  tabSetOf: TabSetGetter = () => null,
  onTabSet: TabSetHandler = () => {},
) {
  let notes: Note[] = $state([]);

  let loading = $state(false);

  let sets: NoteSetSummary[] = $state([]);

  let setId: string | null = $state(null);

  let error = $state<string | null>(null);

  let revision = $state(0);

  let activeSetByBook: Record<string, string> = {};

  let loadedNotesSets: Record<string, Note[]> = {};

  let loadedNotesBook: string | null = null;

  let loadToken = 0;

  const items = $derived(noteList(notes.filter((note) => allowedTypesOf().includes(note.type))));

  function showSetNotes(key: string | null, nextSetId: string, value: Note[], explicit = false) {
    setId = nextSetId;
    notes = value;
    loadedNotesSets = { ...loadedNotesSets, [nextSetId]: value };
    if (explicit && tabSetOf() !== nextSetId) {
      onTabSet(nextSetId);
    }
    if (key) {
      void setActiveSet(key, nextSetId).catch((cause) => {
        error = String(cause);
      });
    }
    if (key && bookKeyOf() === key) {
      onSetShown(nextSetId);
    }
  }

  function resetForBook(key: string | null) {
    loadedNotesBook = key;
    loadedNotesSets = {};
    sets = [];
    notes = [];
    setId = null;
    loading = false;
    loadToken += 1;
  }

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

  async function selectSet(nextSetId: string) {
    const key = bookKeyOf();
    if (!key || nextSetId === setId) {
      return;
    }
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

  async function createSetForActiveBook(name: string) {
    const key = bookKeyOf();
    const trimmed = name.trim();
    if (!key || !trimmed) {
      return;
    }
    try {
      const set = await createSet(key, trimmed, bookTitleOf());
      if (bookKeyOf() !== key) {
        return;
      }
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

  async function removeSetForActiveBook(removeId: string) {
    const key = bookKeyOf();
    if (!key) {
      return;
    }
    try {
      await deleteSet(removeId);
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

  function currentSetId(key: string): string | null {
    return tabSetOf() ?? activeSetByBook[key] ?? setId;
  }

  async function ensureActiveSet(key: string): Promise<string | null> {
    let activeId = currentSetId(key);
    if (!activeId) {
      const set = await createSet(key, defaultSetName(), bookTitleOf());
      activeId = set.id;
      sets = await listSets(key);
    }
    return activeId;
  }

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

  function activeSetForNote(): { key: string; setId: string } | null {
    const key = bookKeyOf();
    if (!key) {
      return null;
    }
    const activeId = currentSetId(key);
    return activeId ? { key, setId: activeId } : null;
  }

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

  function findNote(noteId: string): Note | undefined {
    return notes.find((candidate) => candidate.id === noteId);
  }

  $effect(() => {
    const key = bookKeyOf();
    const tabSet = tabSetOf();
    if (!key) {
      resetForBook(null);
      return;
    }
    void tabSet;
    void load();
  });

  $effect(() => {
    const marker = revision;
    if (marker === 0) {
      return;
    }
    loadedNotesSets = {};
    void load();
  });

  function markChanged() {
    revision += 1;
  }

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
    get notes() {
      return notes;
    },
    get items() {
      return items;
    },
    get sets() {
      return sets;
    },
    get setId() {
      return setId;
    },
    get loading() {
      return loading;
    },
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
