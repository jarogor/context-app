import { fireEvent, render, screen } from '@testing-library/svelte';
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
