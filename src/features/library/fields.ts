import type { MessageKey } from '@context/i18n';
import type { Book } from './library';

export type SortValue = string | number | null;

export type SortField = 'title' | 'author' | 'published' | 'added' | 'size' | 'format';

export type SortDirection = 'asc' | 'desc';

export interface SortFieldInfo {
  id: SortField;
  labelKey: MessageKey;
  defaultDirection: SortDirection;
  value: (book: Book) => SortValue;
}

function firstAuthor(book: Book): SortValue {
  return book.authors[0]?.name.trim() || null;
}

export function bookFormat(book: Book): string {
  const file = book.files.find((entry) => entry.kind === 'book' && entry.format);
  return file?.format ?? '';
}

export const SORT_FIELDS: SortFieldInfo[] = [
  {
    id: 'title',
    labelKey: 'app.library.sort.title',
    defaultDirection: 'asc',
    value: (book) => book.title.trim() || null,
  },
  {
    id: 'author',
    labelKey: 'app.library.sort.author',
    defaultDirection: 'asc',
    value: firstAuthor,
  },
  {
    id: 'published',
    labelKey: 'app.library.sort.published',
    defaultDirection: 'desc',
    value: (book) => book.published?.trim() || null,
  },
  {
    id: 'added',
    labelKey: 'app.library.sort.added',
    defaultDirection: 'desc',
    value: (book) => book.addedAtMillis ?? null,
  },
  {
    id: 'size',
    labelKey: 'app.library.sort.size',
    defaultDirection: 'desc',
    value: (book) => book.size ?? null,
  },
  {
    id: 'format',
    labelKey: 'app.library.sort.format',
    defaultDirection: 'asc',
    value: (book) => bookFormat(book).toUpperCase() || null,
  },
];

export function sortField(id: SortField): SortFieldInfo {
  return SORT_FIELDS.find((field) => field.id === id) ?? SORT_FIELDS[0];
}

function isMissing(value: SortValue): boolean {
  return value === null || value === '';
}

function compareValues(left: SortValue, right: SortValue, locale: string): number {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return String(left).localeCompare(String(right), locale);
}

export function sortBooks<T extends Book>(
  books: T[],
  field: SortField,
  direction: SortDirection,
  locale: string,
): T[] {
  const info = sortField(field);
  const factor = direction === 'asc' ? 1 : -1;
  return [...books].sort((left, right) => {
    const leftValue = info.value(left);
    const rightValue = info.value(right);
    const leftMissing = isMissing(leftValue);
    const rightMissing = isMissing(rightValue);
    if (leftMissing !== rightMissing) {
      return leftMissing ? 1 : -1;
    }
    if (leftMissing && rightMissing) {
      return left.title.localeCompare(right.title, locale);
    }
    const result = compareValues(leftValue, rightValue, locale) * factor;
    return result !== 0 ? result : left.title.localeCompare(right.title, locale);
  });
}

export type FacetId = 'authors' | 'formats' | 'languages' | 'tags';

export interface BookFilters {
  authors: string[];
  formats: string[];
  languages: string[];
  tags: string[];
  withoutCover: boolean;
}

export const FACET_IDS: FacetId[] = ['authors', 'formats', 'languages', 'tags'];

export const FACET_LABELS: Record<FacetId, MessageKey> = {
  authors: 'app.library.facet.authors',
  formats: 'app.library.facet.formats',
  languages: 'app.library.facet.languages',
  tags: 'app.library.facet.tags',
};

export function emptyFilters(): BookFilters {
  return { authors: [], formats: [], languages: [], tags: [], withoutCover: false };
}

export function activeFilterCount(filters: BookFilters): number {
  const facets = FACET_IDS.reduce((count, id) => count + (filters[id].length > 0 ? 1 : 0), 0);
  return facets + (filters.withoutCover ? 1 : 0);
}

function facetValues(book: Book, id: FacetId): string[] {
  switch (id) {
    case 'authors':
      return book.authors.map((author) => author.name.trim()).filter(Boolean);
    case 'formats':
      return book.files
        .filter((file) => file.kind === 'book')
        .map((file) => file.format.toLowerCase())
        .filter(Boolean);
    case 'languages':
      return book.language?.trim() ? [book.language.trim()] : [];
    case 'tags':
      return book.tags.map((tag) => tag.name.trim()).filter(Boolean);
  }
}

export function filterBooks<T extends Book>(books: T[], filters: BookFilters): T[] {
  return books.filter((book) => {
    if (filters.withoutCover && book.hasCover === true) {
      return false;
    }
    return FACET_IDS.every((id) => {
      const selected = filters[id];
      if (selected.length === 0) {
        return true;
      }
      const values = facetValues(book, id);
      return values.some((value) => selected.includes(value));
    });
  });
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
}

export function bookFacets(books: Book[], locale: string): Record<FacetId, FacetValue[]> {
  const result: Record<FacetId, FacetValue[]> = {
    authors: [],
    formats: [],
    languages: [],
    tags: [],
  };
  for (const id of FACET_IDS) {
    const counts = new Map<string, number>();
    for (const book of books) {
      for (const value of new Set(facetValues(book, id))) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    result[id] = [...counts.entries()]
      .map(([value, count]) => ({
        value,
        label: id === 'formats' ? value.toUpperCase() : value,
        count,
      }))
      .sort((left, right) => left.label.localeCompare(right.label, locale));
  }
  return result;
}

export function toggleFacet(filters: BookFilters, id: FacetId, value: string): BookFilters {
  const selected = filters[id];
  const next = selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
  return { ...filters, [id]: next };
}

export function withWithoutCover(filters: BookFilters, withoutCover: boolean): BookFilters {
  return { ...filters, withoutCover };
}
