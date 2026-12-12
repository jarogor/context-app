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
    // Иконка берётся по смыслу действия: «переименовать» — карандаш, «удалить» —
    // корзина. Это одинаково во всех меню, поэтому здесь проверяется каталог.
    render(ActionMenu, { props: { items: ITEMS, ariaLabel: 'Действия' } });

    await fireEvent.pointerDown(screen.getByLabelText('Действия'), { button: 0 });

    const rename = screen.getByRole('menuitem', { name: 'Переименовать' });
    const remove = screen.getByRole('menuitem', { name: 'Удалить' });
    expect(rename.querySelector('svg')).not.toBeNull();
    expect(remove.querySelector('svg')).not.toBeNull();
    // Иконки пунктов разные: одинаковый значок у разных действий путает.
    expect(rename.querySelector('svg path')?.getAttribute('d')).not.toBe(
      remove.querySelector('svg path')?.getAttribute('d'),
    );
  });

  it('сбрасывает цвет и иконку кнопками у палитр', async () => {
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
    // Кнопки сброса стоят вне плашки палитр: у них нет её фона.
    const plate = screen.getByTestId('menu-color-picker').parentElement;
    expect(plate?.contains(colorReset)).toBe(false);
    expect(plate?.contains(iconReset)).toBe(false);

    await fireEvent.click(colorReset);
    await fireEvent.click(iconReset);

    expect(oncolorreset).toHaveBeenCalledTimes(1);
    expect(oniconreset).toHaveBeenCalledTimes(1);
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

    // У палитр одинаковый фон и нет рамок, поэтому они стоят друг под другом
    // внутри одного блока без зазора: стык фонов не виден, блок читается единым.
    // Кнопки сброса стоят отдельной колонкой вне этого блока.
    const color = screen.getByTestId('menu-color-picker');
    const icons = screen.getByTestId('menu-icon-picker');
    const group = color.parentElement;
    expect(group).toBe(icons.parentElement);
    expect(group?.className).not.toContain('gap-');
    expect(group?.className).toContain('bg-[var(--card)]');
    // Фон палитры — самая светлая ступень палитры: на ней цветные образцы
    // держат контраст, а на сером фоне страницы светлые оттенки сливались.
    expect(color.className).toContain('bg-[var(--picker-surface)]');
  });
});
