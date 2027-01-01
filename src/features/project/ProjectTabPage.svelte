<script lang="ts">
  import { onMount } from 'svelte';
  import ReaderPage, { type FooterSnapshot } from '../reader/ReaderPage.svelte';
  import type { Note, NoteColor, NoteTool, ShapeKind } from '../notes/notes';
  import type { QuoteAnchor } from '../reader/reader/anchor';
  import type { SearchOptions } from '../reader/search-state';
  import type { FilePropertiesSnapshot } from '../reader/file-properties';
  import type { FileAnnotation, FileBookmark, FileChapter } from '../reader/file-properties';
  import type { ReaderFontId, ReaderThemeId } from '@context/ui';

  export interface TabReader {
    goto: (note: Note) => void;
    footerSnapshot: () => FooterSnapshot;
    changeFooterZoom: (direction: 1 | -1) => void;
    setFooterZoom: (value: number) => void;
    stepFooterPage: (delta: number) => void;
    gotoFooterPage: (page: number) => void;
    toggleFooterSearch: () => void;
    openFooterSearch: () => void;
    closeFooterSearch: () => void;
    setFooterSearchQuery: (query: string) => void;
    setFooterSearchOptions: (options: SearchOptions) => void;
    runFooterSearch: (query: string, options: SearchOptions) => void;
    goToSearchHit: (index: number) => void;
    stepFooterSearch: (delta: 1 | -1) => void;
    goToChapter: (chapter: FileChapter) => void;
    goToFilePage: (page: number) => void;
    goToBookmark: (bookmark: FileBookmark) => void;
    requestThumbs: (pages: number[], width: number) => void;
    analyzeAnnotations: () => void;
    stopAnnotations: () => void;
    toggleAnnotation: (annotation: FileAnnotation, shown: boolean) => void;
    showOnlyAnnotation: (annotation: FileAnnotation) => void;
    regenerateThumbs: () => void;
  }

  interface Props {
    tabId: string;
    path: string;
    title: string;
    zoom: number;
    position: number;
    notes: Note[];
    tool?: NoteTool;
    readerTheme?: ReaderThemeId;
    readerFont?: ReaderFontId;
    onFooter?: (snapshot: FooterSnapshot) => void;
    active: boolean;
    visible: boolean;
    panel?: 'books' | 'notes' | 'properties' | 'search' | null;
    onReader?: (tabId: string, reader: TabReader | null) => void;
    onStateChange?: (state: { zoom: number; position: number }) => void;
    onQuote?: (anchor: QuoteAnchor, color: NoteColor) => void;
    onTextNote?: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    onEditNoteText?: (noteId: string, text: string, color: NoteColor) => void;
    onShape?: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    onNoteClick?: (noteId: string) => void;
    onAnnotationClick?: (annotationId: string) => void;
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    onRepoint?: () => void;
    onProperties?: (snapshot: FilePropertiesSnapshot) => void;
    onPress?: () => void;
  }

  let {
    tabId,
    path,
    title,
    zoom,
    position,
    notes,
    tool,
    readerTheme,
    readerFont,
    onFooter,
    active,
    visible,
    panel = null,
    onReader,
    onStateChange,
    onQuote,
    onTextNote,
    onEditNoteText,
    onShape,
    onNoteClick,
    onAnnotationClick,
    onPlaceNote,
    onRepoint,
    onProperties,
    onPress,
  }: Props = $props();

  let reader: TabReader | undefined = $state();

  onMount(() => {
    onReader?.(tabId, reader ?? null);
    return () => onReader?.(tabId, null);
  });
</script>

<ReaderPage
  bind:this={reader}
  {path}
  {title}
  initialZoom={zoom}
  initialPosition={position}
  {notes}
  {tool}
  {readerTheme}
  {readerFont}
  visible={visible && active}
  onScreen={visible}
  {panel}
  {onStateChange}
  {onFooter}
  {onQuote}
  {onTextNote}
  {onEditNoteText}
  {onShape}
  {onNoteClick}
  {onAnnotationClick}
  {onPlaceNote}
  {onRepoint}
  {onProperties}
  {onPress}
/>
