import { expect, test } from '@playwright/test';
import { addBookToProject, booksPanel, ensureBooksPanel, hideBooksPanel } from './project-area';

const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => ({
          projects: [
            {
              id: 'ws-1',
              name: 'Проект',
              created_at_millis: 1_700_000_000_000,
              opened_at_millis: 1_700_000_000_000,
              tabs: [],
              active_tab_id: null,
            },
          ],
          active_project_id: 'ws-1',
        }),
        save_projects: () => ({ ok: true }),
        window_open_tabs_limit: () =>
          (
            window as unknown as {
              __TEXTURE_MOCK_OPEN_TABS_LIMIT__?: number;
            }
          ).__TEXTURE_MOCK_OPEN_TABS_LIMIT__ ?? 50,
      },
    };
  }, ACTIVE_LIBRARY);
});

async function setOpenTabsLimit(page: import('@playwright/test').Page, limit: number) {
  await page.addInitScript((value) => {
    (
      window as unknown as { __TEXTURE_MOCK_OPEN_TABS_LIMIT__?: number }
    ).__TEXTURE_MOCK_OPEN_TABS_LIMIT__ = value;
  }, limit);
}

function row(page: import('@playwright/test').Page, title: string) {
  return booksPanel(page).locator('[data-testid="open-books-item"]', { hasText: title });
}

function tooltip(page: import('@playwright/test').Page, label: string) {
  return page.locator(`[title]:has([aria-label="${label}"])`);
}

async function addBook(page: import('@playwright/test').Page, title: string) {
  await addBookToProject(page, new RegExp(title));
}

async function duplicateActive(page: import('@playwright/test').Page, times: number) {
  await ensureBooksPanel(page);
  const panel = booksPanel(page);
  for (let index = 0; index < times; index += 1) {
    const active = panel.locator('[data-testid="open-books-item"][data-active="true"]');
    await active.getByLabel('Оформление вкладки').click();
    await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  }
}

test('полоса области показывает номер и название; путь — в меню вкладки', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const head = page.getByTestId('project-pane-head');
  await expect(head).toBeVisible();
  await expect(head).toHaveText(/1\s+Демо-книга/);

  await expect(page.getByTestId('project-pane-foot')).toHaveCount(0);
  await booksPanel(page).getByLabel('Оформление вкладки').click();
  await expect(page.getByRole('menuitem', { name: 'Скопировать путь' })).toBeVisible();
});

test('на полосе вкладки имя вкладки, а без него — название книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const active = page.getByTestId('project-pane-head');
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');

  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await page.getByLabel('Название вкладки').fill('Черновик');
  await page.getByLabel('Сохранить').click();

  await expect(active.getByTestId('project-tab')).toHaveText('Черновик · Демо-книга');
  await expect(active).toHaveAttribute('title', 'Черновик · Демо-книга');
  const row = page.getByTestId('open-books-item').first();
  await expect(row.getByTestId('open-books-item-book')).toHaveText('Демо-книга');
  await expect(row.getByTestId('open-books-item-name')).toHaveText('Черновик');
});

test('пункт меню копирует полный путь книги в буфер обмена', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await booksPanel(page).getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Скопировать путь' }).click();

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('/demo-library/demo-1.epub');
});

test('в приложении нет горизонтальной полосы вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  await expect(page.getByTestId('project-tabs-window')).toHaveCount(0);
  await expect(page.getByTestId('project-tabs-counter')).toHaveCount(0);
  await expect(page.getByTestId('project-tab-item')).toHaveCount(0);
});

test('список вкладок — единственное место со всем составом и открывается кнопкой', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  await expect(booksPanel(page)).toBeVisible();
  await expect(booksPanel(page).getByTestId('open-books-item')).toHaveCount(1);

  await hideBooksPanel(page);
  await ensureBooksPanel(page);
});

test('переключение вкладок в списке меняет активную книгу', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  await expect(page.getByTestId('app-context')).toHaveCount(0);

  await expect(page.getByTestId('project-tab')).toHaveText('Третья книга');

  await row(page, 'Демо-книга').getByRole('button').first().click();

  await expect(page.getByTestId('project-pane-head')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(row(page, 'Демо-книга')).toHaveAttribute('data-active', 'true');
  await expect(row(page, 'Третья книга')).toHaveAttribute('data-active', 'false');
});

