import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/** Оформленная библиотека в истории: название, описание, иконка и цвет. */
const DECORATED_LIBRARY = {
  path: '/demo-library',
  provider: 'books-source',
  provider_name: 'books-source',
  added_at_millis: 1_700_000_000_000,
  available: true,
  name: 'Домашняя',
  description: 'Книги для чтения вечером.',
  icon: 'star',
  color: 'blue',
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript((entry) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => null,
        library_history_list: () => ({ entries: [entry] }),
      },
    };
  }, DECORATED_LIBRARY);
});

/** Открытие свойств библиотеки в панели слева. */
async function showLibraryCard(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);
  await page
    .getByTestId('library-switcher-item')
    .first()
    .getByTestId('library-properties-open')
    .click();
  await expect(page.getByTestId('library-card')).toBeVisible();
}

test('свойства библиотеки открываются в окне поверх списка, а не отдельной страницей', async ({
  page,
}) => {
  await showLibraryCard(page);

  // Свойства стоят внутри того же окна: список заменён, каталог остаётся.
  const rail = page.getByTestId('library-switcher');
  await expect(rail.getByTestId('library-card')).toBeVisible();
  await expect(rail.getByTestId('library-switcher-list')).toHaveCount(0);
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Название и описание видны в свойствах.
  await expect(rail.getByTestId('library-card')).toContainText('Домашняя');
  await expect(rail.getByTestId('library-card-description')).toContainText('вечером');

  // Возврат к списку — кнопкой вверху окна.
  await rail.getByTestId('library-details-back').click();
  await expect(rail.getByTestId('library-switcher-list')).toBeVisible();
  await expect(rail.getByTestId('library-card')).toHaveCount(0);
});

test('название библиотеки в шапке открывает свойства активной библиотеки', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Название библиотеки стоит в шапке на месте прежней кнопки свойств и само
  // открывает свойства активной библиотеки.
  const name = page.getByTestId('app-bar').getByTestId('app-context-name');
  await expect(name).toBeVisible();
  // Название открывает список библиотек, а свойства — кнопка рядом с ним.
  await expect(name).toHaveAttribute('aria-label', 'Открыть список библиотек');
  await expect(page.getByTestId('app-context-details')).toHaveAttribute(
    'title',
    'Свойства библиотеки',
  );
  await page.getByTestId('app-context-details').click();

  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});

test('меню свойств стоит в полосе под названием, справа от метки состояния', async ({ page }) => {
  await showLibraryCard(page);

  const layout = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="library-card"]') as HTMLElement;
    const status = document.querySelector('[data-testid="library-card-status"]') as HTMLElement;
    const badge = status?.querySelector('[data-testid="card-status"]') as HTMLElement;
    const menu = status?.querySelector(
      'button[aria-label="Действия с библиотекой"]',
    ) as HTMLElement;
    if (!card || !status || !badge || !menu) {
      return null;
    }
    const cardBox = card.getBoundingClientRect();
    const statusBox = status.getBoundingClientRect();
    const badgeBox = badge.getBoundingClientRect();
    const menuBox = menu.getBoundingClientRect();
    return {
      // Полоса состояния идёт под названием, а не на нём.
      statusBelowCard: Math.round(statusBox.top - cardBox.bottom) >= 0,
      menuAtRight: Math.round(statusBox.right - menuBox.right),
      menuVerticallyInside:
        menuBox.top >= statusBox.top - 1 && menuBox.bottom <= statusBox.bottom + 1,
      labelAtLeft: Math.round(badgeBox.left - statusBox.left),
      cardIsButton: card.tagName,
    };
  });

  expect(layout).not.toBeNull();
  // Меню — справа в полосе состояния, метка — слева.
  expect(layout!.statusBelowCard).toBe(true);
  expect(layout!.menuAtRight).toBeLessThanOrEqual(16);
  expect(layout!.menuVerticallyInside).toBe(true);
  expect(layout!.labelAtLeft).toBeLessThanOrEqual(16);
  // Название с описанием — клавиша открытия сущности.
  expect(layout!.cardIsButton).toBe('BUTTON');
});

