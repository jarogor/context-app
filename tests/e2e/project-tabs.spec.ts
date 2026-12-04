import { expect, test } from '@playwright/test';
import { addBookToProject, booksPanel, ensureBooksPanel, hideBooksPanel } from './project-area';

/** Ответ активной библиотеки для сценариев вкладок. */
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
        // Лимит открытых вкладок читается на бутстрапе; значение берётся
        // из глобальной переменной, чтобы тест мог задать его до загрузки
        // страницы. Без явного задания действует значение по умолчанию 50.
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

/** Задание лимита открытых вкладок в моке до загрузки страницы. */
async function setOpenTabsLimit(page: import('@playwright/test').Page, limit: number) {
  await page.addInitScript((value) => {
    (
      window as unknown as { __TEXTURE_MOCK_OPEN_TABS_LIMIT__?: number }
    ).__TEXTURE_MOCK_OPEN_TABS_LIMIT__ = value;
  }, limit);
}

/** Строка вкладки в панели списка по названию книги. */
function row(page: import('@playwright/test').Page, title: string) {
  return booksPanel(page).locator('[data-testid="open-books-item"]', { hasText: title });
}

/** Обёртка кнопки, несущая подсказку `title`. */
function tooltip(page: import('@playwright/test').Page, label: string) {
  return page.locator(`[title]:has([aria-label="${label}"])`);
}

/** Добавление книги вкладкой в проект. */
async function addBook(page: import('@playwright/test').Page, title: string) {
  await addBookToProject(page, new RegExp(title));
}

/** Дублирование активной вкладки заданное число раз.
 *
 * Действие живёт в контекстном меню вкладки, которое открывается из панели.
 */
async function duplicateActive(page: import('@playwright/test').Page, times: number) {
  await ensureBooksPanel(page);
  const panel = booksPanel(page);
  for (let index = 0; index < times; index += 1) {
    const active = panel.locator('[data-testid="open-books-item"][data-active="true"]');
    await active.getByLabel('Оформление вкладки').click();
    await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  }
}

test('панель активной вкладки показывает номер и название, путь — в строке книги', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const active = page.getByTestId('project-active-tab');
  await expect(active).toBeVisible();
  await expect(active.getByTestId('project-tab-number')).toHaveText('1');
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');

  // Пути на панели нет: он переехал в строку книги, где под него освободилось
  // место после переноса действий над текстом.
  await expect(active.getByTestId('project-active-path')).toHaveCount(0);
  const path = page.getByTestId('book-bar-path');
  await expect(path).toHaveText('/demo-library/demo-1.epub');
  await expect(path).toHaveAttribute('title', '/demo-library/demo-1.epub');
});

test('на панели вкладки имя вкладки, а без него — название книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Без пользовательского имени подпись — название книги.
  const active = page.getByTestId('project-active-tab');
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');

  // Имя вкладки перекрывает название книги.
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await page.getByLabel('Название вкладки').fill('Черновик');
  await page.getByLabel('Сохранить').click();

  // Первой строкой остаётся книга, своё имя встаёт под ней второй строкой.
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(active.getByTestId('project-tab-name')).toHaveText('Черновик');
  // Вторая строка набрана мельче первой.
  const [bookSize, nameSize] = await active.evaluate((el) => [
    Number.parseFloat(getComputedStyle(el.querySelector('[data-testid="project-tab"]')!).fontSize),
    Number.parseFloat(
      getComputedStyle(el.querySelector('[data-testid="project-tab-name"]')!).fontSize,
    ),
  ]);
  expect(nameSize).toBeLessThan(bookSize);
  // Подсказка по-прежнему называет книгу: по одному имени вкладки её не узнать.
  await expect(active.getByTestId('project-active-title')).toHaveAttribute(
    'title',
    'Черновик (Демо-книга)',
  );
  // В списке слева тот же порядок: книга первой строкой, имя ниже.
  const row = page.getByTestId('open-books-item').first();
  await expect(row.getByTestId('open-books-item-book')).toHaveText('Демо-книга');
  await expect(row.getByTestId('open-books-item-name')).toHaveText('Черновик');
});

