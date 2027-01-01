
export const ANCHOR_VERSION = 1;

export type AnchorKind = 'text' | 'page' | 'point';

export interface AnchorRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface QuoteAnchor {
    v: number;
    kind: AnchorKind;
    chapter: number;
    start: number;
    end: number;
    quote: string;
    percent: number;
    page: number | null;
    rects?: AnchorRect[];
    x?: number;
    y?: number;
}

export function createAnchor(value: Partial<QuoteAnchor>): QuoteAnchor {
    const kind: AnchorKind =
        value.kind === 'page' ? 'page' : value.kind === 'point' ? 'point' : 'text';
    const anchor: QuoteAnchor = {
        v: ANCHOR_VERSION,
        kind,
        chapter: Number.isFinite(value.chapter) ? Number(value.chapter) : 0,
        start: Number.isFinite(value.start) ? Math.max(0, Number(value.start)) : 0,
        end: Number.isFinite(value.end) ? Math.max(0, Number(value.end)) : 0,
        quote: String(value.quote ?? ''),
        percent: Number.isFinite(value.percent) ? Number(value.percent) : 0,
        page: Number.isFinite(value.page) ? Number(value.page) : null,
    };
    if (kind === 'page') {
        anchor.rects = normalizeRects(value.rects);
    }
    if (kind === 'point') {
        anchor.x = Number.isFinite(value.x) ? Number(value.x) : 0;
        anchor.y = Number.isFinite(value.y) ? Number(value.y) : 0;
    }
    return anchor;
}

export function createPageAnchor(value: Partial<QuoteAnchor>): QuoteAnchor {
    return createAnchor({ ...value, kind: 'page', chapter: 0, start: 0, end: 0 });
}

export function createPointAnchor(value: Partial<QuoteAnchor>): QuoteAnchor {
    return createAnchor({ ...value, kind: 'point', start: 0, end: 0 });
}

export function isPageAnchor(anchor: QuoteAnchor): boolean {
    return anchor.kind === 'page';
}

export function isPointAnchor(anchor: QuoteAnchor): boolean {
    return anchor.kind === 'point';
}

function normalizeRects(value: unknown): AnchorRect[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const rects: AnchorRect[] = [];
    for (const item of value) {
        const record = (item ?? {}) as Record<string, unknown>;
        const x = Number(record.x);
        const y = Number(record.y);
        const width = Number(record.width);
        const height = Number(record.height);
        if (![x, y, width, height].every((number) => Number.isFinite(number))) {
            continue;
        }
        rects.push({ x, y, width: Math.max(0, width), height: Math.max(0, height) });
    }
    return rects;
}

export function serializeAnchor(anchor: QuoteAnchor): string {
    return JSON.stringify(anchor);
}

export function parseAnchor(value: string | null | undefined): QuoteAnchor | null {
    if (!value) {
        return null;
    }
    try {
        const parsed = JSON.parse(value) as Partial<QuoteAnchor>;
        if (typeof parsed !== 'object' || parsed === null) {
            return null;
        }
        const isPage = parsed.kind === 'page';
        const isPoint = parsed.kind === 'point';
        if (isPoint && (typeof parsed.x !== 'number' || typeof parsed.y !== 'number')) {
            return null;
        }
        if (
            !isPage &&
            !isPoint &&
            (typeof parsed.chapter !== 'number' || typeof parsed.start !== 'number')
        ) {
            return null;
        }
        return createAnchor(parsed);
    } catch {
        return null;
    }
}

function offsetWithin(document: Document, root: Node, node: Node, offset: number): number {
    const range = document.createRange();
    range.setStart(root, 0);
    range.setEnd(node, offset);
    return range.toString().length;
}

export interface SelectionOffsets {
    start: number;
    end: number;
}

export function offsetsFromRange(root: Node, range: Range): SelectionOffsets | null {
    const document = root.ownerDocument;
    if (!document || !root.contains(range.startContainer) || !root.contains(range.endContainer)) {
        return null;
    }
    const start = offsetWithin(document, root, range.startContainer, range.startOffset);
    const end = offsetWithin(document, root, range.endContainer, range.endOffset);
    if (end <= start) {
        return null;
    }
    return { start, end };
}

export interface ResolvedAnchor {
    range: Range;
    start: number;
    end: number;
    byText: boolean;
}

interface ChapterText {
    raw: string;
    length: number;
}

const chapterTextCache = new WeakMap<Element, ChapterText>();

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function quotePattern(quote: string): RegExp | null {
    const tokens = quote
        .trim()
        .split(/\s+/)
        .filter((token) => token.length > 0)
        .map(escapeRegExp);
    if (tokens.length === 0) {
        return null;
    }
    return new RegExp(tokens.join('\\s+'));
}

export function chapterTextOf(root: Element): string | null {
    return chapterText(root)?.raw ?? null;
}

function chapterText(root: Element): ChapterText | null {
    const document = root.ownerDocument;
    if (!document) {
        return null;
    }
    const length = root.textContent?.length ?? 0;
    const cached = chapterTextCache.get(root);
    if (cached && cached.length === length) {
        return cached;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts: string[] = [];
    let node = walker.nextNode();
    while (node) {
        parts.push(node.nodeValue ?? '');
        node = walker.nextNode();
    }
    const raw = parts.join('');
    const value: ChapterText = { raw, length: raw.length };
    chapterTextCache.set(root, value);
    return value;
}

function normalizeText(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

function rangeFromQuote(root: Element, quote: string): ResolvedAnchor | null {
    const pattern = quotePattern(quote);
    if (!pattern) {
        return null;
    }
    const text = chapterText(root);
    if (!text) {
        return null;
    }
    const match = pattern.exec(text.raw);
    if (!match || match[0].length === 0) {
        return null;
    }
    const start = match.index;
    const end = start + match[0].length;
    const range = rangeFromOffsets(root, start, end);
    if (!range) {
        return null;
    }
    return { range, start, end, byText: true };
}

export function resolveAnchorRange(root: Element, anchor: QuoteAnchor): ResolvedAnchor | null {
    if (anchor.kind !== 'text') {
        return null;
    }
    const exact = rangeFromOffsets(root, anchor.start, anchor.end);
    const needle = normalizeText(anchor.quote);
    if (exact && !exact.collapsed) {
        const text = normalizeText(exact.toString());
        if (
            text.length > 0 &&
            (text === needle || text.startsWith(needle) || needle.startsWith(text))
        ) {
            return { range: exact, start: anchor.start, end: anchor.end, byText: false };
        }
    }
    return rangeFromQuote(root, anchor.quote);
}

export function rangeFromOffsets(root: Node, start: number, end: number): Range | null {
    const document = root.ownerDocument;
    if (!document) {
        return null;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let position = 0;
    let startNode: Node | null = null;
    let startOffset = 0;
    let endNode: Node | null = null;
    let endOffset = 0;
    let node = walker.nextNode();
    while (node) {
        const length = node.nodeValue?.length ?? 0;
        if (!startNode && start <= position + length) {
            startNode = node;
            startOffset = start - position;
        }
        if (end <= position + length) {
            endNode = node;
            endOffset = end - position;
            break;
        }
        position += length;
        node = walker.nextNode();
    }
    if (!startNode || !endNode) {
        return null;
    }
    try {
        const range = document.createRange();
        range.setStart(startNode, startOffset);
        range.setEnd(endNode, endOffset);
        return range;
    } catch {
        return null;
    }
}
