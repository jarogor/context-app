import { TEXT_LAYER_CLASS, elementOf } from './dom';
import { layerCaretAtPoint, lineEdgeCaretAtPoint, lineRangeAtPoint } from './carets';

const DOUBLE_PRESS_MILLIS = 500;
const PRESS_SLACK_PX = 5;
const DRAG_THRESHOLD_PX = 3;

interface Edge {
    node: Node;
    offset: number;
}

let anchorLayer: Element | null = null;

let anchorWord: Range | null = null;

let anchorCaret: { node: Text; offset: number } | null = null;

let anchorPress: { x: number; y: number } | null = null;

let anchorMoved = false;

let dragPoint: { x: number; y: number } | null = null;

let lastPress = { time: 0, x: 0, y: 0, count: 0 };

let clamping = false;

function layerAt(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) {
        return null;
    }
    return target.closest(`.${TEXT_LAYER_CLASS}`);
}

function wordAt(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) {
        return null;
    }
    return target.closest(`.${TEXT_LAYER_CLASS} span`);
}

export function layerEdges(layer: Element): { start: Edge; end: Edge } | null {
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    let first: Node | null = null;
    let last: Node | null = null;
    let node = walker.nextNode();
    while (node) {
        const text = node as Text;
        if (text.data.length > 0) {
            first = first || text;
            last = text;
        }
        node = walker.nextNode();
    }
    if (!first || !last) {
        return null;
    }
    return {
        start: { node: first, offset: 0 },
        end: { node: last, offset: (last as Text).data.length },
    };
}

export function clampRange(range: Range, layer: Element): Range | null {
    const inside = (node: Node): boolean =>
        node.nodeType === Node.TEXT_NODE && layer.contains(node);
    const startInside = inside(range.startContainer);
    const endInside = inside(range.endContainer);
    if (startInside && endInside) {
        return null;
    }
    const edges = layerEdges(layer);
    if (!edges) {
        return null;
    }
    const next = document.createRange();
    if (startInside) {
        next.setStart(range.startContainer, range.startOffset);
    } else {
        next.setStart(edges.start.node, edges.start.offset);
    }
    if (endInside) {
        next.setEnd(range.endContainer, range.endOffset);
    } else {
        next.setEnd(edges.end.node, edges.end.offset);
    }
    return next.collapsed ? null : next;
}

function clearSelection(): void {
    const selection = document.getSelection();
    if (!selection || selection.rangeCount === 0) {
        return;
    }
    clamping = true;
    try {
        selection.removeAllRanges();
    } finally {
        clamping = false;
    }
}

function pressCount(event: PointerEvent): number {
    const time = event.timeStamp || performance.now();
    const near =
        Math.abs(event.clientX - lastPress.x) <= PRESS_SLACK_PX &&
        Math.abs(event.clientY - lastPress.y) <= PRESS_SLACK_PX;
    const count = near && time - lastPress.time <= DOUBLE_PRESS_MILLIS ? lastPress.count + 1 : 1;
    lastPress = { time, x: event.clientX, y: event.clientY, count };
    return count;
}

function wordAtPoint(layer: Element, clientX: number, clientY: number): Range | null {
    const caretRangeFromPoint: ((x: number, y: number) => Range | null) | null =
        typeof document.caretRangeFromPoint === 'function'
            ? document.caretRangeFromPoint.bind(document)
            : typeof document.caretPositionFromPoint === 'function'
              ? (x: number, y: number) => {
                    const position = document.caretPositionFromPoint(x, y);
                    if (!position) {
                        return null;
                    }
                    const range = document.createRange();
                    range.setStart(position.offsetNode, position.offset);
                    range.setEnd(position.offsetNode, position.offset);
                    return range;
                }
              : null;
    const caret = caretRangeFromPoint ? caretRangeFromPoint(clientX, clientY) : null;
    const node = caret?.startContainer;
    if (!node || node.nodeType !== Node.TEXT_NODE || !layer.contains(node)) {
        return null;
    }
    const text = node as Text;
    const value = text.data;
    if (value.length === 0) {
        return null;
    }
    const isWordCharacter = (character: string): boolean => /[\p{L}\p{N}]/u.test(character);
    const wordRangeAt = (index: number): Range | null => {
        if (index < 0 || index >= value.length) {
            return null;
        }
        let start = index;
        let end = index + 1;
        while (start > 0 && isWordCharacter(value[start - 1])) {
            start -= 1;
        }
        while (end < value.length && isWordCharacter(value[end])) {
            end += 1;
        }
        if (!isWordCharacter(value[index]) || start === end) {
            return null;
        }
        const range = document.createRange();
        range.setStart(text, start);
        range.setEnd(text, end);
        return range;
    };
    return wordRangeAt(caret.startOffset) ?? wordRangeAt(caret.startOffset - 1);
}

