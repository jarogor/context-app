import type { PdfDocument } from './engine';

interface OutlineNode {
  title?: string;
  dest?: unknown;
  url?: string | null;
  items?: OutlineNode[];
}

export interface ViewerBookmark {
  title: string;
  page: number | null;
  children: ViewerBookmark[];
}

const BOOKMARK_LIMIT = 2000;

async function destinationPage(
  doc: PdfDocument,
  dest: unknown,
): Promise<number | null> {
  let value = dest;
  if (typeof value === 'string') {
    try {
      value = await doc.getDestination(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const ref = value[0];
  if (typeof ref === 'number') {
    return Number.isFinite(ref) ? Math.trunc(ref) + 1 : null;
  }
  if (ref && typeof ref === 'object') {
    try {
      const index = await doc.getPageIndex(ref as never);
      return Number.isFinite(index) ? index + 1 : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function readBookmarks(doc: PdfDocument): Promise<ViewerBookmark[]> {
  let outline: OutlineNode[];
  try {
    outline = ((await doc.getOutline()) ?? []) as OutlineNode[];
  } catch {
    return [];
  }
  let budget = BOOKMARK_LIMIT;

  async function node(source: OutlineNode): Promise<ViewerBookmark | null> {
    if (budget <= 0) {
      return null;
    }
    budget -= 1;
    const title = String(source.title ?? '').trim();
    const page = source.dest ? await destinationPage(doc, source.dest) : null;
    const children: ViewerBookmark[] = [];
    for (const child of source.items ?? []) {
      const parsed = await node(child);
      if (parsed) {
        children.push(parsed);
      }
    }
    if (!title && page === null && children.length === 0) {
      return null;
    }
    return { title, page, children };
  }

  const result: ViewerBookmark[] = [];
  for (const item of outline) {
    const parsed = await node(item);
    if (parsed) {
      result.push(parsed);
    }
  }
  return result;
}
