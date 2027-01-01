import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import PathField from './PathField.svelte';

const writeText = vi.fn(async () => {});

beforeEach(() => {
  writeText.mockReset();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});

describe('PathField', () => {
  it('показывает адрес и копирует его по кнопке', async () => {
    render(PathField, { props: { value: '/библиотека/книга.fb2', testId: 'path' } });

    expect(screen.getByTestId('path').textContent).toBe('/библиотека/книга.fb2');

    await fireEvent.click(screen.getByTestId('path-copy'));
    expect(writeText).toHaveBeenCalledWith('/библиотека/книга.fb2');
  });

  it('лежит на своей подложке без рамки', () => {
    render(PathField, { props: { value: '/библиотека/книга.fb2', testId: 'path' } });

    const row = screen.getByTestId('path').parentElement as HTMLElement;
    expect(row.className).toContain('bg-control');
    expect(row.className).not.toContain('border');
  });

  it('держит кнопку копирования у начала первой строки', () => {
    render(PathField, { props: { value: '/длинный/путь', testId: 'path' } });

    const row = screen.getByTestId('path').parentElement as HTMLElement;
    expect(row.className).toContain('items-start');
    expect(row.className).not.toContain('items-center');
    expect(row.firstElementChild).toBe(screen.getByTestId('path-copy'));
    expect(screen.getByTestId('path-copy').className).toContain('size-5');
    expect(screen.getByTestId('path').className).toContain('leading-5');
  });
});
