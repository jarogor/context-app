import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import ColorPicker from './ColorPicker.svelte';
import type { ColorSwatch } from './ColorPicker.svelte';

const COLORS: ColorSwatch[] = [
  { id: 'yellow', label: 'жёлтый', value: '#eab308', selected: true },
  { id: 'green', label: 'зелёный', value: '#16a34a' },
  { id: 'blue', label: 'синий', value: '#2563eb' },
];

function figure(id: string): HTMLElement {
  return screen.getByTestId(`color-${id}`).firstElementChild as HTMLElement;
}

describe('ColorPicker', () => {
  it('передаёт выбранный цвет в обработчик', async () => {
    const onpick = vi.fn();
    render(ColorPicker, { props: { colors: COLORS, onpick } });

    await fireEvent.click(screen.getByTestId('color-green'));

    expect(onpick).toHaveBeenCalledWith('green');
  });

  it('держит фиксированную ширину блока, чтобы наведение не толкало соседей', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const picker = screen.getByTestId('color-picker');
    expect(picker.style.width).toContain('calc(var(--spacing)');
  });

  it('складывает ширину блока из слотов, зазоров и отступов', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const picker = screen.getByTestId('color-picker');
    const width = Number.parseFloat(picker.style.width.match(/\*\s*([\d.]+)/)?.[1] ?? '0');
    expect(width).toBe(3 * 5 + 2 * 1 + 4);
  });

  it('даёт каждому образцу слот фиксированного размера', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    for (const color of COLORS) {
      const slot = screen.getByTestId(`color-${color.id}`);
      expect(slot.className).toContain('size-5');
      expect(slot.className).not.toContain('grow');
      expect(slot.className).not.toContain('flex-1');
    }
  });

  it('ловит наведение по всей ячейке, а не по видимому кругу', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    for (const color of COLORS) {
      const slot = screen.getByTestId(`color-${color.id}`);
      expect(slot.className).not.toContain('rounded-full');
      expect(slot.className).toContain('group');
    }
  });

  it('рисует невыбранный цвет кругом во весь слот', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const shape = figure('green');
    expect(shape.className).toContain('size-full');
    expect(shape.className).toContain('color-swatch-round');
    expect(shape.className).toContain('rounded-full');
    expect(shape.className).not.toContain('size-[60%]');
  });

  it('не рисует собственную подложку и живёт на фоне меню', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const picker = screen.getByTestId('color-picker');
    expect(picker.className).not.toContain('bg-base-200');
    expect(picker.className).not.toContain('bg-base-100');
  });

  it('делает выбранный цвет квадратным того же размера', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const shape = figure('yellow');
    expect(shape.className).toContain('size-full');
    expect(shape.className).not.toContain('color-swatch-round');
    expect(shape.className).not.toContain('rounded-full');
    expect(shape.className).not.toContain('rounded-selector');
  });

  it('имеет высоту базового контрола, чтобы стоять вровень с кнопками', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const picker = screen.getByTestId('color-picker');
    expect(picker.className).toContain('h-10');
  });

  it('не рисует собственную обводку: палитра стоит внутри меню и слоя', () => {
    render(ColorPicker, { props: { colors: COLORS, onpick: vi.fn() } });

    const picker = screen.getByTestId('color-picker');
    expect(picker.className).not.toContain('border');
  });
});