test('закрытие активной вкладки требует подтверждения и активирует соседнюю', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  await row(page, 'Третья книга').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Закрыть вкладку' }).click();

  await expect(page.getByTestId('project-tab-close-question')).toHaveCount(0);
  await expect(page.getByTestId('open-books-item')).toHaveCount(1);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
});

test('дублирование вкладки создаёт независимую вкладку', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 1);

  await expect(page.getByTestId('open-books-item')).toHaveCount(2);
  await expect(page.getByTestId('project-pane-head')).toHaveText(/^2\s/);
});

test('переключение вкладки в списке подводит активную строку в видимую часть', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 600 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 8);

  const panel = booksPanel(page);
  const list = page.getByTestId('open-books-list');
  await expect(list).toBeVisible();

  await expect.poll(async () => await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

  await panel
    .locator('[data-testid="open-books-item"]')
    .first()
    .getByRole('button')
    .first()
    .click();

  await expect
    .poll(async () => {
      const found = await panel
        .locator('[data-testid="open-books-item"][data-active="true"]')
        .boundingBox();
      const view = await list.boundingBox();
      if (!found || !view) {
        return false;
      }
      return found.y >= view.y - 1 && found.y + found.height <= view.y + view.height + 1;
    })
    .toBe(true);
});

test('закрытие последней вкладки показывает пустое состояние', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  await row(page, 'Демо-книга').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Закрыть вкладку' }).click();

  await expect(page.getByTestId('project-empty')).toBeVisible();
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
  await expect(page.getByTestId('open-books-item')).toHaveCount(0);
});

test('позиция чтения сохраняется при переключении вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Первый абзац книги.'),
  ).toBeVisible();
  const iframe = activePage(page).locator('iframe[title="Содержимое книги"]');
  const box = await iframe.boundingBox();
  if (!box) {
    throw new Error('область чтения не найдена');
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 1500);
  await expect
    .poll(async () => {
      const text = await page.getByTestId('reader-progress').textContent();
      return Number.parseInt(text ?? '0', 10);
    })
    .toBeGreaterThan(0);
  const savedProgress = Number.parseInt(
    (await page.getByTestId('reader-progress').textContent()) ?? '0',
    10,
  );

  await addBook(page, 'Третья книга');
  await row(page, 'Демо-книга').getByRole('button').first().click();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await expect(page.getByTestId('reader-progress')).toHaveText(`${savedProgress}%`);
});

test('вкладки остаются открытыми при переключении', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  await expect(page.getByTestId('project-tab-page')).toHaveCount(2);
  await expect(activePage(page)).toHaveCount(1);

  await row(page, 'Демо-книга').getByRole('button').first().click();

  await expect(page.getByTestId('project-tab-page')).toHaveCount(2);
  await expect(page.locator('[data-testid="project-tab-page"][data-active="false"]')).toHaveCount(
    1,
  );
});

function activePage(page: import('@playwright/test').Page) {
  return page.locator('[data-testid="project-tab-page"][data-active="true"]');
}

async function openSettings(page: import('@playwright/test').Page) {
  await page.getByLabel('Настройки', { exact: true }).click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
}

async function closeSettings(page: import('@playwright/test').Page) {
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('settings-page')).toBeHidden();
}

async function saveOpenTabsLimit(page: import('@playwright/test').Page, limit: number) {
  const settings = page.getByTestId('settings-page');
  await settings.getByLabel('Лимит открытых вкладок').fill(String(limit));
  await settings.getByTestId('settings-save').click();
}

test('при лимите, равном числу вкладок, открытие и дублирование заблокированы', async ({
  page,
}) => {
  await setOpenTabsLimit(page, 1);
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await expect(page.getByTestId('open-books-item')).toHaveCount(1);

  const add = page.getByLabel('Добавить книгу');
  await expect(add).toBeDisabled();
  await expect(page.getByLabel('Открыть файл с диска')).toBeDisabled();
  await expect(page.getByLabel('Дублировать вкладку')).toHaveCount(0);

  await expect(tooltip(page, 'Добавить книгу')).toHaveAttribute(
    'title',
    'Достигнут лимит открытых вкладок',
  );
  await expect(add).not.toHaveClass(/text-error/);
});

