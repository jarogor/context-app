<script lang="ts">
  import { currentLocale } from '@context/i18n';
  import { t } from '@context/i18n';
  import { onMount, untrack } from 'svelte';
  import {
    loadProjectBundle,
    openBookFile,
    openBookLink,
    readBookContent,
    readProjectBook,
    encodeText,
  } from './reader';
  import { buildViewerDocument } from './viewer-bundle';
  import type { Note, NoteColor, NoteTool, ShapeKind } from '../notes/notes';
  import { DEFAULT_NOTE_TOOL } from '../notes/notes';
  import type { QuoteAnchor } from './reader/anchor';
  import type {
  FileAnnotation,
  FileAnnotationBatch,
  FileBookmark,
  FileChapter,
} from './file-properties';
  import type { ProjectThumbnail } from './project-protocol';
  import {
    PROJECT_CHANNEL,
    buildReaderThemeMessage,
    isProjectMessage,
    parseViewerMessage,
    type ProjectCapabilities,
    type ProjectNoteMenu,
    type ProjectFootnote,
    type ProjectSearchResult,
    type ProjectState,
  } from './project-protocol';
  import {
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    readerFontFamily,
    readerThemeTokens,
    solidNoteTones,
    type ReaderFontId,
    type ReaderThemeId,
  } from '@context/ui';
  import { viewerBindingsMessage, viewerCommand } from '../hotkeys/viewer-keys';
  import { hotkeys } from '../hotkeys';

  interface Props {
    pluginId: string;
    path: string;
    title: string;
    zoom: number;
    initialPosition?: number;
    notes?: Note[];
    tool?: NoteTool;
    readerTheme?: ReaderThemeId;
    readerFont?: ReaderFontId;
    visible?: boolean;
    onCapabilities?: (capabilities: ProjectCapabilities) => void;
    onState?: (state: ProjectState) => void;
    onProgress?: (value: number) => void;
    onLoadProgress?: (value: number | null) => void;
    onSelection?: (anchor: QuoteAnchor, position: { x: number; y: number }) => void;
    onSelectionCleared?: () => void;
    onTextPoint?: (anchor: QuoteAnchor, color: NoteColor, point: { x: number; y: number }) => void;
    onShape?: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    onNoteClick?: (noteId: string) => void;
    onAnnotationClick?: (annotationId: string) => void;
    onNoteMenu?: (menu: ProjectNoteMenu) => void;
    onNoteMenuClose?: () => void;
    onNoteEditEnd?: () => void;
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    onError?: (message: string) => void;
    onPress?: () => void;
    onSearch?: (result: ProjectSearchResult) => void;
    onHotkey?: (actionId: string) => void;
    onBookmarks?: (bookmarks: FileBookmark[]) => void;
    onThumbs?: (thumbnails: ProjectThumbnail[]) => void;
    onFileAnnotations?: (batch: FileAnnotationBatch) => void;
    shownAnnotations?: string[];
    fileAnnotations?: FileAnnotation[];
    onFootnote?: (footnote: ProjectFootnote | null) => void;
    onContents?: (chapters: FileChapter[]) => void;
    flowing?: boolean;
  }

  let {
    pluginId,
    path,
    title,
    zoom,
    initialPosition = 0,
    notes = [],
    tool = DEFAULT_NOTE_TOOL,
    readerTheme = DEFAULT_READER_THEME,
    readerFont = DEFAULT_READER_FONT,
    visible = true,
    onCapabilities,
    onState,
    onProgress,
    onLoadProgress,
    onSelection,
    onSelectionCleared,
    onTextPoint,
    onShape,
    onNoteClick,
    onAnnotationClick,
    onNoteMenu,
    onNoteMenuClose,
    onNoteEditEnd,
    onPlaceNote,
    onError,
    onPress,
    onSearch,
    onHotkey,
    onBookmarks,
    onThumbs,
    onFileAnnotations,
    shownAnnotations = [],
    fileAnnotations = [],
    onFootnote,
    onContents,
    flowing = false,
  }: Props = $props();

  const CHANNEL = PROJECT_CHANNEL;

  let html = $state('');
  let ready = $state(false);
  let bookSent = $state(false);
  let pendingBook: string | null = $state(null);
  let error = $state<string | null>(null);
  let pendingSearch = '';

  let pendingSearchOptions = { caseSensitive: false, wholeWord: false };
  let frame: HTMLIFrameElement | undefined = $state();
  const readerBackground = $derived(readerThemeTokens(readerTheme).background);

  function viewerPoint(x: number, y: number): { x: number; y: number } {
    const box = frame?.getBoundingClientRect();
    if (!box) {
      return { x, y };
    }
    return { x: box.left + x, y: box.top + y };
  }

  function post(message: object) {
    frame?.contentWindow?.postMessage({ channel: CHANNEL, ...message }, '*');
  }

  function sendBookWhenReady() {
    if (!ready) {
      return;
    }
    if (!bookSent) {
      if (pendingBook === null) {
        return;
      }
      bookSent = true;
      const data = pendingBook;
      pendingBook = null;
      post({
        type: 'open',
        data,
        title,
        position: untrack(() => initialPosition),
        zoom,
      });
      sendNotes(true);
      sendAnnotations();
      return;
    }
  }

  async function loadBook() {
    try {
      const data = flowing
        ? encodeText(
            JSON.stringify(
              await readBookContent(path, (value) => onLoadProgress?.(value)),
            ),
          )
        : await readProjectBook(path, undefined, (value) => onLoadProgress?.(value));
      onLoadProgress?.(null);
      pendingBook = data;
      sendBookWhenReady();
    } catch (e) {
      onLoadProgress?.(null);
      error = String(e);
      onError?.(error);
    }
  }
  let sentNotes = '';

  function sendNotes(force = false) {
    if (!ready) {
      return;
    }
    const value = notes.map((note) => ({
      id: note.id,
      type: note.type,
      anchor: note.anchor,
      quote: note.quote,
      color: note.color,
      page: note.page,
      text: note.text,
      shape: note.shape,
      geometry: note.geometry,
    }));
    const encoded = JSON.stringify(value);
    if (!force && encoded === sentNotes) {
      return;
    }
    sentNotes = encoded;
    post({ type: 'notes', value });
  }

  function sendTool() {
    if (!ready) {
      return;
    }
    post({ type: 'tool', value: { type: tool.type, shape: tool.shape, color: tool.color } });
  }

  function sendLocale() {
    if (!ready) {
      return;
    }
    post({ type: 'reader-locale', value: currentLocale() });
  }

  function sendReaderTheme() {
    if (!ready) {
      return;
    }
    const theme = buildReaderThemeMessage(readerTheme);
    const solid = solidNoteTones(theme.value.notes, theme.value.tokens.background);
    post({
      ...theme,
      value: {
        ...theme.value,
        solid,
        font: readerFontFamily(readerFont),
        fontId: readerFont,
      },
    });
  }

  function sendBindings() {
    if (!ready) {
      return;
    }
    post(viewerBindingsMessage(hotkeys.viewerBindings()));
  }

  function handleMessage(event: MessageEvent) {
    if (!isProjectMessage(event, frame?.contentWindow)) {
      return;
    }
    const message = parseViewerMessage(event.data, tool);
    if (!message) {
      return;
    }
    switch (message.type) {
      case 'ready':
        ready = true;
        sendReaderTheme();
        sendLocale();
        sendTool();
        sendBindings();
        sendAnnotations();
        sendBookWhenReady();
        if (pendingSearch) {
          post({
            type: 'search',
            value: { query: pendingSearch, ...pendingSearchOptions },
          });
        }
        break;
      case 'press':
        onPress?.();
        break;
      case 'capabilities':
        onCapabilities?.(message.value);
        break;
      case 'state':
        onState?.(message.value);
        break;
      case 'progress':
        onProgress?.(message.value);
        break;
      case 'selection':
        onSelection?.(message.anchor, { x: message.x, y: message.y });
        break;
      case 'selection-cleared':
        onSelectionCleared?.();
        break;
      case 'text-point':
        onTextPoint?.(message.anchor, message.color, viewerPoint(message.x, message.y));
        break;
      case 'shape':
        onShape?.(message.anchor, message.shape, message.geometry, message.color);
        break;
      case 'note-click':
        onNoteClick?.(message.noteId);
        break;
      case 'annotation-click':
        onAnnotationClick?.(message.annotationId);
        break;
      case 'note-menu':
        onNoteMenu?.(message.value);
        break;
      case 'note-menu-close':
        onNoteMenuClose?.();
        break;
      case 'note-edit-end':
        onNoteEditEnd?.();
        break;
      case 'place-note':
        onPlaceNote?.(message.noteId, message.anchor, message.geometry);
        break;
      case 'footnote':
        onFootnote?.(message.value);
        break;
      case 'footnote-close':
        onFootnote?.(null);
        break;
      case 'contents':
        onContents?.(message.value);
        break;
      case 'error':
        error = message.message;
        onError?.(error);
        break;
      case 'open-external':
        void openBookFile(path);
        break;
      case 'open-link':
        void openBookLink(message.href).catch(() => undefined);
        break;
      case 'search':
        onSearch?.(message.value);
        break;
      case 'hotkey':
        onHotkey?.(message.actionId);
        break;
      case 'bookmarks':
        onBookmarks?.(message.value);
        break;
      case 'thumbs':
        onThumbs?.(message.value);
        break;
      case 'file-annotations':
        onFileAnnotations?.(message.value);
        break;
    }
  }

  onMount(() => {
    void loadBook();
    void loadProjectBundle(pluginId)
      .then(({ entry, files }) => {
        html = buildViewerDocument(entry, files);
      })
      .catch((e) => {
        error = String(e);
        onError?.(error);
      });
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  });

  $effect(() => {
    const value = zoom;
    if (ready) {
      post({ type: 'zoom', value });
    }
  });

  $effect(() => {
    void notes;
    if (!visible) {
      return;
    }
    sendNotes();
  });

  $effect(() => {
    void tool.type;
    void tool.shape;
    void tool.color;
    sendTool();
  });

  const activeFont = $derived(readerFontFamily(readerFont));

  $effect(() => {
    void readerTheme;
    void activeFont;
    if (!visible) {
      return;
    }
    sendReaderTheme();
  });

  $effect(() => {
    void currentLocale();
    sendLocale();
  });

  $effect(() => {
    if (visible && ready) {
      sendBookWhenReady();
    }
  });

  export function closeFootnote() {
    if (!ready) {
      return;
    }
    post({ type: 'footnote-close' });
  }

  export function clearSelection() {
    if (!ready) {
      return;
    }
    post({ type: 'clear-selection' });
  }

  export function gotoPage(page: number) {
    post({ type: 'goto', value: { page } });
  }

  export function gotoChapter(index: number) {
    post({ type: 'goto', value: { chapter: index } });
  }

  export function gotoAnchor(anchor: string, noteId = '') {
    post({ type: 'goto', value: { anchor, noteId } });
  }

  export function noteMenuAction(noteId: string, action: 'move' | 'resize' | 'cancel') {
    post({ type: 'note-menu-action', value: { noteId, action } });
  }

  export function search(query: string, options?: { caseSensitive?: boolean; wholeWord?: boolean }) {
    pendingSearch = query;
    pendingSearchOptions = {
      caseSensitive: options?.caseSensitive === true,
      wholeWord: options?.wholeWord === true,
    };
    if (!ready) {
      return;
    }
    post({ type: 'search', value: { query, ...pendingSearchOptions } });
  }

  export function gotoSearchHit(index: number) {
    if (!ready) {
      return;
    }
    post({ type: 'search-goto', value: { index } });
  }

  export function stepSearch(delta: 1 | -1) {
    if (!ready) {
      return;
    }
    post({ type: 'search-step', value: { delta } });
  }

  export function requestThumbs(pages: number[], width: number) {
    if (!ready) {
      return;
    }
    post({ type: 'thumbs', value: { pages, width } });
  }

  export function analyzeAnnotations() {
    if (!ready) {
      return;
    }
    post({ type: 'annotate' });
  }

  export function stopAnnotations() {
    if (!ready) {
      return;
    }
    post({ type: 'annotate-stop' });
  }

  export function resetThumbs() {
    if (!ready) {
      return;
    }
    post({ type: 'thumbs-reset' });
  }

  function sendAnnotations() {
    if (!ready) {
      return;
    }
    const plain = fileAnnotations.map((annotation) => ({
      id: annotation.id,
      kind: annotation.kind,
      page: annotation.page,
      rects: annotation.rects.map((rect) => ({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      })),
      quote: annotation.quote,
      comment: annotation.comment,
      author: annotation.author,
      color: annotation.color,
      modified: annotation.modified,
    }));
    post({
      type: 'show-annotations',
      value: { ids: [...shownAnnotations], annotations: plain },
    });
  }

  $effect(() => {
    void shownAnnotations;
    void fileAnnotations;
    if (ready) {
      sendAnnotations();
    }
  });

  export function sendCommand(id: string) {
    if (!ready) {
      return;
    }
    post(viewerCommand(id));
  }</script>

<div class="h-full w-full" data-testid="project-content">
  {#if error}
    <div class="mx-auto max-w-[35rem] p-6 text-center">
      <p class="text-error" data-testid="project-error">{error}</p>
    </div>
  {:else}
    <iframe
      bind:this={frame}
      class="h-full w-full border-0"
      style="background: {readerBackground}"
      title={t('app.reader.content')}
      sandbox="allow-scripts"
      srcdoc={html}
    ></iframe>
  {/if}
</div>
