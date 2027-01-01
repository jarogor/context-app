
export function clearNoteMarks(root: ParentNode, selector: string): void {
    const touched = new Set<Node>();
    for (const mark of Array.from(root.querySelectorAll(selector))) {
        const parent = mark.parentNode;
        if (!parent) {
            continue;
        }
        while (mark.firstChild) {
            parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        touched.add(parent);
    }
    for (const parent of touched) {
        parent.normalize();
    }
}

export function highlightTextRange(
    root: Node,
    start: number,
    end: number,
    className: string,
    noteId: string,
    color = 'yellow',
): boolean {
    const document = root.ownerDocument;
    if (!document || end <= start) {
        return false;
    }
    const parts: Array<{ node: Text; from: number; to: number }> = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let position = 0;
    let node = walker.nextNode();
    while (node) {
        const text = node as Text;
        const length = text.nodeValue?.length ?? 0;
        const nodeStart = position;
        const nodeEnd = position + length;
        position = nodeEnd;
        const from = Math.max(start, nodeStart);
        const to = Math.min(end, nodeEnd);
        if (from < to) {
            parts.push({ node: text, from: from - nodeStart, to: to - nodeStart });
        }
        node = walker.nextNode();
    }
    for (const part of parts) {
        const range = document.createRange();
        range.setStart(part.node, part.from);
        range.setEnd(part.node, part.to);
        const mark = document.createElement('mark');
        mark.className = className;
        mark.dataset.noteId = noteId;
        mark.dataset.color = color;
        range.surroundContents(mark);
        fitMarkToLineHeight(mark);
    }
    return parts.length > 0;
}

function fitMarkToLineHeight(mark: HTMLElement): void {
    const view = mark.ownerDocument.defaultView;
    const parent = mark.parentElement;
    const style = view && parent ? view.getComputedStyle(parent) : null;
    const lineHeight = style ? Number.parseFloat(style.lineHeight) : Number.NaN;
    const fontSize = style ? Number.parseFloat(style.fontSize) : Number.NaN;
    const rect = mark.getClientRects()[0];
    if (
        !style ||
        !Number.isFinite(lineHeight) ||
        !Number.isFinite(fontSize) ||
        fontSize <= 0 ||
        !rect ||
        rect.height <= 0
    ) {
        return;
    }
    const overlap = 0.25;
    const base = (lineHeight - rect.height) / 2 / fontSize;
    if (base > 0) {
        const padding = base + overlap / fontSize;
        mark.style.paddingTop = `${padding}em`;
        mark.style.paddingBottom = `${padding}em`;
    }
}
