import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import SegmentedControl from './SegmentedControl.svelte';
import type { SegmentedItem } from './SegmentedControl.svelte';

const ITEMS: SegmentedItem[] = [
  { value: 'grid', label: 'Плитка', icon: 'grid' },
  { value: 'list', label: 'Список', icon: 'list' },
];

describe('SegmentedControl', () => {
  it('передаёт выбранный вариант в обработчик', async () => {
    const onchange = vi.fn();
    render(SegmentedControl, {
      props: { items: ITEMS, value: 'grid', ariaLabel: 'Режим', onchange },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Список' }));

    expect(onchange).toHaveBeenCalledWith('list');
  });

  it('помечает выбранный вариант нажатым', () => {
    render(SegmentedControl, {
      props: { items: ITEMS, value: 'list', ariaLabel: 'Режим', onchange: vi.fn() },
    });

    expect(screen.getByRole('button', { name: 'Плитка' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(screen.getByRole('button', { name: 'Список' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('имеет высоту базового контрола, как у кнопок, полей и списков', () => {
    render(SegmentedControl, {
      props: { items: ITEMS, value: 'grid', ariaLabel: 'Режим', onchange: vi.fn() },
    });

    const group = screen.getByRole('group');
    expect(group.className).not.toContain('h-9');

    const button = screen.getByRole('button', { name: 'Плитка' });
    expect(button.className).toContain('btn-square');
    expect(button.className).toContain('join-item');
    expect(button.className).toContain('[&_svg]:size-4');
  });
});
