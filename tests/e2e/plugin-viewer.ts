import type { Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function viewerMime(path: string): string {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'html' || extension === 'htm') {
    return 'text/html';
  }
  if (extension === 'mjs' || extension === 'js') {
    return 'text/javascript';
  }
  if (extension === 'css') {
    return 'text/css';
  }
  return 'application/octet-stream';
}

export function viewerBundle(plugin: string): {
  entry: string;
  files: Array<{ path: string; mime: string; data: string }>;
} {
  const dir = resolve(ROOT, 'src-tauri', 'resources', 'plugins', plugin, 'viewer');
  const entry = readFileSync(resolve(dir, 'index.html'), 'utf8');
  const files = readdirSync(dir)
    .sort()
    .map((name) => ({
      path: name,
      mime: viewerMime(name),
      data: readFileSync(resolve(dir, name)).toString('base64'),
    }));
  return { entry, files };
}

export async function mockFlowingBook(
  page: Page,
  format: string,
  chapters: Array<{ title?: string | null; html: string }>,
  extraData: Record<string, unknown> = {},
): Promise<void> {
  const plugin = `format-${format}`;
  const bundle = viewerBundle(plugin);
  await page.addInitScript(
    (payload: {
      format: string;
      chapters: unknown;
      plugin: string;
      bundle: { entry: string; files: Array<{ path: string; mime: string; data: string }> };
      extra: unknown;
    }) => {
      const target = window as unknown as {
        __TEXTURE_MOCK_OVERRIDES__?: { handlers?: Record<string, unknown> };
      };
      const files = payload.bundle.files;
      target.__TEXTURE_MOCK_OVERRIDES__ = {
        handlers: {
          ...(target.__TEXTURE_MOCK_OVERRIDES__?.handlers ?? {}),
          active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
          reader_formats: () => ['epub', 'fb2'],
          reader_plugin_for_format: () => ({ plugin_id: payload.plugin, flowing: true }),
          reader_content: () => ({ title: 'Демо-книга', authors: [], chapters: payload.chapters }),
          reader_cover: () => ({ data: null }),
          reader_viewer: () => payload.bundle.entry,
          reader_viewer_files: () => files.map((file) => ({ path: file.path, mime: file.mime })),
          reader_viewer_file: (input: unknown) => {
            const path = (input as { path?: string } | null)?.path ?? '';
            const found = files.find((file) => file.path === path);
            return { path, data: found?.data ?? '' };
          },
          ...(payload.extra as Record<string, unknown>),
        },
      };
    },
    { format, chapters, plugin, bundle, extra: extraData },
  );
}
