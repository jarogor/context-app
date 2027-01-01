import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import ManageDialog from './ManageDialog.svelte';
import { ACCENT_COLOR_SWATCHES } from '../accent';

interface Item {
  id: string;
  name: string;
  description?: string;
}

const detailText = createRawSnippet(() => ({
  render: () => '<span>данные</span>',
}));

function dialogProps(detailsId: string | null = null) {
  return {
    open: true,
    testId: 'manage-dialog',
    title: 'Проекты',
    dialogLabel: 'Выбор проекта',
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
    listTestId: 'manage-dialog-list',
    closeTestId: 'manage-dialog-close',
    onAdd: vi.fn(),
    addTitle: 'Добавить',
    detailsId,
  };
}

describe('окно управления списком', () => {
  it('показывает список и фильтрует его по названию', async () => {
    render(ManageDialog, { props: dialogProps() });

    expect(screen.getAllByTestId('item')).toHaveLength(2);
    await fireEvent.input(screen.getByPlaceholderText('Поиск'), {
      target: { value: 'втор' },
    });
    expect(screen.getAllByTestId('item')).toHaveLength(1);
    expect(screen.getByTestId('name').textContent).toContain('Второе');
  });

  it('открывает свойства выбранной сущности на месте списка', () => {
    const props = dialogProps('a');
    render(ManageDialog, { props });

    expect(screen.getByTestId('card-name').textContent).toContain('Первое');
    expect(screen.getByTestId('card-description').textContent).toContain('Описание первого');
    expect(screen.queryByTestId('item')).toBeNull();
  });

  it('сообщает о выборе сущности и её свойств', async () => {
    const props = dialogProps();
    render(ManageDialog, { props });

    await fireEvent.click(screen.getAllByTestId('properties')[0]);
    expect(props.onDetails).toHaveBeenCalledWith(props.items[0]);
    await fireEvent.click(screen.getAllByTestId('open')[1]);
    expect(props.onSelect).toHaveBeenCalledWith(props.items[1]);
  });

  it('делит пункт списка на две клавиши: выбор и свойства', async () => {
    const props = dialogProps();
    render(ManageDialog, { props });

    const item = screen.getAllByTestId('item')[0];
    const open = within(item).getByTestId('open');
    const properties = within(item).getByTestId('properties');
    expect(open).not.toBe(properties);
    expect(item.contains(open)).toBe(true);
    expect(item.contains(properties)).toBe(true);

    await fireEvent.click(properties);
    expect(props.onDetails).toHaveBeenCalledWith(props.items[0]);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('не открывает недоступную сущность, но её свойства доступны', async () => {
    const props = {
      ...dialogProps(),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManageDialog, { props });

    const item = screen.getAllByTestId('item')[1];
    expect(within(item).getByTestId('open').hasAttribute('disabled')).toBe(true);
    expect(within(item).getByTestId('properties').hasAttribute('disabled')).toBe(false);

    await fireEvent.click(within(item).getByTestId('properties'));
    expect(props.onDetails).toHaveBeenCalledWith(props.items[1]);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('показывает недоступность пункта курсором', () => {
    const props = {
      ...dialogProps(),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManageDialog, { props });

    const items = screen.getAllByTestId('open');
    expect(items[0].className).toContain('cursor-pointer');
    expect(items[0].className).not.toContain('cursor-not-allowed');
    expect(items[1].className).toContain('cursor-not-allowed');
    expect(items[1].className).not.toContain('cursor-pointer');
  });

  it('показывает прогресс заливкой самого пункта его цветом', () => {
    const props = {
      ...dialogProps(),
      color: (item: Item) => (item.id === 'a' ? ('blue' as const) : undefined),
      progress: (item: Item) => (item.id === 'a' ? 40 : null),
      progressTestId: 'progress-fill',
    };
    render(ManageDialog, { props });

    const items = screen.getAllByTestId('item');
    expect(items[0].getAttribute('data-progress')).toBe('true');
    expect(items[1].getAttribute('data-progress')).toBeNull();
    const fill = within(items[0]).getByTestId('progress-fill');
    expect(fill.style.width).toBe('40%');
    expect(fill.style.background).toContain('--accent-fill-blue-soft');
  });

  it('показывает пользовательскую иконку перед названием пункта', () => {
    const props = {
      ...dialogProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
    };
    render(ManageDialog, { props });

    const items = screen.getAllByTestId('item');
    const name = within(items[0]).getByTestId('name');
    const icon = name.parentElement?.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(name.textContent).toContain('Первое');
    expect(within(items[1]).getByTestId('name').parentElement?.querySelector('svg')).toBeNull();
  });

  it('красит иконку пункта цветом оформления, а значок свойств оставляет обычным', () => {
    const props = {
      ...dialogProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
      color: (item: Item) => (item.id === 'a' ? ('green' as const) : undefined),
      active: (item: Item) => item.id === 'a',
    };
    render(ManageDialog, { props });

    const item = screen.getAllByTestId('item')[0];
    const name = within(item).getByTestId('name');
    const icon = name.parentElement?.querySelector('svg') as SVGElement;
    expect(icon.style.color).toBe('rgb(86, 191, 0)');
    expect(ACCENT_COLOR_SWATCHES.green).toBe('#56bf00');

    const properties = within(item).getByTestId('properties');
    expect(properties.querySelector('[style*="color"]')).toBeNull();
    expect(item.querySelector('svg[class*="text-\\[var(--primary)\\]"]')).toBeNull();
  });

  it('помечает недоступную сущность неактивной в свойствах', () => {
    const props = {
      ...dialogProps('b'),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManageDialog, { props });

    const card = screen.getByTestId('card');
    expect(card.hasAttribute('disabled')).toBe(true);
    expect(card.className).toContain('cursor-not-allowed');
  });

  it('открывает сущность нажатием на весь блок названия с описанием', async () => {
    const props = dialogProps('a');
    render(ManageDialog, { props });

    const card = screen.getByTestId('card');
    expect(card.getAttribute('role')).toBeNull();
    expect(card.tagName).toBe('BUTTON');
    expect(card.textContent).toContain('Описание первого');

    await fireEvent.click(card);
    expect(props.onSelect).toHaveBeenCalledWith(props.items[0]);
  });

  it('перекрашивает подпись при наведении, чтобы не сливалась с заливкой', () => {
    render(ManageDialog, {
      props: {
        ...dialogProps('a'),
        cardStyle: () => '--row-ink-selected: #23180a; --row-ink-hover: #f7f3ec',
      },
    });

    const card = screen.getByTestId('card');
    expect(card.className).toContain('hover:text-[var(--row-ink-hover');
    expect(card.className).toContain('var(--color-base-content)');
  });

  it('ставит метку состояния и меню действий отдельной полосой под названием', () => {
    const props = {
      ...dialogProps('a'),
      status: () => 'active' as const,
      statusTestId: 'card-status-row',
      actions: () => [{ id: 'rename', label: 'Переименовать' }],
      actionsLabel: 'Действия',
    };
    render(ManageDialog, { props });

    const row = screen.getByTestId('card-status-row');
    expect(within(row).getByTestId('card-status-label').textContent?.trim()).toBe('активно');
    expect(within(row).getByLabelText('Действия')).toBeTruthy();
    expect(row.textContent).not.toContain('Первое');
  });

  it('показывает три состояния метки: активно, доступно, недоступно', () => {
    const states = ['active', 'available', 'unavailable'] as const;
    const labels = { active: 'активно', available: 'доступно', unavailable: 'недоступно' };
    for (const state of states) {
      const props = {
        ...dialogProps('a'),
        status: () => state,
        statusTestId: 'card-status-row',
      };
      const { unmount } = render(ManageDialog, { props });
      expect(screen.getByTestId('card-status-label').textContent?.trim()).toBe(labels[state]);
      unmount();
    }
  });

  it('прижимает сведения свойств к нижнему краю окна', () => {
    const props = {
      ...dialogProps('a'),
      detailsTestId: 'card-details',
      details: detailText,
    };
    render(ManageDialog, { props });

    const details = screen.getByTestId('card-details');
    expect(details.className).toContain('mt-auto');
    expect(details.textContent).toContain('данные');
  });

  it('сообщает о пустом поиске и показывает кнопку создания', async () => {
    const props = dialogProps();
    render(ManageDialog, { props });

    await fireEvent.input(screen.getByPlaceholderText('Поиск'), {
      target: { value: 'нет такого' },
    });
    expect(screen.getByTestId('manage-dialog').textContent).toContain('Ничего не найдено.');

    await fireEvent.click(screen.getByTestId('add'));
    expect(props.onAdd).toHaveBeenCalled();
  });
});

describe('окно вместо панели', () => {
  it('закрывается кнопкой закрытия и сообщает потребителю', async () => {
    const onClose = vi.fn();
    render(ManageDialog, { props: { ...dialogProps(), onClose } });

    await fireEvent.click(screen.getByTestId('manage-dialog-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('без текущей сущности не показывает кнопку закрытия: выбор обязателен', () => {
    render(ManageDialog, { props: { ...dialogProps(), required: true } });

    expect(screen.queryByTestId('manage-dialog-close')).toBeNull();
  });

  it('закрывает окно нажатием мимо него', async () => {
    render(ManageDialog, { props: dialogProps() });

    const overlay = document.querySelector('[data-dialog-overlay]') as HTMLElement;
    expect(overlay).toBeTruthy();
    const content = screen.getByTestId('manage-dialog');
    content.getBoundingClientRect = () =>
      ({
        x: 100,
        y: 100,
        left: 100,
        top: 100,
        right: 600,
        bottom: 500,
        width: 500,
        height: 400,
      }) as DOMRect;
    overlay.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        pointerType: 'mouse',
        clientX: 10,
        clientY: 10,
      }),
    );

    await vi.waitFor(() => expect(screen.queryByTestId('manage-dialog')).toBeNull());
  });

  it('не закрывает окно нажатием внутри него', async () => {
    render(ManageDialog, { props: dialogProps() });

    const dialog = screen.getByTestId('manage-dialog');
    await fireEvent.pointerDown(dialog);

    expect(screen.getByTestId('manage-dialog')).toBeTruthy();
  });

  it('возврат к списку — своя клавиша, а не вся шапка свойств', async () => {
    const props = dialogProps('a');
    render(ManageDialog, { props });

    const back = screen.getByTestId('back');
    expect(back.className).not.toContain('w-full');
    expect(back.className).toContain('btn');
    expect(back.className).not.toContain('btn-primary');
    expect(screen.getByTestId('manage-dialog-close')).toBeTruthy();

    await fireEvent.click(back);
    expect(screen.getAllByTestId('item')).toHaveLength(2);
  });

  it('активная строка не меняет фон при наведении', async () => {
    render(ManageDialog, { props: { ...dialogProps(), active: (item: Item) => item.id === 'a' } });

    const [active, other] = screen.getAllByTestId('item');
    expect(active.getAttribute('data-active')).toBe('true');

    const activeOpen = within(active).getByTestId('open');
    expect(activeOpen.className).toContain('bg-selected');
    expect(activeOpen.className).not.toContain('border');
    expect(activeOpen.className).not.toContain('hover:bg-hover');

    const activeProperties = within(active).getByTestId('properties');
    expect(activeProperties.className).toContain('btn-ghost');
    expect(activeProperties.className).toContain('self-stretch');

    const otherOpen = within(other).getByTestId('open');
    expect(otherOpen.className).toContain('hover:bg-hover');
  });

  it('элемент и свойства — две отдельные кнопки с разными действиями', async () => {
    const props = dialogProps();
    render(ManageDialog, { props });

    const item = screen.getAllByTestId('item')[0];
    const open = within(item).getByTestId('open');
    const properties = within(item).getByTestId('properties');

    expect(open.contains(properties)).toBe(false);
    expect(properties.contains(open)).toBe(false);
    expect(within(item).getAllByRole('button')).toHaveLength(2);

    await fireEvent.click(properties);
    expect(props.onDetails).toHaveBeenCalledWith(props.items[0]);
    expect(props.onSelect).not.toHaveBeenCalled();

    await fireEvent.click(open);
    expect(props.onSelect).toHaveBeenCalledWith(props.items[0]);
    expect(props.onDetails).toHaveBeenCalledTimes(1);
  });

  it('кнопка свойств остаётся отдельной видимой кнопкой на активной строке', () => {
    render(ManageDialog, { props: { ...dialogProps(), active: (item: Item) => item.id === 'a' } });

    const properties = within(screen.getAllByTestId('item')[0]).getByTestId('properties');
    expect(properties.className).toContain('btn-ghost');
    expect(properties.className).toContain('self-stretch');
    expect(properties.className).not.toContain('border');
  });

  it('Escape в поле поиска снимает фокус, а не закрывает окно', async () => {
    const onClose = vi.fn();
    render(ManageDialog, { props: { ...dialogProps(), onClose } });

    const search = screen.getByPlaceholderText('Поиск');
    search.focus();
    await fireEvent.keyDown(search, { key: 'Escape' });

    expect(document.activeElement).not.toBe(search);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('manage-dialog')).toBeTruthy();
  });

  it('список не прижат к нижнему краю окна', () => {
    render(ManageDialog, { props: dialogProps() });

    expect(screen.getByTestId('manage-dialog-list').className).toContain('pb-5');
  });

  it('при следующем открытии начинает снова со списка', async () => {
    const props = { ...dialogProps('a') };
    const { rerender } = render(ManageDialog, { props: { ...props, open: false } });
    await rerender({ ...props, open: true, detailsId: null });

    expect(screen.queryByTestId('card-name')).toBeNull();
    expect(screen.getAllByTestId('item')).toHaveLength(2);
  });
});