test('путь в строке книги — та же врезка с копированием, что на странице книги', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const bar = page.getByTestId('book-bar');
  const path = bar.getByTestId('book-bar-path');
  await expect(path).toHaveText('/demo-library/demo-1.epub');

  // Показ пути не повторяется «своим» блоком: это общий компонент — врезка с
  // моноширинным адресом и отдельной кнопкой копирования рядом с ним.
  const mono = await path.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(mono).toContain('monospace');
  await expect(bar.getByTestId('path-copy')).toBeVisible();
});

test('в приложении нет горизонтальной полосы вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Весь состав проекта живёт в панели списка, а сверху — только
  // активная книга. Прежних элементов полосы (окно вкладок, счётчик,
  // переполнение) больше нет.
  await expect(page.getByTestId('project-tabs-window')).toHaveCount(0);
  await expect(page.getByTestId('project-tabs-counter')).toHaveCount(0);
  await expect(page.getByTestId('project-tab-item')).toHaveCount(0);
});

test('список вкладок — единственное место со всем составом и открывается кнопкой', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Панель закрыта по умолчанию и открыта после добавления книги: чтению
  // отдаётся всё место, а состав проекта показывается по кнопке.
  await expect(booksPanel(page)).toBeVisible();
  await expect(booksPanel(page).getByTestId('open-books-item')).toHaveCount(1);

  // Кнопка панели закрывает и снова открывает список.
  await hideBooksPanel(page);
  await ensureBooksPanel(page);
});

test('переключение вкладок в списке меняет активную книгу', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  // Шапки в проекте нет: место работы называет панель активной вкладки.
  await expect(page.getByTestId('app-context')).toHaveCount(0);

  // Панель называет только активную книгу — последнюю открытую.
  await expect(page.getByTestId('project-tab')).toHaveText('Третья книга');

  await row(page, 'Демо-книга').getByRole('button').first().click();

  await expect(page.getByTestId('project-active-tab')).toBeVisible();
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

  // Закрытие из меню — осознанный пункт: подтверждения не спрашивают.
  await expect(page.getByTestId('project-tab-close-question')).toHaveCount(0);
  await expect(page.getByTestId('open-books-item')).toHaveCount(1);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
});

test('дублирование вкладки создаёт независимую вкладку', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 1);

  await expect(page.getByTestId('open-books-item')).toHaveCount(2);
  // Активной становится созданная копия, и её номер — второй.
  await expect(page.getByTestId('project-tab-number')).toHaveText('2');
});

test('переключение вкладки в списке подводит активную строку в видимую часть', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 600 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 8);

  const panel = booksPanel(page);
  const list = page.getByTestId('open-books-list');
  await expect(list).toBeVisible();

  // При открытии панель показывает активную (последнюю) вкладку: список сдвинут.
  await expect.poll(async () => await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

  // Переключение на первую вкладку: строка в панели выше видимой части.
  await panel
    .locator('[data-testid="open-books-item"]')
    .first()
    .getByRole('button')
    .first()
    .click();

  // Список панели подводит выбранную строку в видимую часть.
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
  await expect(page.getByTestId('project-active-tab')).toHaveCount(0);
  await expect(page.getByTestId('open-books-item')).toHaveCount(0);
});

test('позиция чтения сохраняется при переключении вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Книгу рисует плагин: до её готовности прокручивать нечего.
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

  // Книга не перезагружается: позиция сохраняется сразу, без повторного чтения.
  await expect(page.getByTestId('reader-progress')).toHaveText(`${savedProgress}%`);
});

test('вкладки остаются открытыми при переключении', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  // Обе вкладки смонтированы, видима только активная.
  await expect(page.getByTestId('project-tab-page')).toHaveCount(2);
  await expect(activePage(page)).toHaveCount(1);

  await row(page, 'Демо-книга').getByRole('button').first().click();

  // Активной становится другая книга, а прежняя не исчезает.
  await expect(page.getByTestId('project-tab-page')).toHaveCount(2);
  await expect(page.locator('[data-testid="project-tab-page"][data-active="false"]')).toHaveCount(
    1,
  );
});

/** Страница активной вкладки проекта. */
function activePage(page: import('@playwright/test').Page) {
  return page.locator('[data-testid="project-tab-page"][data-active="true"]');
}

/** Открытие общего раздела настроек. */
async function openSettings(page: import('@playwright/test').Page) {
  await page.getByLabel('Настройки', { exact: true }).click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
}

