import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import MetaList from './MetaList.svelte';

describe('MetaList', () => {
  it('показывает значения с подписями', () => {
    render(MetaList, {
      props: {
        items: [
          { icon: 'calendar', value: '01.01.2024 10:00' },
          { value: 'текущее', strong: true },
        ],
      },
    });

    expect(screen.getByText('01.01.2024 10:00')).toBeTruthy();
    expect(screen.getByText('текущее')).toBeTruthy();
  });

  it('показывает значение без подписи', () => {
    render(MetaList, { props: { items: [{ value: 'Автор' }] } });

    expect(screen.getByText('Автор')).toBeTruthy();
  });

  it('ставит метку формата на подложку из цвета системы', () => {
    render(MetaList, {
      props: {
        items: [{ badge: 'PDF', value: 'книга.pdf' }],
      },
    });

    const badge = screen.getByTestId('meta-badge');
    expect(badge.textContent).toBe('PDF');
    // Подложка — нейтральная врезка системы: на цветном тексте подложка из
    // `currentColor` съедала контраст подписи, и метка становилась нечитаемой.
    expect(badge.className).toContain('bg-surface-50 dark:bg-surface-900');
    expect(badge.className).toContain('rounded');
    expect(badge.className).not.toContain('border');
  });

  it('начинает элемент с новой строки по breakBefore только в строковой раскладке', async () => {
    const { rerender } = render(MetaList, {
      props: {
        direction: 'row',
        items: [{ value: 'дата' }, { value: 'проект' }, { value: 'книга', breakBefore: true }],
      },
    });

    const itemOf = (text: string) => screen.getByText(text).parentElement as HTMLElement;

    // В строке разрыв стоит перед книгой, а не перед датой и проектом.
    const rowBreak = itemOf('книга').previousElementSibling as HTMLElement;
    expect(rowBreak.className).toContain('basis-full');
    expect(rowBreak.getAttribute('aria-hidden')).toBe('true');
    expect(itemOf('проект').previousElementSibling).toBe(itemOf('дата'));
    expect(itemOf('дата').previousElementSibling).toBe(null);

    // В столбике разрыв не нужен: элементы и так стоят каждый своей строкой.
    await rerender({
      direction: 'column',
      items: [{ value: 'дата' }, { value: 'книга', breakBefore: true }],
    });
    expect(itemOf('книга').previousElementSibling).toBe(itemOf('дата'));
  });
});
