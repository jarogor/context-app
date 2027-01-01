
import { viewerText } from './locale';
import { anchorTarget, parseBookLink } from './book-link';

export const FB2_NOTES_CLASS = 'fb2-notes';

export const FOOTNOTE_BACK_CLASS = 'context-footnote-back';

export const FOOTNOTE_SOURCE_ATTR = 'data-context-noteref';

export interface BookFootnote {
    anchor: string;
    target: HTMLElement;
}

function isFootnoteSource(element: Element): boolean {
    if (element.classList.contains('fb2-note')) {
        return true;
    }
    if (element.hasAttribute(FOOTNOTE_SOURCE_ATTR)) {
        return true;
    }
    const type = element.getAttribute('epub:type') ?? '';
    if (/(^|\s)noteref(\s|$)/.test(type)) {
        return true;
    }
    return element.getAttribute('role') === 'doc-noteref';
}

function isFootnoteHref(href: string): boolean {
    const file = href.split('#')[0] ?? '';
    if (!file) {
        return false;
    }
    return /(^|[\\/_.-])(notes?|footnotes?|endnotes?)([\\/_.-]|$)/i.test(file);
}

function isFootnoteGroup(element: Element): boolean {
    if (element.classList.contains(FB2_NOTES_CLASS)) {
        return true;
    }
    const type = element.getAttribute('epub:type') ?? '';
    if (/(^|\s)(footnotes|endnotes)(\s|$)/.test(type)) {
        return true;
    }
    const role = element.getAttribute('role') ?? '';
    return role === 'doc-footnotes' || role === 'doc-endnotes';
}

function isFootnoteElement(element: Element): boolean {
    if (isFootnoteGroup(element)) {
        return false;
    }
    const type = element.getAttribute('epub:type') ?? '';
    if (/(^|\s)(footnote|endnote)(\s|$)/.test(type)) {
        return true;
    }
    const role = element.getAttribute('role') ?? '';
    if (role === 'doc-footnote' || role === 'doc-endnote') {
        return true;
    }
    return /(^|[\s_-])(footnote|endnote)([\s_-]|$)/i.test(
        typeof element.className === 'string' ? element.className : '',
    );
}

function footnoteBlock(target: HTMLElement): HTMLElement | null {
    let current: HTMLElement | null = target;
    let group: HTMLElement | null = null;
    while (current) {
        if (isFootnoteElement(current)) {
            return current;
        }
        if (isFootnoteGroup(current)) {
            group = current;
            break;
        }
        current = current.parentElement;
    }
    if (!group) {
        return null;
    }
    let identified: HTMLElement | null = target;
    while (identified && identified !== group) {
        if (identified.id) {
            return identified;
        }
        identified = identified.parentElement;
    }
    let top: HTMLElement | null = target;
    while (top?.parentElement && top.parentElement !== group) {
        top = top.parentElement;
    }
    return top === group ? null : top;
}

function identifiedAncestor(target: HTMLElement): HTMLElement {
    let current: HTMLElement | null = target;
    while (current) {
        if (current.id) {
            return current;
        }
        current = current.parentElement;
    }
    return target;
}

const BLOCK_SELECTOR = 'p,li,dd,dt,blockquote,aside,section,article,div,td,th,figure';

function noteUnit(raw: HTMLElement): HTMLElement {
    const tag = raw.tagName;
    const inline = ['A', 'SPAN', 'SUP', 'SUB', 'EM', 'STRONG', 'I', 'B', 'SMALL'].includes(tag);
    if (!inline) {
        return raw;
    }
    const block = raw.closest(BLOCK_SELECTOR) as HTMLElement | null;
    if (block && block.tagName !== 'BODY') {
        return block;
    }
    return raw;
}

function innerLinks(element: Element): HTMLAnchorElement[] {
    return Array.from(element.querySelectorAll('a[href]')) as HTMLAnchorElement[];
}

function isReturnPair(link: HTMLAnchorElement, target: HTMLElement, doc: Document): boolean {
    const scope = identifiedAncestor(target);
    for (const candidate of innerLinks(scope)) {
        if (candidate === link) {
            continue;
        }
        const parsed = parseBookLink(candidate.getAttribute('href'));
        if (parsed.kind !== 'anchor' || !parsed.anchor) {
            continue;
        }
        const goal = anchorTarget(doc, parsed.anchor);
        if (goal && (goal === link || goal.contains(link) || link.contains(goal))) {
            return true;
        }
    }
    return false;
}

function isFootnoteAnchor(anchor: string): boolean {
    return /^(n|fn|fnt|note|footnote|endnote|fnref|noteref)[-_.]?\d+$/i.test(anchor.trim());
}

