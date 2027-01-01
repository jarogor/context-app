export const DIALOG_EDGE_GAP = 16;

export function centerDialog(
  node: HTMLElement,
  width: number,
  height: number,
  ownMaxHeight = Number.POSITIVE_INFINITY,
): void {
  const available = Math.max(0, height - DIALOG_EDGE_GAP * 2);
  const limitHeight = Math.min(ownMaxHeight, available);
  node.style.maxHeight = `${limitHeight}px`;
  const nodeHeight = Math.min(node.offsetHeight, limitHeight);
  const top = Math.round((height - nodeHeight) / 2);
  node.style.left = `${Math.round((width - node.offsetWidth) / 2)}px`;
  node.style.top = `${Math.max(0, Math.min(top, height - nodeHeight - DIALOG_EDGE_GAP))}px`;
}