test('метка состояния библиотек: подпись с тремя состояниями', async ({ page }) => {
  // Дефект: у каждой доступной библиотеки стояла подпись «загружена», и
  // активную нельзя было отличить от остальных. Метка называет состояние
  // словом: активно, доступно, недоступно — как у проектов.
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
        library_history_list: () => ({
          entries: [
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: true,
              name: 'Домашняя',
            },
            {
              path: '/spare-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: true,
              name: 'Запасная',
            },
            {
              path: '/other-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: false,
              name: 'Пропавшая',
            },
          ],
        }),
      },
    };
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  /** Текст метки состояния в свойствах библиотеки с заданным названием. */
  const statusOf = async (name: string) => {
    const item = page.getByTestId('library-switcher-item').filter({ hasText: name });
    await item.getByTestId('library-properties-open').click();
    const status = page.getByTestId('library-card-status').getByTestId('card-status-label');
    await expect(status).toBeVisible();
    const text = (await status.textContent())?.trim() ?? '';
    await page.getByTestId('library-details-back').click();
    return text;
  };

  expect(await statusOf('Домашняя')).toBe('активно');
  expect(await statusOf('Запасная')).toBe('доступно');
  expect(await statusOf('Пропавшая')).toBe('недоступно');

  // Старой подписи нет ни у одной записи.
  await expect(page.getByText('загружена')).toHaveCount(0);
});

test('пункт библиотеки: отдельно выбор, отдельно свойства', async ({ page }) => {
  // Дефект: у недоступной библиотеки не было пути ни открыть её, ни посмотреть
  // сведения. Пункт — две клавиши: выбор слева не нажимается у недоступной,
  // свойства справа открываются всегда.
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => null,
        library_history_list: () => ({
          entries: [
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: true,
              name: 'Домашняя',
            },
            {
              path: '/gone',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1_700_000_000_000,
              available: false,
              name: 'Пропавшая',
            },
          ],
        }),
      },
    };
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  const item = page.getByTestId('library-switcher-item').filter({ hasText: 'Пропавшая' });
  await expect(item.getByTestId('library-open')).toBeDisabled();
  await expect(item.getByTestId('library-properties-open')).toBeEnabled();

  // Свойства недоступной библиотеки читаются.
  await item.getByTestId('library-properties-open').click();
  await expect(page.getByTestId('library-card')).toContainText('Пропавшая');
  await expect(page.getByTestId('library-card-details')).toContainText('отсутствует');

  // Клавиши нажимаются каждая сама: сила нажатия на свойства не выбирает
  // библиотеку и не закрывает панель.
  await expect(page.getByTestId('library-switcher')).toBeVisible();
});

test('сбой открытия библиотеки не показывает подробностей ядра', async ({ page }) => {
  // Дефект: страница печатала текст ошибки вызова плагина и путь каталога.
  // Пользователю — короткое сообщение в панели, подробности — в журнале.
  const INTERNAL = 'вызов плагина runtime завершился ошибкой: путь не является директорией';
  await page.addInitScript((internal) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => null,
        library_history_list: () => ({
          entries: [
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1,
              available: true,
              name: 'Домашняя',
            },
          ],
        }),
        select_source_library: () => {
          throw internal;
        },
      },
    };
  }, INTERNAL);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  await page.getByTestId('library-switcher-item').first().getByTestId('library-open').click();

  // Сообщение стоит в окне, рядом со списком, и называет причину по-человечески.
  const message = page.getByTestId('library-rail-error');
  await expect(message).toBeVisible();
  await expect(message).toContainText('Не удалось открыть библиотеку');
  // Технического текста на странице нет нигде: ни слова о плагинах и путях.
  await expect(
    page.getByText(/вызов плагина|runtime завершился|не является директорией/),
  ).toHaveCount(0);
  // Окно не закрылось: выбор остался перед глазами.
  await expect(page.getByTestId('library-switcher')).toBeVisible();
});
