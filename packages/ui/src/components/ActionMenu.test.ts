import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import ActionMenu from './ActionMenu.svelte';
import type { MenuAction } from './ActionMenu.svelte';

const ITEMS: MenuAction[] = [
  { id: 'rename', label: 'Переименовать' },
  { id: 'delete', label: 'Удалить', destructive: true },
];

describe('ActionMenu', () => {
  it('передаёт выбранное действие в обработчик', async () => {
    const onselect = vi.fn();
    render(ActionMenu, { props: { items: ITEMS, onselect, ariaLabel: 'Действия' } });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить' }));

    expect(onselect).toHaveBeenCalledWith('delete');
  });

  it('не открывает недоступный пункт', async () => {
    const onselect = vi.fn();
    render(ActionMenu, {
      props: {
        items: [{ id: 'delete', label: 'Удалить', disabled: true }],
        onselect,
        ariaLabel: 'Действия',
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить' }));

    expect(onselect).not.toHaveBeenCalled();
  });

  it('показывает образцы цветов и передаёт выбранный цвет', async () => {
    const oncolorselect = vi.fn();
    render(ActionMenu, {
      props: {
        items: ITEMS,
        ariaLabel: 'Действия',
        colors: [
          { id: 'yellow', label: 'жёлтый', color: '#fde68a', selected: true },
          { id: 'green', label: 'зелёный', color: '#bbf7d0' },
        ],
        colorsLabel: 'Цвет заметки',
        oncolorselect,
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });
    await fireEvent.click(screen.getByLabelText('зелёный'));

    expect(oncolorselect).toHaveBeenCalledWith('green');
  });

  it('даёт пунктам иконки из общего каталога, а не только по месту', async () => {
    render(ActionMenu, { props: { items: ITEMS, ariaLabel: 'Действия' } });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const rename = screen.getByRole('menuitem', { name: 'Переименовать' });
    const remove = screen.getByRole('menuitem', { name: 'Удалить' });
    expect(rename.querySelector('svg')).not.toBeNull();
    expect(remove.querySelector('svg')).not.toBeNull();
    expect(rename.querySelector('svg path')?.getAttribute('d')).not.toBe(
      remove.querySelector('svg path')?.getAttribute('d'),
    );
  });

  it('ставит кнопку сброса в общий ряд своей палитры', async () => {
    const oncolorreset = vi.fn();
    const oniconreset = vi.fn();
    render(ActionMenu, {
      props: {
        items: ITEMS,
        ariaLabel: 'Действия',
        colors: [{ id: 'green', label: 'зелёный', color: '#bbf7d0' }],
        oncolorreset,
        icons: [{ id: 'star', label: 'star' }],
        oniconreset,
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const colorReset = screen.getByTestId('menu-color-reset');
    const iconReset = screen.getByTestId('menu-icon-reset');
    expect(colorReset.parentElement).toBe(screen.getByTestId('menu-color-picker').parentElement);
    expect(iconReset.parentElement).toBe(screen.getByTestId('menu-icon-picker').parentElement);
    expect(colorReset.parentElement?.className).not.toContain('bg-base-200');

    await fireEvent.click(colorReset);
    await fireEvent.click(iconReset);

    expect(oncolorreset).toHaveBeenCalledTimes(1);
    expect(oniconreset).toHaveBeenCalledTimes(1);
  });

  it('держит кнопки сброса цвета и иконки одного размера', async () => {
    render(ActionMenu, {
      props: {
        items: ITEMS,
        ariaLabel: 'Действия',
        colors: [{ id: 'green', label: 'зелёный', color: '#bbf7d0' }],
        oncolorreset: vi.fn(),
        icons: [{ id: 'star', label: 'star' }],
        oniconreset: vi.fn(),
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const colorReset = screen.getByTestId('menu-color-reset');
    const iconReset = screen.getByTestId('menu-icon-reset');
    expect(colorReset.className).toContain('btn-square');
    expect(iconReset.className).toContain('btn-square');
    expect(colorReset.className).not.toContain('self-stretch');
    expect(colorReset.querySelector('svg')?.getAttribute('class')).toContain('h-4');
    expect(iconReset.querySelector('svg')?.getAttribute('class')).toContain('h-4');
  });

  it('рисует видимые разделители между группами пунктов', async () => {
    render(ActionMenu, {
      props: {
        items: [
          { id: 'rename', label: 'Переименовать' },
          { id: 'delete', label: 'Удалить', destructive: true, separatorBefore: true },
        ],
        ariaLabel: 'Действия',
        colors: [{ id: 'yellow', label: 'жёлтый', color: '#fde68a' }],
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const separators = Array.from(document.querySelectorAll('div.h-px')) as HTMLElement[];
    expect(separators.length).toBeGreaterThan(0);
    for (const separator of separators) {
      expect(separator.classList.contains('bg-line')).toBe(true);
    }
  });

  it('держит палитры цвета и иконок единым блоком без промежутка', async () => {
    render(ActionMenu, {
      props: {
        items: ITEMS,
        ariaLabel: 'Действия',
        colors: [{ id: 'yellow', label: 'жёлтый', color: '#fde68a' }],
        icons: [{ id: 'star', label: 'star' }],
      },
    });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const color = screen.getByTestId('menu-color-picker');
    const icons = screen.getByTestId('menu-icon-picker');
    const colorRow = color.parentElement;
    const iconRow = icons.parentElement;
    expect(colorRow?.parentElement).toBe(iconRow?.parentElement);
    expect(colorRow?.parentElement?.className).not.toContain('gap-');
    expect(colorRow?.className).toContain('rounded-b-none');
    expect(iconRow?.className).toContain('rounded-t-none');
    expect(colorRow?.className).not.toContain('bg-base-200');
  });
});