test('уменьшение лимита сохраняет вкладки и помечает превышение', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  await openSettings(page);
  await saveOpenTabsLimit(page, 1);
  await closeSettings(page);

  await expect(page.getByTestId('open-books-item')).toHaveCount(2);
  const add = page.getByLabel('Добавить книгу');
  await expect(add).toBeDisabled();
  await expect(page.getByLabel('Открыть файл с диска')).toBeDisabled();
  await expect(tooltip(page, 'Добавить книгу')).toHaveAttribute(
    'title',
    'Превышен лимит открытых вкладок',
  );
  await expect(add).toHaveClass(/text-error/);

  await openSettings(page);
  await saveOpenTabsLimit(page, 5);
  await closeSettings(page);

  await expect(add).toBeEnabled();
  await expect(add).not.toHaveClass(/text-error/);
  await expect(tooltip(page, 'Добавить книгу')).toHaveAttribute('title', 'Добавить книгу');
  await expect(page.getByLabel('Дублировать вкладку')).toHaveCount(0);
});

test('перетаскивание в списке меняет порядок и нумерацию вкладок', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 2);

  const panel = booksPanel(page);
  const items = panel.getByTestId('open-books-item');
  const firstId = await items.nth(0).getAttribute('data-tab-id');
  const secondId = await items.nth(1).getAttribute('data-tab-id');
  const thirdId = await items.nth(2).getAttribute('data-tab-id');

  const from = await items.nth(0).boundingBox();
  const to = await items.nth(1).boundingBox();
  if (!from || !to) {
    throw new Error('строки не найдены');
  }
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 20, { steps: 10 });
  await page.mouse.up();

  await expect
    .poll(async () =>
      panel.getByTestId('open-books-item').evaluateAll((els) => els.map((e) => e.dataset.tabId)),
    )
    .toEqual([secondId, firstId, thirdId]);
  await expect(panel.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);
  await expect(page.locator('html')).not.toHaveAttribute('data-dragging');
});

test('перенос показывает будущий порядок, набросок и отменяется по Escape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 2);

  const panel = booksPanel(page);
  const items = panel.getByTestId('open-books-item');
  const before = await items.evaluateAll((els) =>
    els.map((element) => (element as HTMLElement).dataset.tabId),
  );

  const from = await items.nth(0).boundingBox();
  const to = await items.nth(2).boundingBox();
  if (!from || !to) {
    throw new Error('строки не найдены');
  }

  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 20, { steps: 12 });

  await expect(page.locator('html')).toHaveCSS('cursor', 'ns-resize');

  await expect
    .poll(async () =>
      items.evaluateAll((els) => els.map((element) => (element as HTMLElement).dataset.tabId)),
    )
    .toEqual([before[1], before[2], before[0]]);

  const draft = panel.locator('[data-dragging="true"]');
  await expect(draft).toHaveCount(1);
  await expect(draft).toHaveClass(/drag-draft/);
  await expect(page.getByTestId('project-pane-head')).toHaveText(/^2\s/);

  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect
    .poll(async () =>
      items.evaluateAll((els) => els.map((element) => (element as HTMLElement).dataset.tabId)),
    )
    .toEqual(before);
  await expect(panel.locator('[data-dragging="true"]')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-dragging');
});

