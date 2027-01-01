
export const SEARCH_LIMIT = 500;

export interface SearchPreviewPiece {
    text: string;
    match: boolean;
}

export type SearchPreview = SearchPreviewPiece[];

export interface SearchHit {
    chapter: number;
    start: number;
    end: number;
    preview: SearchPreview;
}

export interface SearchResult {
    hits: SearchHit[];
    truncated: boolean;
}

const PREVIEW_RADIUS = 60;

export interface SearchOptions {
    caseSensitive?: boolean;
    wholeWord?: boolean;
}

interface NormalizedText {
    text: string;
    offsets: number[];
}

interface NormalizedChapter extends NormalizedText {
    raw: string;
    caseSensitive: boolean;
}

const normalizedChapters = new WeakMap<Element, NormalizedChapter>();

function normalizeWithOffsets(raw: string, caseSensitive = false): NormalizedText {
    let text = '';
    const offsets: number[] = [];
    let pendingSpace = false;
    for (let index = 0; index < raw.length; index += 1) {
        const character = raw[index];
        if (/\s/.test(character)) {
            pendingSpace = text.length > 0;
            continue;
        }
        if (pendingSpace) {
            text += ' ';
            offsets.push(index);
            pendingSpace = false;
        }
        const mapped = caseSensitive ? character : character.toLowerCase();
        for (let shift = 0; shift < mapped.length; shift += 1) {
            text += mapped[shift];
            offsets.push(index);
        }
    }
    return { text, offsets };
}

function normalizedChapter(chapter: Element, raw: string, caseSensitive = false): NormalizedChapter {
    const cached = normalizedChapters.get(chapter);
    if (cached && cached.raw === raw && cached.caseSensitive === caseSensitive) {
        return cached;
    }
    const value: NormalizedChapter = {
        raw,
        caseSensitive,
        ...normalizeWithOffsets(raw, caseSensitive),
    };
    normalizedChapters.set(chapter, value);
    return value;
}

export function normalizeQuery(query: string, caseSensitive = false): string {
    return normalizeWithOffsets(query, caseSensitive).text;
}

export function isWordBoundary(text: string, start: number, end: number): boolean {
    const isWord = (value: string | undefined): boolean =>
        value !== undefined && /[\p{L}\p{N}_]/u.test(value);
    return !isWord(text[start - 1]) && !isWord(text[end]);
}

function readablePreview(text: string): string {
    return text
        .replace(/\s+/g, ' ')
        .replace(/([a-zа-яё0-9.,;:!?)»])([A-ZА-ЯЁ])/gu, '$1 $2');
}

function previewOf(raw: string, start: number, end: number): SearchPreview {
    const from = Math.max(0, start - PREVIEW_RADIUS);
    const to = Math.min(raw.length, end + PREVIEW_RADIUS);
    const pieces: SearchPreview = [];
    const before = readablePreview(raw.slice(from, start));
    if (before.trim()) {
        pieces.push({ text: `${from > 0 ? '…' : ''}${before}`, match: false });
    }
    pieces.push({ text: raw.slice(start, end), match: true });
    const after = readablePreview(raw.slice(end, to));
    if (after.trim()) {
        pieces.push({ text: `${after}${to < raw.length ? '…' : ''}`, match: false });
    }
    return pieces;
}

function occurrences(text: string, needle: string, wholeWord = false): number[] {
    const found: number[] = [];
    if (!needle) {
        return found;
    }
    let from = 0;
    for (;;) {
        const at = text.indexOf(needle, from);
        if (at < 0) {
            return found;
        }
        if (!wholeWord || isWordBoundary(text, at, at + needle.length)) {
            found.push(at);
        }
        from = at + Math.max(1, needle.length);
    }
}

function hitsOfNormalized(
    normalized: NormalizedText,
    raw: string,
    needle: string,
    chapter: number,
    limit: number,
    wholeWord = false,
): { hits: SearchHit[]; truncated: boolean } {
    const hits: SearchHit[] = [];
    if (!needle || limit <= 0) {
        return { hits, truncated: false };
    }
    const { text, offsets } = normalized;
    let truncated = false;
    for (const at of occurrences(text, needle, wholeWord)) {
        if (hits.length >= limit) {
            truncated = true;
            break;
        }
        const start = offsets[at] ?? 0;
        const last = offsets[Math.min(at + needle.length - 1, offsets.length - 1)] ?? start;
        const end = last + 1;
        hits.push({ chapter, start, end, preview: previewOf(raw, start, end) });
    }
    return { hits, truncated };
}

export function searchChapterText(
    raw: string,
    query: string,
    chapter: number,
    limit: number = SEARCH_LIMIT,
    options: SearchOptions = {},
): { hits: SearchHit[]; truncated: boolean } {
    const needle = normalizeQuery(query, options.caseSensitive === true);
    if (!needle || limit <= 0) {
        return { hits: [], truncated: false };
    }
    return hitsOfNormalized(
        normalizeWithOffsets(raw, options.caseSensitive === true),
        raw,
        needle,
        chapter,
        limit,
        options.wholeWord === true,
    );
}

export function searchBook(
    chapters: Element[],
    query: string,
    textOf: (chapter: Element) => string | null,
    limit: number = SEARCH_LIMIT,
    options: SearchOptions = {},
): SearchResult {
    const caseSensitive = options.caseSensitive === true;
    const wholeWord = options.wholeWord === true;
    const needle = normalizeQuery(query, caseSensitive);
    const hits: SearchHit[] = [];
    let truncated = false;
    if (!needle) {
        return { hits, truncated };
    }
    for (const chapter of chapters) {
        if (hits.length >= limit) {
            truncated = true;
            break;
        }
        const raw = textOf(chapter);
        if (!raw) {
            continue;
        }
        const index = Number((chapter as HTMLElement).dataset.chapter ?? '0');
        const result = hitsOfNormalized(
            normalizedChapter(chapter, raw, caseSensitive),
            raw,
            needle,
            Number.isFinite(index) ? index : 0,
            limit - hits.length,
            wholeWord,
        );
        hits.push(...result.hits);
        truncated = truncated || result.truncated;
    }
    return { hits, truncated };
}
