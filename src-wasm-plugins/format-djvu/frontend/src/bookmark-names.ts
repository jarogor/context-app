import type { ViewerBookmark } from './types';

export function resolveBookmarkNames(
  bookmarks: ViewerBookmark[],
  names: string[],
): ViewerBookmark[] {
  const pages = new Map<string, number>();
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index].trim();
    if (!name) {
      continue;
    }
    const page = index + 1;
    pages.set(name, page);
    const base = name.replace(/^.*\//, '');
    if (!pages.has(base)) {
      pages.set(base, page);
    }
  }

  function node(source: ViewerBookmark): ViewerBookmark {
    const key = (source.name ?? '').trim();
    const resolved = key
      ? (pages.get(key) ?? pages.get(key.replace(/^.*\//, '')))
      : undefined;
    return {
      title: source.title,
      page: source.page ?? resolved ?? null,
      name: null,
      children: source.children.map(node),
    };
  }

  return bookmarks.map(node);
}