test('перестановка вкладок не перезагружает книги', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 1);
  const panel = booksPanel(page);
  const items = panel.getByTestId('open-books-item');
  await expect(items).toHaveCount(2);
  const framesBefore = page.locator('[data-testid="project-tab-page"] iframe');
  await expect(framesBefore).toHaveCount(1);
  const beforeFrame = await framesBefore.first().elementHandle();
  const beforeChild = await beforeFrame?.contentFrame();
  expect(beforeChild).not.toBeNull();
  await expect(beforeChild!.locator('body')).toContainText('Первый абзац книги.');

  const from = await items.nth(0).boundingBox();
  const to = await items.nth(1).boundingBox();
  if (!from || !to) {
    throw new Error('строки не найдены');
  }
  const ids = await items.evaluateAll((elements) =>
    elements.map((element) => (element as HTMLElement).dataset.tabId ?? ''),
  );
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 20, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      items.evaluateAll((elements) =>
        elements.map((element) => (element as HTMLElement).dataset.tabId),
      ),
    )
    .toEqual([ids[1], ids[0]]);

  const frames = page.locator('[data-testid="project-tab-page"] iframe');
  await expect(frames).toHaveCount(1);
  const afterFrame = await frames.first().elementHandle();
  const afterChild = await afterFrame?.contentFrame();
  expect(afterChild).not.toBeNull();
  await expect(afterChild!.locator('body')).toContainText('Первый абзац книги.');
});

test('случайный сдвиг не начинает перенос и не оставляет строку серой', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 1);

  const items = booksPanel(page).getByTestId('open-books-item');
  const before = await items.evaluateAll((els) => els.map((e) => e.dataset.tabId));
  const box = await items.nth(0).boundingBox();
  if (!box) {
    throw new Error('строка не найдена');
  }
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 42, box.y + 21);
  await page.mouse.up();

  await expect
    .poll(async () => items.evaluateAll((els) => els.map((e) => e.dataset.tabId)))
    .toEqual(before);
  await expect(items.nth(0)).toHaveCSS('opacity', '1');
  await expect(page.locator('html')).not.toHaveAttribute('data-dragging');
});

test('нажатие на путь файла выбирает вкладку: кликабельна вся строка', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 1);

  const panel = booksPanel(page);
  const path = panel.getByTestId('open-books-item-path').first();
  await path.scrollIntoViewIfNeeded();
  const box = await path.boundingBox();
  if (!box) {
    throw new Error('путь не найден');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  await expect(panel.locator('[data-testid="open-books-item"][data-active="true"]')).toHaveCount(1);
  await expect(panel.getByTestId('open-books-item').first()).toHaveAttribute('data-active', 'true');
});

test('номер на полосе области совпадает со списком и не меняется при поиске', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 2);

  await expect(page.getByTestId('project-pane-head')).toHaveText(/^3\s/);

  await expect(page.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);

  await booksPanel(page).getByLabel('Поиск по вкладкам').fill('Демо');
  await expect(page.getByTestId('open-books-item')).toHaveCount(3);
  await expect(page.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);
  await expect(page.getByTestId('project-pane-head')).toHaveText(/^3\s/);
});

test('длинное описание вкладки видно полностью', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  const long =
    'Сравнение глав первой и второй части, заметки о развитии аргумента, ' +
    'переклички с источниками и предварительные выводы по всему тексту книги.';

  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить описание' }).click();
  await page.getByLabel('Описание вкладки').fill(long);
  await page.getByLabel('Сохранить').click();

  const description = panel.getByTestId('open-books-item-description');
  await expect(description).toHaveText(long);

  const metrics = await description.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientHeight).toBeGreaterThan(20);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
});

test('правка оформления вкладки видна и в списке, и на панели активной вкладки', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await page.getByLabel('Название вкладки').fill('Черновик');
  await page.getByLabel('Сохранить').click();

  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить описание' }).click();
  await page.getByLabel('Описание вкладки').fill('сравнение глав');
  await page.getByLabel('Сохранить').click();

  await panel.getByLabel('Оформление вкладки').click();
  await page.getByTestId('menu-icon-star').click();

  await expect(panel.getByRole('button', { name: /Черновик/ })).toBeVisible();
  await expect(panel.getByTestId('open-books-item-book')).toHaveText('Демо-книга');
  await expect(panel.getByTestId('open-books-item-name')).toHaveText('Черновик');
  await expect(panel.getByTestId('open-books-item-description')).toHaveText('сравнение глав');

  const active = page.getByTestId('project-pane-head');
  await expect(active.getByTestId('project-tab')).toHaveText('Черновик · Демо-книга');
  await expect(active).toHaveAttribute('title', 'Черновик · Демо-книга');
  await expect(active.locator('svg').first()).toBeVisible();
});

