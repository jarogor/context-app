
export const SEARCH_CLASS = 'context-search-hit';
export const SEARCH_ACTIVE_CLASS = 'context-search-hit-active';

export function clearSearchHighlights(root: ParentNode): void {
    for (const mark of Array.from(root.querySelectorAll(`mark.${SEARCH_CLASS}`))) {
        const parent = mark.parentNode;
        if (!parent) {
            continue;
        }
        while (mark.firstChild) {
            parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
    }
}

interface TextNodeAt {
    node: Text;
    start: number;
    length: number;
}

function textNodes(root: Element): TextNodeAt[] {
    const document = root.ownerDocument;
    if (!document) {
        return [];
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: TextNodeAt[] = [];
    let position = 0;
    let node = walker.nextNode();
    while (node) {
        const text = node as Text;
        const length = text.nodeValue?.length ?? 0;
        nodes.push({ node: text, start: position, length });
        position += length;
        node = walker.nextNode();
    }
    return nodes;
}

function locate(
    nodes: TextNodeAt[],
    offset: number,
): { node: Text; offset: number } | null {
    if (nodes.length === 0) {
        return null;
    }
    let low = 0;
    let high = nodes.length - 1;
    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (nodes[middle].start <= offset) {
            low = middle;
        } else {
            high = middle - 1;
        }
    }
    const found = nodes[low];
    if (offset < found.start || offset > found.start + found.length) {
        return null;
    }
    return { node: found.node, offset: offset - found.start };
}

export function highlightSearchHits(
    root: Element,
    hits: Array<{ start: number; end: number }>,
    activeStart: number | null = null,
): boolean {
    const document = root.ownerDocument;
    if (!document || hits.length === 0) {
        return false;
    }
    const nodes = textNodes(root);
    if (nodes.length === 0) {
        return false;
    }
    const fragments = new Map<Text, Array<{ from: number; to: number; start: number }>>();
    for (const hit of hits) {
        const first = locate(nodes, hit.start);
        const last = locate(nodes, hit.end);
        if (!first || !last) {
            continue;
        }
        const from = first.node;
        const to = last.node;
        if (from === to) {
            pushFragment(fragments, from, first.offset, last.offset, hit.start);
            continue;
        }
        let reached = false;
        for (const node of nodes) {
            if (node.node === from) {
                reached = true;
                pushFragment(fragments, node.node, first.offset, node.length, hit.start);
                continue;
            }
            if (!reached) {
                continue;
            }
            if (node.node === to) {
                pushFragment(fragments, node.node, 0, last.offset, hit.start);
                break;
            }
            pushFragment(fragments, node.node, 0, node.length, hit.start);
        }
    }
    let marked = false;
    for (const [node, spans] of fragments) {
        const text = node.nodeValue ?? '';
        const ordered = [...spans]
            .filter((span) => span.to > span.from)
            .sort((first, second) => first.from - second.from);
        if (ordered.length === 0) {
            continue;
        }
        const replacement = document.createDocumentFragment();
        let position = 0;
        for (const span of ordered) {
            const from = Math.max(position, Math.min(span.from, text.length));
            const to = Math.max(from, Math.min(span.to, text.length));
            if (from > position) {
                replacement.append(text.slice(position, from));
            }
            if (to > from) {
                const mark = document.createElement('mark');
                mark.dataset.start = String(span.start);
                mark.className =
                    span.start === activeStart
                        ? `${SEARCH_CLASS} ${SEARCH_ACTIVE_CLASS}`
                        : SEARCH_CLASS;
                mark.textContent = text.slice(from, to);
                replacement.append(mark);
                marked = true;
            }
            position = Math.max(position, to);
        }
        if (position < text.length) {
            replacement.append(text.slice(position));
        }
        node.replaceWith(replacement);
    }
    return marked;
}

function pushFragment(
    fragments: Map<Text, Array<{ from: number; to: number; start: number }>>,
    node: Text,
    from: number,
    to: number,
    start: number,
): void {
    const spans = fragments.get(node);
    if (spans) {
        spans.push({ from, to, start });
    } else {
        fragments.set(node, [{ from, to, start }]);
    }
}
