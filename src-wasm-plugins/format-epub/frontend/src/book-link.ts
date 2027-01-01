
export type BookLinkKind = 'anchor' | 'external' | 'ignored';

export interface BookLink {
  kind: BookLinkKind;
  href: string;
  anchor?: string;
}

export function parseBookLink(href: string | null | undefined): BookLink {
  const value = (href ?? '').trim();
  if (!value) {
    return { kind: 'ignored', href: value };
  }
  const hash = value.indexOf('#');
  if (hash >= 0) {
    const anchor = value.slice(hash + 1).trim();
    if (!anchor) {
      return { kind: 'ignored', href: value };
    }
    if (hash === 0 || !/^[a-z][a-z0-9+.-]*:/i.test(value)) {
      return { kind: 'anchor', href: value, anchor };
    }
    return { kind: 'ignored', href: value };
  }
  const lower = value.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:')) {
    return { kind: 'external', href: value };
  }
  return { kind: 'ignored', href: value };
}

export function anchorTarget(doc: Document, anchor: string): HTMLElement | null {
  const byId = doc.getElementById(anchor);
  if (byId) {
    return byId;
  }
  for (const element of doc.querySelectorAll<HTMLElement>('[id]')) {
    if (element.id === anchor) {
      return element;
    }
  }
  return null;
}
