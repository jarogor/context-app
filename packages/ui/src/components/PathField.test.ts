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

  it('лежит на своей подложке, чтобы путь с пробелами читался одним блоком', () => {
    render(PathField, { props: { value: '/библиотека/книга.fb2', testId: 'path' } });

    const row = screen.getByTestId('path').parentElement as HTMLElement;
    expect(row.className).toContain('bg-surface-100 dark:bg-surface-800');
  });

  it('держит кнопку копирования у начала строки, а не по центру блока', () => {
    // Дефект: контейнер центрировал кнопку по высоте, и на длинном адресе,
    // который переносится на две строки, кнопка оказывалась посреди пути.
    render(PathField, { props: { value: '/длинный/путь', testId: 'path' } });

    const row = screen.getByTestId('path').parentElement as HTMLElement;
    expect(row.className).toContain('items-start');
    expect(row.className).not.toContain('items-center');
  });
});
