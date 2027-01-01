import { invokeCommand } from '../../../shared/app-bridge';

export interface ReaderBackend {
  invoke: (command: string, payload: unknown) => Promise<unknown>;
}

export function formatFromPath(path: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(path.trim());
  return (match?.[1] ?? '').toLowerCase();
}

export async function openBookLink(
  href: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<void> {
  await backend.invoke('reader_open_link', { href });
}

export async function openBookFile(
  path: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<void> {
  await backend.invoke('reader_open_external', { path });
}

export interface ProjectSelection {
  pluginId: string;
  format: string;
  flowing: boolean;
}

export async function selectProjectPlugin(
  path: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<ProjectSelection | null> {
  const format = formatFromPath(path);
  if (!format) {
    return null;
  }
  const value = (await backend.invoke('reader_plugin_for_format', { format })) as
    { plugin_id?: unknown; flowing?: unknown } | string | null | undefined;
  if (!value) {
    return null;
  }
  if (typeof value === 'string') {
    return { pluginId: value, format, flowing: false };
  }
  const pluginId = String(value.plugin_id ?? '');
  if (!pluginId) {
    return null;
  }
  return { pluginId, format, flowing: value.flowing === true };
}

export async function loadProjectViewer(
  pluginId: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<string> {
  return String(await backend.invoke('reader_viewer', { pluginId }));
}

export interface ViewerFile {
  path: string;
  mime: string;
}

export interface ViewerFileContent extends ViewerFile {
  base64: string;
}

export async function listProjectViewerFiles(
  pluginId: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<ViewerFile[]> {
  const value = (await backend.invoke('reader_viewer_files', { pluginId })) as unknown;
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    const record = (item ?? {}) as { path?: unknown; mime?: unknown };
    return { path: String(record.path ?? ''), mime: String(record.mime ?? '') };
  });
}

export async function readProjectViewerFile(
  pluginId: string,
  path: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<ViewerFileContent> {
  const value = (await backend.invoke('reader_viewer_file', { pluginId, path })) as {
    data?: unknown;
  } | null;
  return { path, mime: '', base64: String(value?.data ?? '') };
}

export async function loadProjectBundle(
  pluginId: string,
  backend: ReaderBackend = defaultBackend(),
): Promise<{ entry: string; files: ViewerFileContent[] }> {
  const entry = await loadProjectViewer(pluginId, backend);
  const descriptors = await listProjectViewerFiles(pluginId, backend);
  const files: ViewerFileContent[] = [];
  for (const descriptor of descriptors) {
    const content = await readProjectViewerFile(pluginId, descriptor.path, backend);
    files.push({ path: descriptor.path, mime: descriptor.mime, base64: content.base64 });
  }
  return { entry, files };
}

interface BookChunk {
  chunk: string;
  next: number;
  total: number;
  done: boolean;
}

const BOOK_CHUNK_BYTES = 1_048_575;

export async function readProjectBook(
  path: string,
  backend: ReaderBackend = defaultBackend(),
  onProgress?: (value: number) => void,
): Promise<string> {
  const parts: string[] = [];
  let offset = 0;
  let total: number;
  for (;;) {
    const result = (await backend.invoke('reader_book_chunk', {
      path,
      offset,
      length: BOOK_CHUNK_BYTES,
    })) as BookChunk;
    parts.push(result.chunk);
    offset = result.next;
    total = Number(result.total) || offset;
    if (total > 0) {
      onProgress?.(Math.max(0, Math.min(100, (offset / total) * 100)));
    }
    if (result.done) {
      break;
    }
  }
  onProgress?.(100);
  return parts.join('');
}

export interface BookChapter {
  title?: string | null;
  html: string;
}

export interface BookContent {
  title: string;
  authors: string[];
  chapters: BookChapter[];
}

function normalizeContent(value: unknown): BookContent {
  const record = (value ?? {}) as { title?: unknown; authors?: unknown; chapters?: unknown };
  const chapters: BookChapter[] = Array.isArray(record.chapters)
    ? record.chapters.map((chapter) => {
        const item = (chapter ?? {}) as { title?: unknown; html?: unknown };
        return {
          title: item.title == null ? null : String(item.title),
          html: String(item.html ?? ''),
        };
      })
    : [];
  return {
    title: String(record.title ?? ''),
    authors: Array.isArray(record.authors) ? record.authors.map(String) : [],
    chapters,
  };
}

export function encodeText(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export async function readBookContent(
  path: string,
  onProgress?: (value: number) => void,
  backend: ReaderBackend = defaultBackend(),
): Promise<BookContent> {
  onProgress?.(0);
  const response = await backend.invoke('reader_content', { path });
  onProgress?.(100);
  return normalizeContent(response);
}

function defaultBackend(): ReaderBackend {
  return { invoke: invokeCommand };
}
