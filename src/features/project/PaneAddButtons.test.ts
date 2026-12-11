import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import PaneAddButtons from './PaneAddButtons.svelte';

describe('кнопки добавления области', () => {
  it('собирает кнопки в одну группу действий', () => {
    render(PaneAddButtons, { props: { layout: 'columns' } });

    const group = screen.getByTestId('open-books-pane-buttons');
    // Кнопки — один набор действий над вкладкой, поэтому у них общая группа:
    // по отдельности они читались двумя знаками в строке.
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Добавить область');
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });

  it('сливает кнопки в один блок без зазора и собственного скругления', () => {
    render(PaneAddButtons, { props: { layout: 'columns' } });

    const group = screen.getByTestId('open-books-pane-buttons');
    // Дефект: кнопки стояли двумя плашками с зазором внутри общей подложки.
    // Теперь форма у группы одна: зазора нет, кнопки без своего скругления,
    // а край обрезает группа.
    expect(group.className).toContain('gap-0');
    expect(group.className).toContain('overflow-hidden');
    for (const button of group.querySelectorAll('button')) {
      expect(button.className).toContain('rounded-none');
    }
  });

  it('называет кнопки добавлением, а не показом', () => {
    render(PaneAddButtons, { props: { layout: 'columns' } });

    // Вкладка уже открыта, кнопка добавляет место рядом с ней.
    expect(screen.getByTestId('open-books-pane-before').getAttribute('title')).toBe(
      'Добавить слева',
    );
    expect(screen.getByTestId('open-books-pane-after').getAttribute('title')).toBe(
      'Добавить справа',
    );
  });

  it('берёт направления из раскладки проекта', () => {
    render(PaneAddButtons, { props: { layout: 'rows' } });

    expect(screen.getByTestId('open-books-pane-before').getAttribute('title')).toBe(
      'Добавить сверху',
    );
    expect(screen.getByTestId('open-books-pane-after').getAttribute('title')).toBe(
      'Добавить снизу',
    );
  });

  it('сообщает направление наружу', async () => {
    const onAdd = vi.fn();
    render(PaneAddButtons, { props: { layout: 'columns', onAdd } });

    await fireEvent.click(screen.getByTestId('open-books-pane-after'));
    expect(onAdd).toHaveBeenCalledWith('after');
  });

  it('гасит кнопки на пределе областей и объясняет причину', () => {
    render(PaneAddButtons, { props: { layout: 'columns', limitReached: true, limit: 3 } });

    const button = screen.getByTestId('open-books-pane-after');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('title')).toBe('Больше 3 областей не помещается');
  });
});
