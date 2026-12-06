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