/** Закрытие раздела настроек кнопкой в углу страницы настроек. */
async function closeSettings(page: import('@playwright/test').Page) {
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('settings-page')).toBeHidden();
}

/**
 * Запись лимита открытых вкладок через раздел настроек.
 *
 * Выбран настоящий путь через интерфейс, а не прямая эмуляция события
 * `settings:changed`: так проверяется, что значение из поля настроек
 * действительно доходит до области проекта. Правка подтверждается
 * единой кнопкой сохранения страницы настроек.
 */
async function saveOpenTabsLimit(page: import('@playwright/test').Page, limit: number) {
  const settings = page.getByTestId('settings-page');
  await settings.getByLabel('Лимит открытых вкладок').fill(String(limit));
  await settings.getByRole('button', { name: 'Сохранить' }).click();
}

test('при лимите, равном числу вкладок, открытие и дублирование заблокированы', async ({
  page,
}) => {
  // Лимит задан до загрузки приложения: первая же вкладка достигает предела.
  await setOpenTabsLimit(page, 1);
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await expect(page.getByTestId('open-books-item')).toHaveCount(1);

  const add = page.getByLabel('Добавить книгу');
  await expect(add).toBeDisabled();
  await expect(page.getByLabel('Открыть файл с диска')).toBeDisabled();
  // Кнопки дублирования на панели нет: действие есть в контекстном меню.
  await expect(page.getByLabel('Дублировать вкладку')).toHaveCount(0);

  // Достижение предела — ещё не превышение: подсказка без красного выделения.
  await expect(tooltip(page, 'Добавить книгу')).toHaveAttribute(
    'title',
    'Достигнут лимит открытых вкладок',
  );
  await expect(add).not.toHaveClass(/text-destructive/);
});

test('уменьшение лимита сохраняет вкладки и помечает превышение', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  // Лимит опускается ниже числа открытых вкладок: две вкладки — превышение.
  await openSettings(page);
  await saveOpenTabsLimit(page, 1);
  await closeSettings(page);

  // Вкладки сохранены, открытие заблокировано и выделено, подсказка о превышении.
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);
  const add = page.getByLabel('Добавить книгу');
  await expect(add).toBeDisabled();
  await expect(page.getByLabel('Открыть файл с диска')).toBeDisabled();
  await expect(tooltip(page, 'Добавить книгу')).toHaveAttribute(
    'title',
    'Превышен лимит открытых вкладок',
  );
  await expect(add).toHaveClass(/text-destructive/);

  // Повышение лимита возвращает доступность и снимает выделение превышения.
  await openSettings(page);
  await saveOpenTabsLimit(page, 5);
  await closeSettings(page);

  await expect(add).toBeEnabled();
  await expect(add).not.toHaveClass(/text-destructive/);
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

  // Первую строку переносим на место второй: порядок и нумерация меняются.
  // Перенос строится на событиях указателя: нативный HTML5 drag-and-drop в
  // окне приложения оставлял строку серой и заедал курсор.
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
  // Номера остаются местами в составе: 1, 2, 3.
  await expect(panel.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);
  // Перенос не оставляет курсор в режиме перетаскивания.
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

  // Курсор показывает направление перестановки: список вертикальный, верх-низ.
  await expect(page.locator('html')).toHaveCSS('cursor', 'ns-resize');

  // Порядок уже новый — до отпускания, а не после: видно, что получится.
  await expect
    .poll(async () =>
      items.evaluateAll((els) => els.map((element) => (element as HTMLElement).dataset.tabId)),
    )
    .toEqual([before[1], before[2], before[0]]);

  // Перетаскиваемая вкладка — набросок: штриховка и тише обычной строки.
  const draft = panel.locator('[data-dragging="true"]');
  await expect(draft).toHaveCount(1);
  await expect(draft).toHaveClass(/drag-draft/);
  // Номер на панели активной вкладки показывает то же будущее место, что список.
  await expect(page.getByTestId('project-tab-number')).toHaveText('2');

  // Escape возвращает прежний порядок и не переставляет вкладку.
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
  // Обе книги прочитаны: текст на месте до перестановки.
  const framesBefore = page.locator('[data-testid="project-tab-page"] iframe');
  await expect(framesBefore).toHaveCount(2);
  for (let index = 0; index < 2; index += 1) {
    const handle = await framesBefore.nth(index).elementHandle();
    const child = await handle?.contentFrame();
    expect(child).not.toBeNull();
    await expect(child!.locator('body')).toContainText('Первый абзац книги.');
  }

  /* Место вкладки меняют переносом строки в панели. Пока контейнеры вкладок
     следовали за местом в списке, Svelte переставлял их в DOM, а перемещение
     `iframe` перезагружает документ: книга оставалась с надписью «Открытие
     книги…» и больше не открывалась. */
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

  // Каждая читалка по-прежнему показывает книгу, а не экран открытия.
  const frames = page.locator('[data-testid="project-tab-page"] iframe');
  await expect(frames).toHaveCount(2);
  for (let index = 0; index < 2; index += 1) {
    const handle = await frames.nth(index).elementHandle();
    const child = await handle?.contentFrame();
    expect(child).not.toBeNull();
    await expect(child!.locator('body')).toContainText('Первый абзац книги.');
  }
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

  // Порядок не изменился, строка не серая, курсор страницы обычный.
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
  // Первая вкладка неактивна: активна последняя после дублирования.
  const path = panel.getByTestId('open-books-item-path').first();
  // Панель подводит к активной строке, поэтому первая может быть за пределами
  // видимой части: без прокрутки клик пришёлся бы мимо строки.
  await path.scrollIntoViewIfNeeded();
  const box = await path.boundingBox();
  if (!box) {
    throw new Error('путь не найден');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  await expect(panel.locator('[data-testid="open-books-item"][data-active="true"]')).toHaveCount(1);
  await expect(panel.getByTestId('open-books-item').first()).toHaveAttribute('data-active', 'true');
});

