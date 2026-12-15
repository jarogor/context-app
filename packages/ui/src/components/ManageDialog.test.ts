import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import ManageDialog from './ManageDialog.svelte';

/** Элемент окна в тестах. */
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

/** Общие свойства окна: две сущности и заглушки обработчиков. */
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
    // Дефект: свойства открывались кнопкой внутри общей кликабельной строки —
    // нажатие уводило в выбор сущности вплотную к значку сведений. Пункт —
    // две соседние клавиши, каждая нажимается отдельно.
    const props = dialogProps();
    render(ManageDialog, { props });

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
    // Дефект: у недоступного пункта стояли сразу `cursor-pointer` и
    // `cursor-not-allowed`, и побеждал указатель — нажатие выглядело возможным.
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
    // Дефект: прогресс индексации рисовался отдельной полосой над списком и
    // был оторван от элемента. Теперь элемент сам заполняется своим цветом.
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
    // Дефект: оформление сущности жило только в свойствах, и в списке её не
    // отличить. Иконка стоит в строке перед названием, цвет остаётся на
    // кнопке свойств.
    const props = {
      ...dialogProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
    };
    render(ManageDialog, { props });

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
      ...dialogProps(),
      icon: (item: Item) => (item.id === 'a' ? ('star' as const) : undefined),
      color: (item: Item) => (item.id === 'a' ? ('green' as const) : undefined),
      active: (item: Item) => item.id === 'a',
    };
    render(ManageDialog, { props });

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

  it('помечает недоступную сущность неактивной в свойствах', () => {
    const props = {
      ...dialogProps('b'),
      disabled: (item: Item) => item.id === 'b',
    };
    render(ManageDialog, { props });

    // Блок названия — клавиша, и у недоступной сущности она выключена:
    // нажатие на неё не открывает сущность.
    const card = screen.getByTestId('card');
    expect(card.hasAttribute('disabled')).toBe(true);
    expect(card.className).toContain('cursor-not-allowed');
  });

  it('открывает сущность нажатием на весь блок названия с описанием', async () => {
    // Дефект: заголовок свойств был подписью, и открыть сущность из свойств
    // можно было только отдельной кнопкой. Блок названия — клавиша открытия.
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
    // Дефект: карточка при наведении меняла фон, но подпись оставалась от
    // выбранной заливки и сливалась с ней — на светлой стороне тёмная, на
    // тёмной светлая, а заливка наведения другая.
    render(ManageDialog, {
      props: {
        ...dialogProps('a'),
        cardStyle: () => '--row-ink-selected: #23180a; --row-ink-hover: #f7f3ec',
      },
    });

    const card = screen.getByTestId('card');
    // Наведение задаёт подпись для заливки наведения, а не для выбранной.
    expect(card.className).toContain('hover:text-[var(--row-ink-hover');
    // И без оформления сущности подпись наведения — обычная подпись строки.
    expect(card.className).toContain('hover:text-[var(--row-ink-hover,inherit)]');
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
    // Дефект: сведения шли сразу под названием, и под ними оставалась пустая
    // полоса до низа панели. Блок сведений занимает остаток высоты снизу.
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
    // Дефект: пустой раздел ничего не показывает, и закрытое окно оставило бы
    // человека ни с чем. Пока сущность не выбрана, окно обязательное.
    render(ManageDialog, { props: { ...dialogProps(), required: true } });

    expect(screen.queryByTestId('manage-dialog-close')).toBeNull();
  });

  it('закрывает окно нажатием мимо него', async () => {
    // Дефект: клик мимо окна не закрывал его, а срабатывал в приложении под
    // окном. Нажатие мимо окна только закрывает окно.
    render(ManageDialog, { props: dialogProps() });

    // Подложка окна — затемнённый фон: нажатие по нему закрывает окно и никуда
    // больше не уходит.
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
    // Дефект: возврат занимал всю верхнюю полосу, и промах по ней или по
    // крестику рядом уводил назад. Шапка не нажимается: возвращает только
    // клавиша.
    const props = dialogProps('a');
    render(ManageDialog, { props });

    const back = screen.getByTestId('back');
    expect(back.className).not.toContain('w-full');
    // Рядом с возвратом живёт закрытие — оно вне клавиши возврата.
    expect(screen.getByTestId('manage-dialog-close')).toBeTruthy();

    await fireEvent.click(back);
    expect(screen.getAllByTestId('item')).toHaveLength(2);
  });

  it('активная строка не меняет фон при наведении', async () => {
    // Дефект: активная строка подсвечивалась наведением, как обычная, а её
    // подпись сливалась с новым фоном. Активный пункт уже выбран — наведение
    // на нём ничего не значит.
    render(ManageDialog, { props: { ...dialogProps(), active: (item: Item) => item.id === 'a' } });

    const [active, other] = screen.getAllByTestId('item');
    expect(active.getAttribute('data-active')).toBe('true');

    const activeOpen = within(active).getByTestId('open');
    expect(activeOpen.className).not.toContain('hover:bg-[var(--list-item-hover)]');
    const activeProperties = within(active).getByTestId('properties');
    expect(activeProperties.className).not.toContain('hover:bg-[var(--list-item-hover)]');

    const otherOpen = within(other).getByTestId('open');
    expect(otherOpen.className).toContain('hover:bg-[var(--list-item-hover)]');
  });

  it('подсвечивает активную строку нейтральной ступенью, а не акцентом', () => {
    render(ManageDialog, { props: { ...dialogProps(), active: (item: Item) => item.id === 'a' } });

    const [active] = screen.getAllByTestId('item');
    const activeOpen = within(active).getByTestId('open');
    const activeProperties = within(active).getByTestId('properties');
    expect(activeOpen.className).toContain('bg-[var(--row-selected-surface)]');
    expect(activeProperties.className).toContain('bg-[var(--row-selected-surface)]');
    expect(activeOpen.className).not.toContain('surface-selected');
    expect(activeProperties.className).not.toContain('surface-selected');
  });

  it('элемент и свойства — две отдельные кнопки с разными действиями', async () => {
    // Дефект: наведение строки смешивало две зоны, и строка вела себя одной
    // кнопкой. Выбор и свойства — две соседние клавиши, каждая нажимается
    // отдельно и подсвечивается только под курсором.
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

  it('значок свойств на активной строке красится подписью выбора', () => {
    // Дефект: значок свойств на выбранной строке оставался цветом меты и
    // сливался с акцентной заливкой. Цвет берётся из подписи строки.
    render(ManageDialog, { props: { ...dialogProps(), active: (item: Item) => item.id === 'a' } });

    const properties = within(screen.getAllByTestId('item')[0]).getByTestId('properties');
    expect(properties.className).toContain('text-[var(--meta-strong-ink');
  });

  it('Escape в поле поиска снимает фокус, а не закрывает окно', async () => {
    // Дефект: Escape при курсоре в поиске закрывал окно, и человек терял
    // список. Первый Escape выходит из поиска, второй — закрывает окно.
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
    // Дефект: у списка не было нижнего отступа, и последний пункт упирался в
    // край окна. Отступ у окна одинаковый со всех сторон.
    render(ManageDialog, { props: dialogProps() });

    expect(screen.getByTestId('manage-dialog-list').className).toContain('pb-4');
  });

  it('при следующем открытии начинает снова со списка', async () => {
    // Дефект: свойства, открытые в прошлый раз, оставались при повторном
    // вызове окна. Каждый вызов — новый: список и пустой поиск.
    const props = { ...dialogProps('a') };
    const { rerender } = render(ManageDialog, { props: { ...props, open: false } });
    await rerender({ ...props, open: true, detailsId: null });

    expect(screen.queryByTestId('card-name')).toBeNull();
    expect(screen.getAllByTestId('item')).toHaveLength(2);
  });
});
