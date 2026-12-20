import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import Select from './Select.svelte';

const ITEMS = [
  { value: 'a', label: 'Первый' },
  { value: 'b', label: 'Второй' },
];

describe('Select', () => {
  it('показывает выбранный вариант в триггере', () => {
    render(Select, { props: { value: 'b', items: ITEMS } });

    // Триггер списка — комбобокс (WAI-ARIA), а подпись читается его текстом.
    expect(screen.getByRole('combobox').textContent).toContain('Второй');
  });

  it('передаёт выбранное значение в обработчик', async () => {
    const onchange = vi.fn();
    render(Select, { props: { value: 'a', items: ITEMS, onchange } });

    await fireEvent.pointerDown(screen.getByRole('combobox'), { button: 0 });
    await fireEvent.pointerUp(screen.getByRole('option', { name: 'Второй' }));

    expect(onchange).toHaveBeenCalledWith('b');
  });

  it('показывает подпись-заглушку при пустом значении', () => {
    render(Select, { props: { value: '', items: ITEMS, placeholder: 'Выберите' } });

    expect(screen.getByRole('combobox').textContent).toContain('Выберите');
  });

  it('держит активный пункт на фоне панелей, неактивный отделяет от фона, наведение — следующей ступенью', async () => {
    render(Select, { props: { value: 'a', items: ITEMS } });

    await fireEvent.pointerDown(screen.getByRole('combobox'), { button: 0 });
    const options = screen.getAllByRole('option');
    // Активный пункт — цвет панелей, как активный набор реестра; неактивный
    // отличён от фона списка и от активного, наведение — ступень выше.
    for (const option of options) {
      expect(option.className).toContain('bg-surface-200 dark:bg-surface-700');
    }
    expect(screen.getByRole('listbox').className).toContain('bg-root-bg-light dark:bg-surface-950');
    expect(options[0].className).toContain(
      'data-[selected]:bg-surface-100 dark:data-[selected]:bg-surface-900',
    );
    expect(options[0].className).toContain(
      'data-[highlighted]:bg-surface-300 dark:data-[highlighted]:bg-surface-600',
    );
  });
});