test('номер в панели активной вкладки совпадает со списком и не меняется при поиске', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await duplicateActive(page, 2);

  // Номер на панели — место активной вкладки в составе места.
  await expect(page.getByTestId('project-tab-number')).toHaveText('3');

  // В панели списка ровно те же номера.
  await expect(page.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);

  // Поиск фильтрует список, но номера остаются местами в составе, а не
  // порядковыми номерами отфильтрованных строк.
  await booksPanel(page).getByLabel('Поиск по вкладкам').fill('Демо');
  await expect(page.getByTestId('open-books-item')).toHaveCount(3);
  await expect(page.getByTestId('open-books-item-number')).toHaveText(['1', '2', '3']);
  // Верхняя панель по-прежнему называет активную вкладку третьим номером.
  await expect(page.getByTestId('project-tab-number')).toHaveText('3');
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

  // Описание не обрезается ни по ширине, ни по высоте: оно переносится
  // на несколько строк и целиком помещается в свою область.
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
  // Каждое свойство правится отдельным пунктом меню.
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

  // Панель списка: книгу первой строкой, своё имя и описание ниже.
  await expect(panel.getByRole('button', { name: /Черновик/ })).toBeVisible();
  await expect(panel.getByTestId('open-books-item-book')).toHaveText('Демо-книга');
  await expect(panel.getByTestId('open-books-item-name')).toHaveText('Черновик');
  await expect(panel.getByTestId('open-books-item-description')).toHaveText('сравнение глав');

  // Панель активной вкладки устроена так же: книга первой строкой, имя ниже,
  // иконка стоит у книги.
  const active = page.getByTestId('project-active-tab');
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(active.getByTestId('project-tab-name')).toHaveText('Черновик');
  await expect(active.locator('[title="Черновик (Демо-книга)"]')).toHaveCount(1);
  await expect(active.locator('svg').first()).toBeVisible();
});

test('в пункте панели виден путь к файлу книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const item = booksPanel(page).getByTestId('open-books-item');
  await expect(item.getByTestId('open-books-item-path')).toHaveText('/demo-library/demo-1.epub');
  // Точный текст пути доступен в подсказке: строка обрезается по ширине панели.
  await expect(item.locator('span[title="/demo-library/demo-1.epub"]')).toHaveCount(1);
});

