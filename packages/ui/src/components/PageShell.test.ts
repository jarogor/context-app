import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';

import PageShell from './PageShell.svelte';

/** Сниппет с заданным текстом. */
function text(value: string) {
  return createRawSnippet(() => ({ render: () => `<span>${value}</span>` }));
}

describe('PageShell', () => {
  it('показывает шапку, полосу управления и содержимое', () => {
    render(PageShell, {
      props: {
        eyebrow: 'Точка входа',
        title: 'Раздел',
        controls: text('управление'),
        children: text('список'),
        testId: 'page',
      },
    });

    expect(screen.getByText('управление')).toBeTruthy();
    expect(screen.getByText('список')).toBeTruthy();
    expect(screen.getByTestId('page')).toBeTruthy();
    expect(screen.getByTestId('page-title').textContent).toContain('Раздел');
    expect(screen.getByTestId('page-controls')).toBeTruthy();
  });

  it('показывает состояние загрузки вместо содержимого', () => {
    render(PageShell, {
      props: {
        loading: true,
        loadingText: 'Загрузка…',
        children: text('список'),
      },
    });

    expect(screen.getByText('Загрузка…')).toBeTruthy();
    expect(screen.queryByText('список')).toBeNull();
  });

  it('показывает состояние ошибки', () => {
    render(PageShell, { props: { error: 'сбой', errorTestId: 'err' } });

    expect(screen.getByTestId('err').textContent).toContain('сбой');
  });

  it('показывает кнопку повтора при обработчике', () => {
    render(PageShell, { props: { error: 'сбой', onRetry: () => {} } });

    expect(screen.getByRole('button', { name: 'Повторить' })).toBeTruthy();
  });

  it('показывает пустое состояние вместо содержимого', () => {
    render(PageShell, {
      props: {
        empty: true,
        emptyText: 'Пусто',
        children: text('список'),
      },
    });

    expect(screen.getByText('Пусто')).toBeTruthy();
    expect(screen.queryByText('список')).toBeNull();
  });

  it('в режиме панели ставит шапку и управление над списком и панелью', () => {
    // Полоса управления стоит над обеими колонками: открытие панели сужает
    // только список и не сдвигает поиск и сортировку.
    render(PageShell, {
      props: {
        title: 'Раздел',
        controls: text('управление'),
        side: text('панель'),
        panel: true,
        testId: 'page',
      },
    });

    const content = screen.getByTestId('page-content');
    const header = screen.getByTestId('page-header');
    const controls = screen.getByTestId('page-controls');
    const panel = screen.getByText('панель');
    // Шапка и полоса управления — над строкой с содержимым и панелью, а не в
    // колонке содержимого: открытие панели их не сдвигает.
    expect(content.contains(header)).toBe(false);
    expect(content.contains(controls)).toBe(false);
    expect(content.parentElement?.contains(header)).toBe(false);
    expect(content.parentElement?.contains(controls)).toBe(false);
    expect(panel.parentElement).toBe(content.parentElement);
    expect(screen.getByTestId('page').getAttribute('data-layout')).toBe('panel');
  });

  it('в режиме панели без шапки и управления не оставляет пустой полосы', () => {
    // Если у раздела нет шапки и полосы управления, над списком не должно
    // появиться лишнего промежутка от пустого блока.
    render(PageShell, {
      props: { panel: true, side: text('панель'), children: text('список'), testId: 'page' },
    });

    expect(screen.queryByTestId('page-controls')).toBeNull();
    expect(screen.getByTestId('page').className).toContain('flex');
  });

  it('скрывает список под накладной панелью на узком окне', () => {
    render(PageShell, {
      props: { panel: true, panelOpen: true, children: text('список'), testId: 'page' },
    });

    expect(screen.getByTestId('page-content').className).toContain('max-large-tablet:invisible');
  });
});