export function blockNativeSelection(event: Event): void {
    event.preventDefault();
}

export function beginTextSelection(event: PointerEvent): void {
    const count = pressCount(event);
    endTextSelection();
    if (event.pointerType === 'touch' || event.button !== 0) {
        return;
    }
    const layer = layerAt(event.target);
    if (layer && wordAt(event.target)) {
        anchorLayer = layer;
        anchorPress = { x: event.clientX, y: event.clientY };
        if (event.pointerType !== 'touch') {
            event.preventDefault();
            window.focus();
            clearSelection();
        }
        if (count === 1) {
            anchorCaret = layerCaretAtPoint(layer, event.clientX, event.clientY);
        } else {
            const word = wordAtPoint(layer, event.clientX, event.clientY);
            if (word) {
                anchorWord = word;
            }
            if (count > 2) {
                const line = lineRangeAtPoint(layer, event.clientY);
                if (line) {
                    selectRange(line);
                }
            } else if (word) {
                selectRange(word);
            }
        }
        return;
    }
    event.preventDefault();
    clearSelection();
}

export function selectionInProgress(): boolean {
    return Boolean(anchorLayer && anchorMoved);
}

export function endTextSelection(): void {
    anchorLayer = null;
    anchorWord = null;
    anchorCaret = null;
    anchorPress = null;
    anchorMoved = false;
    dragPoint = null;
}

export function wordAnchoredRange(selection: Selection, anchor: Range): Range | null {
    const focusNode = selection.focusNode;
    if (!focusNode || !anchor.startContainer.isConnected) {
        return null;
    }
    const caret = document.createRange();
    try {
        caret.setStart(focusNode, selection.focusOffset);
    } catch (error) {
        return null;
    }
    const afterStart = caret.compareBoundaryPoints(Range.START_TO_START, anchor) >= 0;
    const beforeEnd = caret.compareBoundaryPoints(Range.END_TO_END, anchor) <= 0;
    if (afterStart && beforeEnd) {
        return anchor.cloneRange();
    }
    const range = document.createRange();
    try {
        if (afterStart) {
            range.setStart(anchor.startContainer, anchor.startOffset);
            range.setEnd(focusNode, selection.focusOffset);
        } else {
            range.setStart(focusNode, selection.focusOffset);
            range.setEnd(anchor.endContainer, anchor.endOffset);
        }
    } catch (error) {
        return null;
    }
    return range.collapsed ? null : range;
}

export function clampTextSelection(): void {
    if (clamping) {
        return;
    }
    if (!anchorLayer) {
        return;
    }
    const selection = document.getSelection();
    if (!selection) {
        return;
    }
    if (anchorWord && anchorMoved && dragPoint) {
        applyWordDrag(dragPoint.x, dragPoint.y);
        return;
    }
    if (anchorMoved && dragPoint) {
        applyFreeDrag(dragPoint.x, dragPoint.y);
        return;
    }
    if (selection.rangeCount === 0 || selection.isCollapsed) {
        return;
    }
    const clamped = clampRange(selection.getRangeAt(0), anchorLayer);
    if (!clamped) {
        return;
    }
    clamping = true;
    try {
        selection.removeAllRanges();
        selection.addRange(clamped);
    } finally {
        clamping = false;
    }
}

export function moveTextSelection(event: PointerEvent): void {
    if (!anchorPress || !anchorLayer) {
        return;
    }
    if (!anchorMoved) {
        const dx = Math.abs(event.clientX - anchorPress.x);
        const dy = Math.abs(event.clientY - anchorPress.y);
        if (dx <= DRAG_THRESHOLD_PX && dy <= DRAG_THRESHOLD_PX) {
            return;
        }
        anchorMoved = true;
    }
    dragPoint = { x: event.clientX, y: event.clientY };
    if (anchorWord) {
        applyWordDrag(event.clientX, event.clientY);
        return;
    }
    applyFreeDrag(event.clientX, event.clientY);
}

function applyFreeDrag(clientX: number, clientY: number): void {
    const anchor = anchorCaret;
    const layer = anchorLayer;
    if (!anchor || !layer) {
        return;
    }
    const caret = lineCaretAtPoint(layer, clientX, clientY, dragForward(anchor, clientY));
    if (!caret) {
        return;
    }
    applySelectionRange(anchor, caret);
}

