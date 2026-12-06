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

test('свойства библиотеки открываются в панели поверх списка, а не отдельной страницей', async ({
  page,
}) => {
  await showLibraryCard(page);

  // Свойства стоят внутри той же панели: список заменён, каталог справа остаётся.
  const rail = page.getByTestId('library-switcher');
  await expect(rail.getByTestId('library-card')).toBeVisible();
  await expect(rail.getByTestId('library-switcher-list')).toHaveCount(0);
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Название и описание видны в свойствах.
  await expect(rail.getByTestId('library-card')).toContainText('Домашняя');
  await expect(rail.getByTestId('library-card-description')).toContainText('вечером');

  // Возврат к списку — кнопкой вверху панели.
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
  await expect(name).toHaveAttribute('title', 'Свойства библиотеки');
  await name.click();

  await expect(page.getByTestId('library-switcher').getByTestId('library-card')).toBeVisible();
});

test('меню свойств стоит в полосе под названием, справа от метки активности', async ({ page }) => {
  await showLibraryCard(page);

  const layout = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="library-card"]') as HTMLElement;
    const status = document.querySelector('[data-testid="library-card-status"]') as HTMLElement;
    const dot = status?.querySelector('[data-testid="card-status"]') as HTMLElement;
    const menu = status?.querySelector(
      'button[aria-label="Действия с библиотекой"]',
    ) as HTMLElement;
    if (!card || !status || !dot || !menu) {
      return null;
    }
    const cardBox = card.getBoundingClientRect();
    const statusBox = status.getBoundingClientRect();
    const dotBox = dot.getBoundingClientRect();
    const menuBox = menu.getBoundingClientRect();
    return {
      // Полоса состояния идёт под названием, а не на нём.
      statusBelowCard: Math.round(statusBox.top - cardBox.bottom) >= 0,
      menuAtRight: Math.round(statusBox.right - menuBox.right),
      menuVerticallyInside:
        menuBox.top >= statusBox.top - 1 && menuBox.bottom <= statusBox.bottom + 1,
      dotAtLeft: Math.round(dotBox.left - statusBox.left),
      cardIsButton: card.tagName,
    };
  });

  expect(layout).not.toBeNull();
  // Меню — справа в полосе состояния, метка — слева.
  expect(layout!.statusBelowCard).toBe(true);
  expect(layout!.menuAtRight).toBeLessThanOrEqual(16);
  expect(layout!.menuVerticallyInside).toBe(true);
  expect(layout!.dotAtLeft).toBeLessThanOrEqual(16);
  // Название с описанием — клавиша открытия сущности.
  expect(layout!.cardIsButton).toBe('BUTTON');
});

test('метка активности библиотек: кружок, как у проектов', async ({ page }) => {
  // Дефект: у каждой доступной библиотеки стояла подпись «загружена», и
  // активную нельзя было отличить от остальных. Метка — точка состояния:
  // зелёная активна, серая не активна, красная недоступна.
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

  /** Цвет точки в свойствах библиотеки с заданным названием. */
  const dotOf = async (name: string) => {
    const item = page.getByTestId('library-switcher-item').filter({ hasText: name });
    await item.getByTestId('library-properties-open').click();
    const dot = page.getByTestId('library-card-status').getByTestId('card-status');
    await expect(dot).toBeVisible();
    const state = await dot.evaluate((el) => ({
      tone: el.getAttribute('data-tone'),
      color: getComputedStyle(el).backgroundColor,
      text: el.textContent,
    }));
    await page.getByTestId('library-details-back').click();
    return state;
  };

  const active = await dotOf('Домашняя');
  expect(active.tone).toBe('active');
  expect(active.text).toBe('');

  const missing = await dotOf('Пропавшая');
  expect(missing.tone).toBe('unavailable');

  // Подписи «загружена» больше нет ни у одной записи.
  await expect(page.getByText('загружена')).toHaveCount(0);
});
