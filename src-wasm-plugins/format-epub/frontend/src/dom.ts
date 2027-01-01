
export const viewer = document.getElementById('viewer') as HTMLElement;
export const chaptersEl = document.getElementById('chapters') as HTMLElement;
export const status = document.getElementById('status') as HTMLElement;

export function scrollRoot(): HTMLElement {
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

export function scrollProgress(): number {
  const root = scrollRoot();
  const max = root.scrollHeight - root.clientHeight;
  return max > 0 ? Math.max(0, Math.min(100, (root.scrollTop / max) * 100)) : 0;
}

export function elementOf(node: Node | null): Element | null {
  if (!node) {
    return null;
  }
  return node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
}
