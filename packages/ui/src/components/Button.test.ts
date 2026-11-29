import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import Button from './Button.svelte';

describe('Button', () => {
  it('рендерит содержимое и вызывает обработчик нажатия', () => {
    const onclick = vi.fn();
    const children = createRawSnippet(() => ({ render: () => '<span>Сохранить</span>' }));

    render(Button, { props: { onclick, children } });

    const button = screen.getByRole('button');
    expect(button).toBeTruthy();
    expect(screen.getByText('Сохранить')).toBeTruthy();

    button.click();
    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it('красит опасную иконочную кнопку в тон опасности без обводки', () => {
    const children = createRawSnippet(() => ({ render: () => '<svg></svg>' }));

    render(Button, { props: { variant: 'ghost-danger', size: 'icon', children } });

    const classes = screen.getByRole('button').className;
    expect(classes).toContain('text-destructive');
    expect(classes).not.toContain('border');
  });

  it('кладёт клавишу панели в полосу без заливки, тени и полужирности', () => {
    // Клавиша принадлежит самой полосе, поэтому в покое у неё нет ни заливки,
    // ни тени, ни обводки: только подпись и значок. Иначе она спорила бы с
    // содержимым полосы, как обычная кнопка.
    const children = createRawSnippet(() => ({ render: () => '<svg></svg>' }));

    render(Button, { props: { variant: 'panel', children } });

    const classes = screen.getByRole('button').className;
    expect(classes).toContain('bg-transparent');
    expect(classes).toContain('font-normal');
    expect(classes).not.toContain('border');
    expect(classes).not.toContain('font-medium');
    // Подсветка — доля основного цвета текста в фоне полосы, а не готовая
    // ступень палитры: иначе в тёмных наборах шаг почти не виден.
    expect(classes).toContain('hover:bg-[var(--panel-key-hover)]');
    expect(classes).toContain('active:bg-[var(--panel-key-active)]');
  });
});
