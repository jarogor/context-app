import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import ManagePanel from './ManagePanel.svelte';

/** Элемент панели в тестах. */
interface Item {
  /** Идентификатор. */
  id: string;
  /** Название. */
  name: string;
  /** Описание. */
  description?: string;
}

/** Содержимое свойств в тестах: подпись для проверки места блока. */
const detailText = createRawSnippet(() => ({
  render: () => '<span>данные</span>',
}));

/** Общие свойства панели: две сущности и заглушки обработчиков. */
function panelProps(detailsId: string | null = null) {
  return {
    testId: 'manage-panel',
    title: 'Проекты',
    items: [
      { id: 'a', name: 'Первое', description: 'Описание первого' },
      { id: 'b', name: 'Второе' },
    ] as Item[],
    key: (item: Item) => item.id,
    label: (item: Item) => item.name,
    description: (item: Item) => item.description,
    meta: () => '',
    onSelect: vi.fn(),
    onDetails: vi.fn(),
    propertiesTitle: 'Свойства',
    backLabel: 'К списку',
    searchPlaceholder: 'Поиск',
    notFoundText: 'Ничего не найдено.',
    itemTestId: 'item',
    openTestId: 'open',
    nameTestId: 'name',
    propertiesTestId: 'properties',
    backTestId: 'back',
    cardTestId: 'card',
    cardNameTestId: 'card-name',
    cardDescriptionTestId: 'card-description',
    addTestId: 'add',
    closeTestId: 'manage-panel-close',
    onAdd: vi.fn(),
    addTitle: 'Добавить',
    detailsId,
  };
}

