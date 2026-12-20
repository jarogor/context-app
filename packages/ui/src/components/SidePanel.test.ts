import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import SidePanel from './SidePanel.svelte';

/** Сниппет с заданным текстом. */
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

    expect(screen.getByTestId('panel').className).toContain('bg-surface-100 dark:bg-surface-900');
  });

  it('держит шапку одной высоты у всех панелей', () => {
    // Панель вкладок несёт в шапке кнопки, остальные — только подпись. Высота
    // шапки задана токеном, а не отступами содержимого: иначе шапка с кнопками
    // была бы выше и содержимое панелей стояло бы на разных уровнях.
    render(SidePanel, { props: { title: 'Панель', testId: 'panel' } });

    const header = screen.getByTestId('side-panel-header');
    expect(header.className).toContain('h-[var(--panel-header-height)]');
    expect(header.className).toContain('flex-nowrap');
  });

  it('показывает поиск только при наличии', () => {
    render(SidePanel, { props: { title: 'Панель', search: text('поиск') } });

    expect(screen.getByText('поиск')).toBeTruthy();
  });

  it('ставит левую панель на фон без обводки', () => {
    render(SidePanel, { props: { title: 'Панель', side: 'left', testId: 'panel' } });

    const panel = screen.getByTestId('panel');
    expect(panel.getAttribute('data-side')).toBe('left');
    // Обводок нет: панель отделяется собственным фоном.
    expect(panel.className).toContain('bg-surface-100 dark:bg-surface-900');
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
    // Стрелка читалась как «вернуться» и сбивала: действие закрытия обозначается
    // крестиком, как и в остальных слоях интерфейса. Путь крестика —
    // `M6 6l12 12M18 6 6 18`, у шевронов он другой.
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
    // Вкладки стоят в разметке раньше поиска: их полоса постоянна, а поиск
    // раскрывается ниже и не двигает вкладки при переключении разделов.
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
    // Полосы поиска нет: между шапкой и вкладками ничего не вставлено.
    expect(header.nextElementSibling?.contains(tabs)).toBe(true);
  });

  it('поиск стоит под вкладками, когда обе полосы есть', () => {
    render(SidePanel, {
      props: { title: 'Панель', tabs: text('вкладки'), search: text('поиск'), testId: 'panel' },
    });
    const tabs = screen.getByText('вкладки');
    const search = screen.getByText('поиск');
    // Поиск не выше вкладок: между полосой вкладок и поиском стоит только
    // собственная разметка вкладок.
    expect(tabs.parentElement!.nextElementSibling?.contains(search)).toBe(true);
  });

  it('показывает иконку оформления рядом с заголовком', () => {
    render(SidePanel, { props: { title: 'Панель', icon: 'star', testId: 'panel' } });

    const header = screen.getByTestId('side-panel-header');
    expect(header.querySelector('svg')).not.toBeNull();
  });

  it('в режиме колонки раздела занимает высоту и берёт свой фон', () => {
    // Панель раздела — не карточка в списке, а отдельная колонка: у неё нет
    // скругления и накладного фона, высоту она берёт у раздела.
    render(SidePanel, { props: { title: 'Панель', flush: true, testId: 'panel' } });

    const panel = screen.getByTestId('panel');
    expect(panel.className).toContain('h-full');
    expect(panel.className).toContain('bg-surface-100 dark:bg-surface-900');
    expect(panel.getAttribute('data-flush')).toBe('true');
  });
});
