import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import SidePanel from './SidePanel.svelte';

function text(value: string) {
  return createRawSnippet(() => ({ render: () => `<span>${value}</span>` }));
}

describe('SidePanel', () => {
  it('показывает заголовок и содержимое', () => {
    render(SidePanel, {
      props: { title: 'Панель', children: text('список'), testId: 'panel' },
    });

    expect(screen.getByText('Панель')).toBeTruthy();
    expect(screen.getByText('список')).toBeTruthy();
    expect(screen.getByTestId('panel')).toBeTruthy();
  });

  it('задаёт ширину панели классом потребителя', () => {
    render(SidePanel, {
      props: { title: 'Панель', class: 'w-[18rem]', testId: 'panel' },
    });

    expect(screen.getByTestId('panel').className).toContain('w-[18rem]');
  });

  it('использует фон панели, отделённый от фона области', () => {
    render(SidePanel, { props: { title: 'Панель', testId: 'panel' } });

    expect(screen.getByTestId('panel').className).toContain('bg-base-100');
  });

  it('держит шапку одной высоты у всех панелей', () => {
    render(SidePanel, { props: { title: 'Панель', testId: 'panel' } });

    const header = screen.getByTestId('side-panel-header');
    expect(header.className).toContain('h-[var(--panel-header-height)]');
    expect(header.className).toContain('flex-nowrap');
  });

  it('показывает поиск только при наличии', () => {
    render(SidePanel, { props: { title: 'Панель', search: text('поиск') } });

    expect(screen.getByText('поиск')).toBeTruthy();
  });

  it('отделяет панель от содержимого фоном и мягкой тенью без рамки', () => {
    render(SidePanel, { props: { title: 'Панель', side: 'left', testId: 'panel' } });

    const panel = screen.getByTestId('panel');
    expect(panel.getAttribute('data-side')).toBe('left');
    expect(panel.className).toContain('bg-base-100');
    expect(panel.className).toContain('shadow-panel');
    expect(panel.className).not.toContain('border');
  });

  it('показывает кнопку закрытия на узком окне, когда задан обработчик', () => {
    const onClose = vi.fn();
    render(SidePanel, { props: { title: 'Панель', onClose, testId: 'panel' } });

    const close = screen.getByTestId('side-panel-close');
    close.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('закрывает панель крестиком, а не стрелкой', () => {
    render(SidePanel, { props: { title: 'Панель', onClose: vi.fn(), testId: 'panel' } });

    const path = screen.getByTestId('side-panel-close').querySelector('path');
    expect(path?.getAttribute('d')).toBe('M6 6l12 12M18 6 6 18');
  });

  it('не показывает кнопку закрытия без обработчика', () => {
    render(SidePanel, { props: { title: 'Панель', testId: 'panel' } });

    expect(screen.queryByTestId('side-panel-close')).toBeNull();
  });

  it('ставит вкладки над поиском: полоса вкладок не сдвигается', () => {
    render(SidePanel, {
      props: { title: 'Панель', tabs: text('вкладки'), search: text('поиск'), testId: 'panel' },
    });

    const tabs = screen.getByText('вкладки');
    const search = screen.getByText('поиск');
    expect(tabs.parentElement!.compareDocumentPosition(search)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('без поиска вкладки стоят сразу под шапкой', () => {
    render(SidePanel, {
      props: { title: 'Панель', tabs: text('вкладки'), testId: 'panel' },
    });
    const header = screen.getByTestId('side-panel-header');
    const tabs = screen.getByText('вкладки');
    expect(header.nextElementSibling?.contains(tabs)).toBe(true);
  });

  it('поиск стоит под вкладками, когда обе полосы есть', () => {
    render(SidePanel, {
      props: { title: 'Панель', tabs: text('вкладки'), search: text('поиск'), testId: 'panel' },
    });
    const tabs = screen.getByText('вкладки');
    const search = screen.getByText('поиск');
    expect(tabs.parentElement!.nextElementSibling?.contains(search)).toBe(true);
  });

  it('показывает иконку оформления рядом с заголовком', () => {
    render(SidePanel, { props: { title: 'Панель', icon: 'star', testId: 'panel' } });

    const header = screen.getByTestId('side-panel-header');
    expect(header.querySelector('svg')).not.toBeNull();
  });

  it('в режиме колонки раздела занимает высоту и берёт свой фон', () => {
    render(SidePanel, { props: { title: 'Панель', flush: true, testId: 'panel' } });

    const panel = screen.getByTestId('panel');
    expect(panel.className).toContain('h-full');
    expect(panel.className).toContain('bg-base-100');
    expect(panel.getAttribute('data-flush')).toBe('true');
  });
});