test('в пункте панели виден путь к файлу книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const item = booksPanel(page).getByTestId('open-books-item');
  await expect(item.getByTestId('open-books-item-path')).toHaveText('/demo-library/demo-1.epub');
  await expect(item.locator('span[title="/demo-library/demo-1.epub"]')).toHaveCount(1);
});

test('цвет вкладки виден и в списке, и на панели активной вкладки', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByTestId('menu-color-blue').click();

  const head = page.getByTestId('project-pane-head');
  await expect(head).toHaveAttribute('style', /--tab-mark-fill/);
  await expect(panel.getByLabel('Оформление вкладки')).toHaveAttribute(
    'style',
    /--accent-fill-blue/,
  );

  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Сбросить все изменения' }).click();

  await expect(head).not.toHaveAttribute('style', /--tab-mark-fill/);
  await expect(panel.getByLabel('Оформление вкладки')).not.toHaveAttribute(
    'style',
    /--accent-fill/,
  );
});

test('поиск по вкладкам фильтрует список и не меняет состав', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  await expect(panel.locator('li')).toHaveCount(2);

  await panel.getByLabel('Поиск по вкладкам').fill('Третья');
  await expect(panel.locator('li')).toHaveCount(1);
  await expect(panel.getByRole('button', { name: /Третья книга/ })).toBeVisible();

  await panel.getByLabel('Поиск по вкладкам').fill('нет такой книги');
  await expect(panel.getByTestId('open-books-search-empty')).toBeVisible();
  await expect(page.getByTestId('open-books-item')).toHaveCount(0);
});

test('правка имени открывается снова после отмены', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await expect(page.getByLabel('Название вкладки')).toBeVisible();
  await page.getByLabel('Отмена').click();
  await expect(page.getByLabel('Название вкладки')).toBeHidden();

  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await expect(page.getByLabel('Название вкладки')).toBeVisible();
});

test('панель стоит рядом с книгой при любом размере окна', async ({ page }) => {
  for (const width of [1400, 1200, 1040]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await addBook(page, 'Демо-книга');

    const panel = booksPanel(page);
    const panelBox = await panel.boundingBox();
    const reading = await page.getByTestId('project-reading').boundingBox();
    const barBox = await page.getByTestId('book-bar').boundingBox();
    expect(panelBox, `окно ${width}`).not.toBeNull();
    expect(reading, `окно ${width}`).not.toBeNull();
    expect(barBox, `окно ${width}`).not.toBeNull();

    expect(
      Math.abs(panelBox!.x + panelBox!.width - reading!.x),
      `окно ${width}`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(panelBox!.y + panelBox!.height - barBox!.y),
      `окно ${width}`,
    ).toBeLessThanOrEqual(1);
  }
});

test('шапка одной высоты у всех панелей проекта', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const heights: Record<string, number> = {};

  async function headerHeight(testId: string) {
    const panel = page.getByTestId(testId);
    await expect(panel).toBeVisible();
    const box = await panel.getByTestId('side-panel-header').boundingBox();
    if (!box) {
      throw new Error(`у панели ${testId} нет шапки`);
    }
    return box.height;
  }

  heights.books = await headerHeight('open-books-panel');
  await hideBooksPanel(page);

  await page.getByTestId('project-notes-toggle').click();
  heights.notes = await headerHeight('notes-panel');
  await page.getByTestId('project-notes-toggle').click();

  await page.getByTestId('project-properties-toggle').click();
  heights.properties = await headerHeight('properties-panel');
  await page.getByTestId('project-properties-toggle').click();

  await page.getByTestId('reader-search-toggle').click();
  heights.search = await headerHeight('search-panel');

  for (const [name, height] of Object.entries(heights)) {
    expect(Math.abs(height - heights.books), `шапка панели ${name}`).toBeLessThanOrEqual(1);
  }
});

