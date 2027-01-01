export interface FileBookmark {
  title: string;
  page: number | null;
  children: FileBookmark[];
}

export type FileAnnotationKind =
  'highlight' | 'underline' | 'squiggly' | 'strikeout' | 'note' | 'freetext';

export interface FileAnnotationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FileAnnotation {
  id: string;
  kind: FileAnnotationKind;
  page: number;
  rects: FileAnnotationRect[];
  quote: string;
  comment: string;
  author: string;
  color: string;
  modified: string;
}

export interface FileAnnotationBatch {
  reset: boolean;
  done: boolean;
  annotations: FileAnnotation[];
  processed: number;
  total: number | null;
  error: string;
}

export interface FileChapter {
  index: number;
  title: string;
}

export interface FilePropertiesSnapshot {
  format: string;
  flowing: boolean;
  chapters: FileChapter[];
  bookmarks: FileBookmark[];
  pageCount: number | null;
  thumbnails: boolean;
  annotationsSupported: boolean;
  annotations: FileAnnotation[];
  thumbs: Record<number, string>;
  annotationsDone: boolean;
  annotationsError: string;
  annotationsProcessed: number;
  annotationsTotal: number | null;
  bookmarksSupported: boolean;
  annotationsCached: boolean;
  shownAnnotations: string[];
  thumbsEpoch: number;
}

export type PropertiesTabId = 'contents' | 'bookmarks' | 'pages' | 'annotations';

export function emptyProperties(format = ''): FilePropertiesSnapshot {
  return {
    format,
    flowing: false,
    chapters: [],
    bookmarks: [],
    pageCount: null,
    thumbnails: false,
    annotationsSupported: false,
    annotations: [],
    thumbs: {},
    annotationsDone: false,
    annotationsError: '',
    annotationsProcessed: 0,
    annotationsTotal: null,
    bookmarksSupported: false,
    annotationsCached: false,
    shownAnnotations: [],
    thumbsEpoch: 0,
  };
}

function optionalCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : null;
}

function normalizeBookmark(value: unknown): FileBookmark | null {
  const record = (value ?? {}) as {
    title?: unknown;
    page?: unknown;
    children?: unknown;
  };
  const page = optionalCount(record.page);
  const children = Array.isArray(record.children)
    ? record.children
        .map((child) => normalizeBookmark(child))
        .filter((child): child is FileBookmark => child !== null)
    : [];
  const title = String(record.title ?? '').trim();
  if (!title && page === null && children.length === 0) {
    return null;
  }
  return { title, page: page && page > 0 ? page : null, children };
}

export function normalizeBookmarks(value: unknown): FileBookmark[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => normalizeBookmark(item))
    .filter((item): item is FileBookmark => item !== null);
}

const ANNOTATION_KINDS: readonly string[] = [
  'highlight',
  'underline',
  'squiggly',
  'strikeout',
  'note',
  'freetext',
];

function normalizeRect(value: unknown): FileAnnotationRect | null {
  const record = (value ?? {}) as Record<string, unknown>;
  const x = Number(record.x);
  const y = Number(record.y);
  const width = Number(record.width);
  const height = Number(record.height);
  if (![x, y, width, height].every((number) => Number.isFinite(number))) {
    return null;
  }
  if (width <= 0 || height <= 0) {
    return null;
  }
  return {
    x: Math.max(0, Math.min(1, x)),
    y: Math.max(0, Math.min(1, y)),
    width: Math.min(1, width),
    height: Math.min(1, height),
  };
}

function normalizeAnnotation(value: unknown): FileAnnotation | null {
  const record = (value ?? {}) as Record<string, unknown>;
  const id = String(record.id ?? '').trim();
  const kind = String(record.kind ?? '').trim();
  const page = optionalCount(record.page);
  if (!id || !ANNOTATION_KINDS.includes(kind) || page === null || page < 1) {
    return null;
  }
  const rects = Array.isArray(record.rects)
    ? record.rects
        .map((rect) => normalizeRect(rect))
        .filter((rect): rect is FileAnnotationRect => rect !== null)
    : [];
  return {
    id,
    kind: kind as FileAnnotationKind,
    page,
    rects,
    quote: String(record.quote ?? ''),
    comment: String(record.comment ?? ''),
    author: String(record.author ?? ''),
    color: String(record.color ?? ''),
    modified: String(record.modified ?? ''),
  };
}

export function annotationHint(text: string, limit = 180): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= limit) {
    return flat;
  }
  const cut = flat.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  const short = space > limit * 0.6 ? cut.slice(0, space) : cut;
  return short.replace(/[\s,;:.—-]+$/, '') + '…';
}

export function parseFileAnnotationBatch(value: unknown): FileAnnotationBatch {
  const record = (value ?? {}) as Record<string, unknown>;
  const annotations = Array.isArray(record.annotations)
    ? record.annotations
        .map((item) => normalizeAnnotation(item))
        .filter((item): item is FileAnnotation => item !== null)
    : [];
  return {
    reset: record.reset === true,
    done: record.done === true,
    annotations,
    processed: Math.max(0, optionalCount(record.processed) ?? 0),
    total: optionalCount(record.total),
    error: String(record.error ?? ''),
  };
}

export function mergeFileAnnotations(
  current: FileAnnotation[],
  batch: FileAnnotationBatch,
): FileAnnotation[] {
  const base = batch.reset ? [] : current;
  const seen = new Set(base.map((annotation) => annotation.id));
  const result = [...base];
  for (const annotation of batch.annotations) {
    if (seen.has(annotation.id)) {
      continue;
    }
    seen.add(annotation.id);
    result.push(annotation);
  }
  return result;
}

export function propertyTabs(snapshot: FilePropertiesSnapshot): PropertiesTabId[] {
  const tabs: PropertiesTabId[] = [];
  if (snapshot.chapters.length > 0) {
    tabs.push('contents');
  }
  if (!snapshot.flowing && snapshot.bookmarksSupported) {
    tabs.push('bookmarks');
  }
  if (snapshot.thumbnails && (snapshot.pageCount ?? 0) > 0) {
    tabs.push('pages');
  }
  if (snapshot.annotationsSupported) {
    tabs.push('annotations');
  }
  return tabs;
}