function isNumericMarker(link: Element): boolean {
    const text = (link.textContent ?? '').trim();
    return /^\[?\d{1,3}\]?$/.test(text);
}

export function bookFootnote(link: Element, doc: Document): BookFootnote | null {
    const href = link.getAttribute('href') ?? '';
    const parsed = parseBookLink(href);
    if (parsed.kind !== 'anchor' || !parsed.anchor) {
        return null;
    }
    if (footnoteBlock(link as HTMLElement)) {
        return null;
    }
    const raw = anchorTarget(doc, parsed.anchor);
    if (!raw) {
        return null;
    }
    if (link.compareDocumentPosition(raw) & Node.DOCUMENT_POSITION_PRECEDING) {
        return null;
    }
    const unit = noteUnit(raw);
    const block = footnoteBlock(unit) ?? footnoteBlock(raw);
    if (block) {
        return { anchor: parsed.anchor, target: noteUnit(block) };
    }
    if (isFootnoteSource(link) || isFootnoteHref(href)) {
        return { anchor: parsed.anchor, target: unit };
    }
    if (isReturnPair(link as HTMLAnchorElement, unit, doc)) {
        return { anchor: parsed.anchor, target: unit };
    }
    if (isFootnoteAnchor(parsed.anchor) && isNumericMarker(link)) {
        return { anchor: parsed.anchor, target: unit };
    }
    return null;
}

const DROPPED_TAGS = new Set([
    'script',
    'style',
    'link',
    'iframe',
    'object',
    'embed',
    'form',
    'input',
    'button',
    'textarea',
    'select',
]);

function isSafeImageSource(value: string): boolean {
    return /^data:image\//i.test(value.trim());
}

function sanitize(clone: Element): void {
    for (const element of Array.from(clone.querySelectorAll('*'))) {
        if (element.classList.contains(FOOTNOTE_BACK_CLASS)) {
            element.remove();
            continue;
        }
        if (DROPPED_TAGS.has(element.tagName.toLowerCase())) {
            element.remove();
            continue;
        }
        for (const attribute of Array.from(element.attributes)) {
            const name = attribute.name.toLowerCase();
            if (name === 'href') {
                element.removeAttribute(attribute.name);
                continue;
            }
            if (
                name.startsWith('on') ||
                ((name === 'src' || name === 'srcset') && !isSafeImageSource(attribute.value))
            ) {
                element.removeAttribute(attribute.name);
            }
        }
    }
}

export function footnoteContentHtml(target: HTMLElement): string {
    const clone = target.cloneNode(true) as HTMLElement;
    sanitize(clone);
    return clone.innerHTML;
}

function backLink(doc: Document, sourceId: string): HTMLAnchorElement {
    const link = doc.createElement('a');
    link.className = FOOTNOTE_BACK_CLASS;
    link.setAttribute('href', `#${sourceId}`);
    link.setAttribute('title', viewerText('footnoteBack'));
    link.textContent = '↩';
    return link;
}

function sourceId(doc: Document, link: HTMLAnchorElement, anchor: string): string {
    if (link.id) {
        return link.id;
    }
    const base = `context-noteref-${anchor}`;
    let id = base;
    let index = 1;
    while (doc.getElementById(id)) {
        index += 1;
        id = `${base}-${index}`;
    }
    link.id = id;
    link.setAttribute(FOOTNOTE_SOURCE_ATTR, '');
    return id;
}

function hasOwnReturn(target: HTMLElement, doc: Document): boolean {
    for (const element of innerLinks(target)) {
        const parsed = parseBookLink(element.getAttribute('href'));
        if (parsed.kind !== 'anchor' || !parsed.anchor) {
            continue;
        }
        const goal = anchorTarget(doc, parsed.anchor);
        if (goal && !goal.closest(`.${FB2_NOTES_CLASS}`) && !isFootnoteElement(goal)) {
            return true;
        }
    }
    return false;
}

export function installFootnoteReturns(doc: Document): number {
    const seen = new Set<HTMLElement>();
    let count = 0;
    for (const link of Array.from(doc.querySelectorAll('a[href]')) as HTMLAnchorElement[]) {
        if (link.classList.contains(FOOTNOTE_BACK_CLASS)) {
            continue;
        }
        const footnote = bookFootnote(link, doc);
        if (!footnote || seen.has(footnote.target)) {
            continue;
        }
        seen.add(footnote.target);
        if (footnote.target.querySelector(`.${FOOTNOTE_BACK_CLASS}`)) {
            continue;
        }
        if (hasOwnReturn(footnote.target, doc)) {
            continue;
        }
        footnote.target.append(backLink(doc, sourceId(doc, link, footnote.anchor)));
        count += 1;
    }
    return count;
}