test('вкладки слева и заметки справа видны одновременно', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  await expect(booksPanel(page)).toBeVisible();

  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(booksPanel(page)).toBeVisible();

  const books = await booksPanel(page).boundingBox();
  const notes = await page.getByTestId('notes-panel').boundingBox();
  const reading = await page.getByTestId('project-reading').boundingBox();
  expect(books).not.toBeNull();
  expect(notes).not.toBeNull();
  expect(reading).not.toBeNull();
  expect(books!.x + books!.width).toBeLessThanOrEqual(reading!.x);
  expect(notes!.x).toBeGreaterThanOrEqual(reading!.x + reading!.width);

  expect(Math.abs(books!.width - notes!.width)).toBeLessThanOrEqual(1);

  await page.getByTestId('project-properties-toggle').click();
  await expect(page.getByTestId('properties-panel')).toBeVisible();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);
  await expect(booksPanel(page)).toBeVisible();
});

test('в списке вкладок формат книги виден вместо иконки каталога', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const item = booksPanel(page).getByTestId('open-books-item').first();
  await expect(item.getByTestId('open-books-item-path-badge')).toHaveText('EPUB');
  await expect(item.getByTestId('open-books-item-path')).toContainText('/');
});

test('на панели активной вкладки действия над книгой стоят справа', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const actions = await page.getByTestId('project-tabs-actions').boundingBox();
  const name = await page.getByTestId('project-header-name').boundingBox();
  expect(actions).not.toBeNull();
  expect(name).not.toBeNull();
  expect(actions!.x).toBeGreaterThan(name!.x);
  const bar = await page.getByTestId('project-tabs').boundingBox();
  expect(actions!.x + actions!.width).toBeGreaterThan(bar!.x + bar!.width - 40);

  await expect(page.getByTestId('project-notes-toggle')).toBeVisible();
  await expect(page.getByTestId('project-properties-toggle')).toBeVisible();
  await expect(page.getByTestId('project-focus-toggle')).toBeVisible();
  await expect(page.getByLabel('Добавить книгу')).toBeVisible();
  await expect(page.getByLabel('Открыть файл с диска')).toBeVisible();
});

test('открытие книги стоит в панели вкладок, действия над книгой — сверху', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = await booksPanel(page).boundingBox();
  const add = await booksPanel(page).getByLabel('Добавить книгу').boundingBox();
  const file = await booksPanel(page).getByLabel('Открыть файл с диска').boundingBox();
  expect(panel).not.toBeNull();
  expect(add).not.toBeNull();
  expect(file).not.toBeNull();
  expect(add!.x).toBeGreaterThanOrEqual(panel!.x);
  expect(file!.x + file!.width).toBeLessThanOrEqual(panel!.x + panel!.width + 1);

  const bar = page.getByTestId('project-tabs');
  await expect(bar.getByLabel('Добавить книгу')).toHaveCount(0);
  await expect(bar.getByTestId('project-notes-toggle')).toBeVisible();
  await expect(bar.getByTestId('project-properties-toggle')).toBeVisible();
});

test('высота панели совпадает с кнопками действий на любом масштабе окна', async ({ page }) => {
  for (const width of [1280, 1500, 2000]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await addBook(page, 'Демо-книга');

    const heights = await page.evaluate(() => {
      const height = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? Math.round(el.getBoundingClientRect().height * 100) / 100 : null;
      };
      return {
        bar: height('[data-testid="project-tabs"]'),
        note: height('[data-testid="project-notes-toggle"]'),
        add: height('[data-testid="project-tabs-actions"] button'),
        focus: height('[data-testid="project-focus-toggle"]'),
      };
    });

    expect(heights.bar, `окно ${width}: панель`).not.toBeNull();
    expect(heights.bar! - heights.note!, `окно ${width}: поля вокруг кнопки`).toBeGreaterThan(0);
    expect(heights.note, `окно ${width}: заметки и добавление`).toBe(heights.add);
    expect(heights.note, `окно ${width}: заметки и чтение`).toBe(heights.focus);
  }
});

test('панель активной вкладки не сдвигается при открытии панелей', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const before = await page.getByTestId('project-tabs').boundingBox();
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  const after = await page.getByTestId('project-tabs').boundingBox();

  expect(before).not.toBeNull();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(after!.height - before!.height)).toBeLessThanOrEqual(1);
});