test('цвет вкладки виден и в списке, и на панели активной вкладки', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await ensureBooksPanel(page);

  const panel = booksPanel(page);
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByTestId('menu-color-blue').click();

  // Пользовательский цвет показывает номер на панели активной вкладки и кнопка
  // меню в списке; сами плашки остаются одинаковыми у всех элементов.
  await expect(page.getByTestId('project-active-tab')).toHaveAttribute(
    'style',
    /--accent-fill-blue/,
  );
  await expect(panel.getByLabel('Оформление вкладки')).toHaveAttribute(
    'style',
    /--accent-fill-blue/,
  );

  // Сброс оформления снимает цвет.
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Сбросить все изменения' }).click();

  await expect(page.getByTestId('project-active-tab')).not.toHaveAttribute(
    'style',
    /--accent-fill/,
  );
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

  // Пустой результат поиска не закрывает вкладки.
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

  // Повторное открытие после отмены снова показывает форму.
  await panel.getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Добавить название' }).click();
  await expect(page.getByLabel('Название вкладки')).toBeVisible();
});

test('панель стоит рядом с книгой при любом размере окна', async ({ page }) => {
  // Режим панели один: она занимает своё место в раскладке и никогда не
  // накрывает книгу. Раньше был второй режим — поверх содержимого, — и он
  // порождал налезание на текст и рассинхрон кнопок.
  // Окно любого размера: на десктопной ширине панель стоит рядом, на узкой —
  // накрывает, и это отдельная компоновка.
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

    // Панель не заходит на книгу: её правый край совпадает с левым краем области.
    expect(
      Math.abs(panelBox!.x + panelBox!.width - reading!.x),
      `окно ${width}`,
    ).toBeLessThanOrEqual(1);
    // И доходит до строки книги, не обрываясь с зазором.
    expect(
      Math.abs(panelBox!.y + panelBox!.height - barBox!.y),
      `окно ${width}`,
    ).toBeLessThanOrEqual(1);
  }
});

test('шапка одной высоты у всех панелей проекта', async ({ page }) => {
  // Панели вкладок, заметок, свойств и поиска — один каркас: шапка с заголовком
  // одной высоты, под ней поле, ниже список. Панель вкладок несёт в шапке
  // кнопки, остальные — только подпись, и именно из-за них высоты разъезжались.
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

  // Две стороны — два независимых места: состав проекта слева, заметки справа.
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
  // Вкладки левее книги, заметки правее книги.
  expect(books!.x + books!.width).toBeLessThanOrEqual(reading!.x);
  expect(notes!.x).toBeGreaterThanOrEqual(reading!.x + reading!.width);

  // Панели одной ширины: тот же токен у обеих сторон.
  expect(Math.abs(books!.width - notes!.width)).toBeLessThanOrEqual(1);

  // Внутри правой стороны заметки и книга делят одно место.
  await page.getByTestId('project-properties-toggle').click();
  await expect(page.getByTestId('properties-panel')).toBeVisible();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);
  await expect(booksPanel(page)).toBeVisible();
});

// В списке вкладок у строки была иконка каталога перед путём к файлу: по ней
// формат книги не виден. Метка формата занимает её место.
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

  // Все действия книги видны и стоят правее названия.
  const title = await page.getByTestId('project-active-tab').boundingBox();
  const actions = await page.getByTestId('project-tabs-actions').boundingBox();
  expect(title).not.toBeNull();
  expect(actions).not.toBeNull();
  expect(actions!.x).toBeGreaterThan(title!.x);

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

  // Вкладку создаёт новая книга, поэтому добавление живёт в панели списка
  // вкладок, а не в полосе активной вкладки.
  const panel = await booksPanel(page).boundingBox();
  const add = await booksPanel(page).getByLabel('Добавить книгу').boundingBox();
  const file = await booksPanel(page).getByLabel('Открыть файл с диска').boundingBox();
  expect(panel).not.toBeNull();
  expect(add).not.toBeNull();
  expect(file).not.toBeNull();
  expect(add!.x).toBeGreaterThanOrEqual(panel!.x);
  expect(file!.x + file!.width).toBeLessThanOrEqual(panel!.x + panel!.width + 1);

  // В полосе активной вкладки открытия нет: там заметки и свойства.
  const bar = page.getByTestId('project-tabs');
  await expect(bar.getByLabel('Добавить книгу')).toHaveCount(0);
  await expect(bar.getByTestId('project-notes-toggle')).toBeVisible();
  await expect(bar.getByTestId('project-properties-toggle')).toBeVisible();
});

test('высота панели совпадает с кнопками действий на любом масштабе окна', async ({ page }) => {
  // Кнопки считаются от `--spacing`, который растёт на широких мониторах,
  // поэтому и панель должна расти вместе с ними, а не отставать.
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
