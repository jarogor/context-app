import { render, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ProjectContent from './ProjectContent.svelte';
import { readerThemeNoteTones, readerThemeTokens } from '@context/ui';

vi.mock('./reader', () => ({
  loadProjectBundle: vi.fn(async () => ({ entry: '<html></html>', files: [] })),
  readBookContent: vi.fn(async () => ({ title: '', authors: [], chapters: [] })),
  readProjectBook: vi.fn(async () => ''),
  encodeText: (value: string) => value,
  openBookFile: vi.fn(),
}));

vi.mock('./viewer-bundle', () => ({
  buildViewerDocument: vi.fn(() => '<html></html>'),
}));

function drawProject() {
  const result = render(ProjectContent, {
    props: {
      pluginId: 'pdf',
      path: '/lib/book.pdf',
      title: 'Книга',
      zoom: 100,
      readerTheme: 'dark' as const,
    },
  });
  return result;
}

describe('ProjectContent: тема области чтения', () => {
  it('сообщает плагину тему при готовности', async () => {
    drawProject();
    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    const contentWindow = frame.contentWindow;
    if (!contentWindow) {
      return;
    }
    const post = vi.spyOn(contentWindow, 'postMessage');

    window.dispatchEvent(
      new MessageEvent('message', {
        source: contentWindow,
        data: { channel: 'context-project', type: 'ready' },
      }),
    );

    await waitFor(() => {
      const sent = post.mock.calls.find(
        (call) => (call[0] as { type?: string })?.type === 'reader-theme',
      );
      expect(sent).toBeTruthy();
    });
    const payload = post.mock.calls.find(
      (call) => (call[0] as { type?: string })?.type === 'reader-theme',
    )?.[0] as { value: { id: string; tokens: unknown; notes: unknown } };
    expect(payload.value.id).toBe('dark');
    expect(payload.value.tokens).toEqual(readerThemeTokens('dark'));
    expect(payload.value.notes).toEqual(readerThemeNoteTones('dark'));
  });

  it('разбирает книгу сразу, а модулю отдаёт её по готовности', async () => {
    const { readBookContent } = await import('./reader');
    const readBook = vi.mocked(readBookContent);
    readBook.mockClear();
    readBook.mockResolvedValue({ title: '', authors: [], chapters: [] });

    const props = {
      pluginId: 'format-epub',
      path: '/lib/book.epub',
      title: 'Книга',
      zoom: 100,
      readerTheme: 'dark' as const,
      flowing: true,
    };
    const result = render(ProjectContent, { props });
    await waitFor(() => {
      expect(readBook).toHaveBeenCalledTimes(1);
    });

    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    const contentWindow = frame.contentWindow;
    if (!contentWindow) {
      return;
    }
    const post = vi.spyOn(contentWindow, 'postMessage');
    window.dispatchEvent(
      new MessageEvent('message', {
        source: contentWindow,
        data: { channel: 'context-project', type: 'ready' },
      }),
    );
    await waitFor(() => {
      expect(post.mock.calls.some((call) => (call[0] as { type?: string })?.type === 'open')).toBe(
        true,
      );
    });

    await result.rerender({ ...props, visible: true });
    expect(readBook).toHaveBeenCalledTimes(1);
  });

  it('не шлёт тяжёлый показ и не перезапускает книгу при возврате видимости', async () => {
    const result = render(ProjectContent, {
      props: {
        pluginId: 'pdf',
        path: '/lib/book.pdf',
        title: 'Книга',
        zoom: 100,
        readerTheme: 'dark' as const,
        visible: true,
      },
    });
    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    const contentWindow = frame.contentWindow;
    if (!contentWindow) {
      return;
    }
    const post = vi.spyOn(contentWindow, 'postMessage');

    window.dispatchEvent(
      new MessageEvent('message', {
        source: contentWindow,
        data: { channel: 'context-project', type: 'ready' },
      }),
    );
    await waitFor(() => {
      expect(
        post.mock.calls.some((call) => (call[0] as { type?: string })?.type === 'reader-theme'),
      ).toBe(true);
    });

    post.mockClear();
    await result.rerender({
      pluginId: 'pdf',
      path: '/lib/book.pdf',
      title: 'Книга',
      zoom: 100,
      readerTheme: 'dark' as const,
      visible: false,
    });
    await result.rerender({
      pluginId: 'pdf',
      path: '/lib/book.pdf',
      title: 'Книга',
      zoom: 100,
      readerTheme: 'dark' as const,
      visible: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(post.mock.calls.some((call) => (call[0] as { type?: string })?.type === 'show')).toBe(
      false,
    );
    expect(post.mock.calls.some((call) => (call[0] as { type?: string })?.type === 'open')).toBe(
      false,
    );
  });

  it('отправляет плагину запрос поиска и передаёт результат наружу', async () => {
    const onSearch = vi.fn();
    const result = render(ProjectContent, {
      props: {
        pluginId: 'pdf',
        path: '/lib/book.pdf',
        title: 'Книга',
        zoom: 100,
        readerTheme: 'dark' as const,
        visible: true,
        onSearch,
      },
    });
    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    const contentWindow = frame.contentWindow;
    if (!contentWindow) {
      return;
    }
    const post = vi.spyOn(contentWindow, 'postMessage');
    window.dispatchEvent(
      new MessageEvent('message', {
        source: contentWindow,
        data: { channel: 'context-project', type: 'ready' },
      }),
    );
    await waitFor(() => {
      expect(post).toHaveBeenCalled();
    });

    result.component.search('слово');
    expect(post.mock.calls.some((call) => (call[0] as { type?: string })?.type === 'search')).toBe(
      true,
    );

    result.component.stepSearch(1);
    const step = post.mock.calls.find(
      (call) => (call[0] as { type?: string })?.type === 'search-step',
    );
    expect((step?.[0] as { value?: { delta?: number } })?.value?.delta).toBe(1);

    window.dispatchEvent(
      new MessageEvent('message', {
        source: contentWindow,
        data: {
          channel: 'context-project',
          type: 'search',
          value: {
            query: 'слово',
            total: 1,
            index: 0,
            hits: [
              [
                { text: '…', match: false },
                { text: 'слово', match: true },
              ],
            ],
            places: [{ page: 4, percent: null }],
          },
        },
      }),
    );
    expect(onSearch).toHaveBeenCalledWith({
      query: 'слово',
      total: 1,
      index: 0,
      truncated: false,
      hits: [
        [
          { text: '…', match: false },
          { text: 'слово', match: true },
        ],
      ],
      places: [{ page: 4, percent: null }],
    });
  });
});
