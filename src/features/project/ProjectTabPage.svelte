<script lang="ts">
  import { onMount } from 'svelte';
  import ReaderPage, { type FooterSnapshot } from '../reader/ReaderPage.svelte';
  import type { Note, NoteColor, NoteTool, ShapeKind } from '../notes/notes';
  import type { QuoteAnchor } from '../reader/reader/anchor';
  import type { SearchOptions } from '../reader/search-state';
  import type { FilePropertiesSnapshot } from '../reader/file-properties';
  import type { FileAnnotation, FileBookmark, FileChapter } from '../reader/file-properties';
  import type { PaletteId, ReaderFontId, ReaderThemeId } from '@context/ui';

  /** Читалка вкладки для перехода к заметке и управления нижней панелью. */
  export interface TabReader {
    /** Переход к месту заметки в книге. */
    goto: (note: Note) => void;
    /** Снимок состояния нижней панели чтения. */
    footerSnapshot: () => FooterSnapshot;
    /** Изменение масштаба на один шаг шкалы: `1` — увеличение, `-1` — уменьшение. */
    changeFooterZoom: (direction: 1 | -1) => void;
    /** Установка масштаба значением. */
    setFooterZoom: (value: number) => void;
    /** Переход к соседней странице из строки книги. */
    stepFooterPage: (delta: number) => void;
    /** Переход к заданному номеру страницы из строки книги. */
    gotoFooterPage: (page: number) => void;
    /** Переключение панели поиска по книге. */
    toggleFooterSearch: () => void;
    /** Открытие поиска по книге. */
    openFooterSearch: () => void;
    /** Закрытие поиска по книге. */
    closeFooterSearch: () => void;
    /** Изменение запроса поиска. */
    setFooterSearchQuery: (query: string) => void;
    /** Изменение строгости поиска. */
    setFooterSearchOptions: (options: SearchOptions) => void;
    /** Немедленный поиск запроса с заданной строгостью. */
    runFooterSearch: (query: string, options: SearchOptions) => void;
    /** Переход к вхождению поиска по номеру. */
    goToSearchHit: (index: number) => void;
    /** Переход к соседнему вхождению поиска. */
    stepFooterSearch: (delta: 1 | -1) => void;
    /** Переход к главе текучей книги из панели содержания. */
    goToChapter: (chapter: FileChapter) => void;
    /** Переход к странице из панели свойств файла. */
    goToFilePage: (page: number) => void;
    /** Переход к закладке файла. */
    goToBookmark: (bookmark: FileBookmark) => void;
    /** Заказ миниатюр страниц у модуля рисования. */
    requestThumbs: (pages: number[], width: number) => void;
    /** Запуск анализа встроенных пометок файла. */
    analyzeAnnotations: () => void;
    /** Остановка анализа встроенных пометок файла. */
    stopAnnotations: () => void;
    /** Показ или снятие показа пометки на странице. */
    toggleAnnotation: (annotation: FileAnnotation, shown: boolean) => void;
    /** Показ только этой пометки: остальные снимаются. */
    showOnlyAnnotation: (annotation: FileAnnotation) => void;
    /** Перегенерация превью страниц. */
    regenerateThumbs: () => void;
  }

  interface Props {
    /** Идентификатор вкладки для адресации читалки. */
    tabId: string;
    /** Путь к файлу открытой книги. */
    path: string;
    /** Название открытой книги. */
    title: string;
    /** Начальный масштаб чтения в процентах. */
    zoom: number;
    /** Начальная позиция чтения в процентах. */
    position: number;
    /** Заметки книги для подсветки. */
    notes: Note[];
    /** Активный инструмент создания заметок. */
    tool?: NoteTool;
    /** Тема области чтения: общая настройка приложения. */
    readerTheme?: ReaderThemeId;
    /** Гарнитура книги: общая настройка приложения. */
    readerFont?: ReaderFontId;
    /** Палитра оформления: общий реестр дизайн-системы. */
    palette?: PaletteId;
    /** Снимок состояния нижней панели чтения для проекта. */
    onFooter?: (snapshot: FooterSnapshot) => void;
    /** Видима ли вкладка (активна и показана область). */
    active: boolean;
    /** Видима ли область проекта. */
    visible: boolean;
    /** Какая боковая панель области открыта: смена закрывает меню заметки. */
    panel?: 'books' | 'notes' | 'properties' | 'search' | null;
    /** Регистрация читалки вкладки в оболочке. */
    onReader?: (tabId: string, reader: TabReader | null) => void;
    /** Сообщение об изменении состояния чтения. */
    onStateChange?: (state: { zoom: number; position: number }) => void;
    /** Выделение пользователя, ставшее цитатой. */
    onQuote?: (anchor: QuoteAnchor, color: NoteColor) => void;
    /** Подтверждение текстовой карточки. */
    onTextNote?: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    /** Правка текста и цвета существующей текстовой карточки. */
    onEditNoteText?: (noteId: string, text: string, color: NoteColor) => void;
    /** Готовая заметка-фигура. */
    onShape?: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    /** Клик по подсветке заметки. */
    onNoteClick?: (noteId: string) => void;
    /** Клик по полосе встроенной пометки: открыть панель свойств на пометках. */
    onAnnotationClick?: (annotationId: string) => void;
    /** Перемещение заметки или сдвиг границ цитаты. */
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    /** Просьба указать файл недоступной книги. */
    onRepoint?: () => void;
    /** Снимок свойств открытого файла для панели проекта. */
    onProperties?: (snapshot: FilePropertiesSnapshot) => void;
    /** Нажатие в книге: неактивная вкладка области становится активной. */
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
    palette,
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

  /** Читалка вкладки после монтирования. */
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
  {palette}
  visible={visible && active}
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
