import { invokeCommand } from '../../shared/app-bridge';
import type { FileAnnotation } from './file-properties';
import type { ProjectThumbnail } from './project-protocol';

export interface CachedProperties {
  bookmarks: unknown;
  pageCount: number | null;
  thumbs: Record<number, string>;
  annotations: FileAnnotation[];
}

interface CacheEntry {
  properties?: unknown;
  annotations?: unknown;
  thumbs?: Record<string, string>;
}

function normalizeEntry(value: unknown): CacheEntry | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  return value as CacheEntry;
}

export async function loadCachedProperties(path: string): Promise<CachedProperties | null> {
  let value: unknown;
  try {
    value = await invokeCommand('reader_cache_load', { path });
  } catch {
    return null;
  }
  const entry = normalizeEntry(value);
  if (!entry) {
    return null;
  }
  const thumbs: Record<number, string> = {};
  for (const [page, dataUrl] of Object.entries(entry.thumbs ?? {})) {
    const number = Number(page);
    if (Number.isFinite(number) && number >= 1 && String(dataUrl).startsWith('data:image/')) {
      thumbs[number] = String(dataUrl);
    }
  }
  const properties = (entry.properties ?? {}) as Record<string, unknown>;
  const pageCount = Number(properties.pageCount);
  const annotations = Array.isArray(
    (entry.annotations as Record<string, unknown> | undefined)?.annotations,
  )
    ? ((entry.annotations as { annotations: unknown[] }).annotations as FileAnnotation[])
    : [];
  return {
    bookmarks: properties.bookmarks ?? [],
    pageCount: Number.isFinite(pageCount) && pageCount > 0 ? Math.trunc(pageCount) : null,
    thumbs,
    annotations,
  };
}

export async function saveCachedProperties(
  path: string,
  patch: {
    properties?: unknown;
    annotations?: unknown;
    thumbs?: ProjectThumbnail[];
  },
): Promise<void> {
  const payload: Record<string, unknown> = { path };
  if (patch.properties !== undefined) {
    payload.properties = patch.properties;
  }
  if (patch.annotations !== undefined) {
    payload.annotations = patch.annotations;
  }
  if (patch.thumbs !== undefined && patch.thumbs.length > 0) {
    payload.thumbs = patch.thumbs.map((thumb) => ({
      page: thumb.page,
      dataUrl: thumb.dataUrl,
      width: thumb.width,
      height: thumb.height,
    }));
  }
  try {
    await invokeCommand('reader_cache_save', payload);
  } catch {}
}

export async function forgetCachedProperties(path: string): Promise<void> {
  try {
    await invokeCommand('reader_cache_forget', { path });
  } catch {}
}

export async function forgetThumbsCache(path: string): Promise<void> {
  try {
    await invokeCommand('reader_cache_forget', { path });
  } catch {}
}