function applyWordDrag(clientX: number, clientY: number): void {
    const anchor = anchorWord;
    const layer = anchorLayer;
    if (!anchor || !layer) {
        return;
    }
    const start = { node: anchor.startContainer as Text, offset: anchor.startOffset };
    const caret = lineCaretAtPoint(layer, clientX, clientY, dragForward(start, clientY));
    if (!caret || !layer.contains(caret.node)) {
        return;
    }
    const forward = caretAfter(caret, start, dragForward(start, clientY));
    const end = wordEdge(caret, start, forward);
    applySelectionRange(start, end, anchor.endContainer as Text, anchor.endOffset);
}

function caretAfter(
    caret: { node: Text; offset: number },
    anchor: { node: Text; offset: number },
    vertical: boolean,
): boolean {
    if (caret.node === anchor.node) {
        if (caret.offset !== anchor.offset) {
            return caret.offset > anchor.offset;
        }
        return vertical;
    }
    const range = document.createRange();
    try {
        range.setStart(anchor.node, anchor.offset);
        range.setEnd(caret.node, caret.offset);
        return range.startContainer !== caret.node || range.startOffset !== caret.offset;
    } catch (error) {
        return vertical;
    }
}

function wordEdge(
    caret: { node: Text; offset: number },
    anchor: { node: Text; offset: number },
    forward: boolean,
): { node: Text; offset: number } {
    const value = caret.node.data;
    const isWordCharacter = (character: string | undefined): boolean =>
        character !== undefined && /[\p{L}\p{N}]/u.test(character);
    let index = Math.max(0, Math.min(caret.offset, value.length));
    if (!isWordCharacter(value[index])) {
        if (isWordCharacter(value[index - 1])) {
            index -= 1;
        } else if (isWordCharacter(value[index + 1])) {
            index += 1;
        } else {
            return caret;
        }
    }
    let start = index;
    let end = index + 1;
    while (start > 0 && isWordCharacter(value[start - 1])) {
        start -= 1;
    }
    while (end < value.length && isWordCharacter(value[end])) {
        end += 1;
    }
    const wordStart = { node: caret.node, offset: start };
    const wordEnd = { node: caret.node, offset: end };
    const insideAnchor =
        anchor.node === caret.node && anchor.offset >= start && anchor.offset <= end;
    if (insideAnchor) {
        return anchor.offset <= index ? wordEnd : wordStart;
    }
    return forward ? wordEnd : wordStart;
}

function selectRange(range: Range): void {
    const selection = document.getSelection();
    if (!selection || range.collapsed) {
        return;
    }
    clamping = true;
    try {
        selection.removeAllRanges();
        selection.addRange(range);
    } finally {
        clamping = false;
    }
}

function applySelectionRange(
    anchor: { node: Text; offset: number },
    caret: { node: Text; offset: number },
    endNode?: Text,
    endOffset?: number,
): void {
    const selection = document.getSelection();
    if (!selection) {
        return;
    }
    const range = document.createRange();
    const caretRange = document.createRange();
    try {
        caretRange.setStart(caret.node, caret.offset);
        caretRange.setEnd(caret.node, caret.offset);
        const anchorRange = document.createRange();
        anchorRange.setStart(anchor.node, anchor.offset);
        anchorRange.setEnd(anchor.node, anchor.offset);
        if (caretRange.compareBoundaryPoints(Range.START_TO_START, anchorRange) >= 0) {
            range.setStart(anchor.node, anchor.offset);
            range.setEnd(caret.node, caret.offset);
        } else {
            range.setStart(caret.node, caret.offset);
            if (endNode && endOffset !== undefined) {
                range.setEnd(endNode, endOffset);
            } else {
                range.setEnd(anchor.node, anchor.offset);
            }
        }
    } catch (error) {
        return;
    }
    clamping = true;
    try {
        selection.removeAllRanges();
        selection.addRange(range);
    } finally {
        clamping = false;
    }
}

function dragForward(anchor: { node: Text; offset: number }, clientY: number): boolean {
    const bounds = elementOf(anchor.node)?.getBoundingClientRect();
    return bounds ? clientY > bounds.top + bounds.height / 2 : true;
}

function lineCaretAtPoint(
    layer: Element,
    clientX: number,
    clientY: number,
    forward: boolean,
): { node: Text; offset: number } | null {
    const caret = layerCaretAtPoint(layer, clientX, clientY, forward);
    if (!caret) {
        return null;
    }
    if (caret.inside) {
        return { node: caret.node, offset: caret.offset };
    }
    return (
        lineEdgeCaretAtPoint(layer, clientY) ?? {
            node: caret.node,
            offset: caret.offset,
        }
    );
}
