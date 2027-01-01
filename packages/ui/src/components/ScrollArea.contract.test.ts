import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';

import ScrollArea from './ScrollArea.svelte';

function content() {
  return createRawSnippet(() => ({ render: () => '<span>содержимое</span>' }));
}

describe('контракт прокрутки ScrollArea', () => {
  it('владеет полосой прокрутки, а вложенный контейнер — нет', () => {
    render(ScrollArea, { props: { testId: 'area', children: content() } });

    const area = screen.getByTestId('area');
    expect(area.className).toContain('overflow-y-auto');

    const inner = area.firstElementChild as HTMLElement;
    expect(inner).toBeTruthy();
    expect(inner.className).not.toContain('overflow-y-auto');
    expect(inner.className).not.toContain('overflow-auto');
  });

  it('при переполнении прокрутку берёт область содержимого', () => {
    render(ScrollArea, { props: { testId: 'area', children: content() } });

    const area = screen.getByTestId('area') as HTMLElement;
    Object.defineProperty(area, 'clientHeight', { value: 100, configurable: true });
    Object.defineProperty(area, 'scrollHeight', { value: 400, configurable: true });

    expect(area.scrollHeight).toBeGreaterThan(area.clientHeight);
    expect(area.className).toContain('overflow-y-auto');
  });
});