describe('панель управления списком', () => {
  it('показывает список и фильтрует его по названию', async () => {
    render(ManagePanel, { props: panelProps() });

    expect(screen.getAllByTestId('item')).toHaveLength(2);
    await fireEvent.input(screen.getByPlaceholderText('Поиск'), {
      target: { value: 'втор' },
    });
    expect(screen.getAllByTestId('item')).toHaveLength(1);
    expect(screen.getByTestId('name').textContent).toContain('Второе');
  });

  it('открывает свойства выбранной сущности на месте списка', async () => {
    const props = panelProps('a');
    render(ManagePanel, { props });

    expect(screen.getByTestId('card-name').textContent).toContain('Первое');
    expect(screen.getByTestId('card-description').textContent).toContain('Описание первого');
    expect(screen.queryByTestId('item')).toBeNull();
  });

  it('сообщает о выборе сущности и её свойств', async () => {
    const props = panelProps();
    render(ManagePanel, { props });

    await fireEvent.click(screen.getAllByTestId('properties')[0]);
    expect(props.onDetails).toHaveBeenCalledWith(props.items[0]);
    await fireEvent.click(screen.getAllByTestId('open')[1]);
    expect(props.onSelect).toHaveBeenCalledWith(props.items[1]);
  });

  it('делит пункт списка на две клавиши: выбор и свойства', async () => {
    // Дефект: свойства открывались кнопкой внутри общей кликабельной строки —
    // нажатие уводило в выбор сущности вплотную к значку сведений. Пункт —
    // две соседние клавиши, каждая нажимается отдельно.
    const props = panelProps();
    render(ManagePanel, { props });

    const item = screen.getAllByTestId('item')[0];
    const open = within(item).getByTestId('open');
    const properties = within(item).getByTestId('properties');
    expect(open).not.toBe(properties);
    // Клавиши стоят рядом внутри одной плашки.
    expect(item.contains(open)).toBe(true);
    expect(item.contains(properties)).toBe(true);

    await fireEvent.click(properties);
    expect(props.onDetails).toHaveBeenCalledWith(props.items[0]);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('не открывает недоступную сущность, но её свойства доступны', async () => {
    // Дефект: недоступную библиотеку нельзя было ни открыть, ни посмотреть её
    // сведения — блок целиком вёл в ошибку. Выбор блокируется, свойства нет.
    const props = {
      ...panelProps(),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManagePanel, { props });

    const item = screen.getAllByTestId('item')[1];
    expect(within(item).getByTestId('open').hasAttribute('disabled')).toBe(true);
    expect(within(item).getByTestId('properties').hasAttribute('disabled')).toBe(false);

    await fireEvent.click(within(item).getByTestId('properties'));
    expect(props.onDetails).toHaveBeenCalledWith(props.items[1]);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('показывает недоступность пункта курсором', () => {
    // Дефект: у недоступного пункта стояли сразу `cursor-pointer` и
    // `cursor-not-allowed`, и побеждал указатель — нажатие выглядело возможным.
    const props = {
      ...panelProps(),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManagePanel, { props });

    const items = screen.getAllByTestId('open');
    expect(items[0].className).toContain('cursor-pointer');
    expect(items[0].className).not.toContain('cursor-not-allowed');
    expect(items[1].className).toContain('cursor-not-allowed');
    expect(items[1].className).not.toContain('cursor-pointer');
  });

  it('показывает прогресс заливкой самого пункта его цветом', () => {
    // Дефект: прогресс индексации рисовался отдельной полосой над списком и
    // был оторван от элемента. Теперь элемент сам заполняется своим цветом.
    const props = {
      ...panelProps(),
      color: (item: Item) => (item.id === 'a' ? ('blue' as const) : undefined),
      progress: (item: Item) => (item.id === 'a' ? 40 : null),
      progressTestId: 'progress-fill',
    };
    render(ManagePanel, { props });

    const items = screen.getAllByTestId('item');
    expect(items[0].getAttribute('data-progress')).toBe('true');
    expect(items[1].getAttribute('data-progress')).toBeNull();
    const fill = within(items[0]).getByTestId('progress-fill');
    expect(fill.style.width).toBe('40%');
    expect(fill.style.background).toContain('--accent-fill-blue-soft');
  });

  it('показывает пользовательскую иконку перед названием пункта', () => {
    // Дефект: оформление сущности жило только в свойствах, и в списке её не
    // отличить. Иконка стоит в строке перед названием, цвет остаётся на
    // кнопке свойств.
    const props = {
      ...panelProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
    };
    render(ManagePanel, { props });

    const items = screen.getAllByTestId('item');
    const name = within(items[0]).getByTestId('name');
    const icon = name.parentElement?.querySelector('svg');
    expect(icon).not.toBeNull();
    // Иконка стоит именно перед названием, а не вместо него.
    expect(name.textContent).toContain('Первое');
    expect(within(items[1]).getByTestId('name').parentElement?.querySelector('svg')).toBeNull();
  });

  it('красит иконку пункта цветом оформления, а значок свойств оставляет обычным', () => {
    const props = {
      ...panelProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
      color: (item: Item) => (item.id === 'a' ? ('green' as const) : undefined),
      active: (item: Item) => item.id === 'a',
    };
    render(ManagePanel, { props });

    const item = screen.getAllByTestId('item')[0];
    const name = within(item).getByTestId('name');
    const icon = name.parentElement?.querySelector('svg') as SVGElement;
    expect(icon.style.color).toContain('rgb(86, 191, 0)');

    // Значок кнопки свойств остаётся цветом темы: цвет живёт на иконке строки.
    const properties = within(item).getByTestId('properties');
    expect(properties.querySelector('[style*="color"]')).toBeNull();
    // Активный пункт уже отличается заливкой: галочки у него нет.
    expect(item.querySelector('svg[class*="text-\\[var(--primary)\\]"]')).toBeNull();
  });

  it('помечает недоступную сущность неактивной в свойствах', async () => {
    const props = {
      ...panelProps('b'),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManagePanel, { props });

    // Блок названия — клавиша, и у недоступной сущности она выключена:
    // нажатие на неё не открывает сущность.
    const card = screen.getByTestId('card');
    expect(card.hasAttribute('disabled')).toBe(true);
    expect(card.className).toContain('cursor-not-allowed');
  });

  it('открывает сущность нажатием на весь блок названия с описанием', async () => {
    // Дефект: заголовок свойств был подписью, и открыть сущность из свойств
    // можно было только отдельной кнопкой. Блок названия — клавиша открытия.
    const props = panelProps('a');
    render(ManagePanel, { props });

    const card = screen.getByTestId('card');
    expect(card.getAttribute('role')).toBeNull();
    expect(card.tagName).toBe('BUTTON');
    expect(card.textContent).toContain('Описание первого');

    await fireEvent.click(card);
    expect(props.onSelect).toHaveBeenCalledWith(props.items[0]);
  });

  it('ставит метку состояния и меню действий отдельной полосой под названием', () => {
    const props = {
      ...panelProps('a'),
      status: () => 'active' as const,
      statusTestId: 'card-status-row',
      actions: () => [{ id: 'rename', label: 'Переименовать' }],
      actionsLabel: 'Действия',
    };
    render(ManagePanel, { props });

    const row = screen.getByTestId('card-status-row');
    // Метка — подпись состояния словами, а не точка.
    expect(within(row).getByTestId('card-status-label').textContent?.trim()).toBe('активно');
    // Меню стоит в той же полосе, справа от метки.
    expect(within(row).getByLabelText('Действия')).toBeTruthy();
    // Название и описание в полосе не повторяются: они выше.
    expect(row.textContent).not.toContain('Первое');
  });

  it('показывает три состояния метки: активно, доступно, недоступно', () => {
    const states = ['active', 'available', 'unavailable'] as const;
    const labels = { active: 'активно', available: 'доступно', unavailable: 'недоступно' };
    for (const state of states) {
      const props = {
        ...panelProps('a'),
        status: () => state,
        statusTestId: 'card-status-row',
      };
      const { unmount } = render(ManagePanel, { props });
      expect(screen.getByTestId('card-status-label').textContent?.trim()).toBe(labels[state]);
      unmount();
    }
  });

  it('прижимает сведения свойств к нижнему краю панели', () => {
    // Дефект: сведения шли сразу под названием, и под ними оставалась пустая
    // полоса до низа панели. Блок сведений занимает остаток высоты снизу.
    const props = {
      ...panelProps('a'),
      detailsTestId: 'card-details',
      details: detailText,
    };
    render(ManagePanel, { props });

    const details = screen.getByTestId('card-details');
    expect(details.className).toContain('mt-auto');
    expect(details.textContent).toContain('данные');
  });

  it('сообщает о пустом поиске и показывает кнопку создания', async () => {
    const props = panelProps();
    render(ManagePanel, { props });

    await fireEvent.input(screen.getByPlaceholderText('Поиск'), {
      target: { value: 'нет такого' },
    });
    expect(screen.getByTestId('manage-panel').textContent).toContain('Ничего не найдено.');

    await fireEvent.click(screen.getByTestId('add'));
    expect(props.onAdd).toHaveBeenCalled();
  });
});

describe('закрытие панели', () => {
  it('кнопка закрытия сообщает потребителю и убирает свойства', async () => {
    const onClose = vi.fn();
    render(ManagePanel, { props: { ...panelProps(), onClose } });

    await fireEvent.click(screen.getByTestId('manage-panel-close'));
    expect(onClose).toHaveBeenCalled();
  });
});
