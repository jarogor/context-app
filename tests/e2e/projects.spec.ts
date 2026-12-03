import { expect, test } from '@playwright/test';

/** Ответ активной библиотеки для сценариев реестра проектов. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => {
          const raw = window.localStorage.getItem('projects');
          return raw ? JSON.parse(raw) : { projects: [], active_project_id: null };
        },
        save_projects: (payload: unknown) => {
          const projects = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(projects));
          return { ok: true };
        },
      },
    };
  }, ACTIVE_LIBRARY);
});

/** Создание проекта с указанным именем.
 *
 * Поле открывается кнопкой создания на любой ширине; кнопка остаётся на своём
 * месте и меняет действие: с введённым именем сохраняет, с пустым — закрывает.
 */
async function createProject(page: import('@playwright/test').Page, name: string) {
  await page.getByRole('button', { name: 'Создать проект' }).click();
  const field = page.getByPlaceholder('Новый проект');
  await field.fill(name);
  // С введённым именем кнопка сохраняет проект.
  await page.getByRole('button', { name: 'Создать проект' }).click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
}

/** Возврат к списку проектов кнопкой раздела в шапке. */
async function backToList(page: import('@playwright/test').Page) {
  await page.getByTestId('nav-project').click();
  await expect(page.getByTestId('projects-page')).toBeVisible();
}

/** Выбор проекта в диалоге, если он появился при открытии книги. */
async function pickProjectIfAsked(page: import('@playwright/test').Page) {
  const list = page.getByTestId('project-picker-list');
  if (await list.isVisible().catch(() => false)) {
    await page.getByTestId('project-picker-item').first().click();
  }
}

test('до готовности реестра показывается загрузка, а не пустой список', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        // Реестр приходит с задержкой: до его загрузки нельзя утверждать,
        // что проектов нет.
        get_projects: () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  projects: [
                    {
                      id: 'ws-1',
                      name: 'Проект',
                      created_at_millis: 1,
                      opened_at_millis: 1,
                      tabs: [],
                      active_tab_id: null,
                    },
                  ],
                  active_project_id: 'ws-1',
                }),
              400,
            ),
          ),
      },
    };
  });

  await page.goto('/');

  // Пока реестр грузится, оболочка ещё не смонтирована: видна загрузка.
  await expect(page.getByTestId('bootstrap-loading')).toBeVisible();
  await expect(page.getByTestId('projects-page')).toHaveCount(0);
  await expect(page.getByTestId('projects-empty')).toHaveCount(0);
  await expect(page.getByTestId('project-name').first()).toContainText('Проект');
});

test('ошибка загрузки реестра не выглядит как отсутствие проектов', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        get_projects: () => {
          throw new Error('реестр недоступен');
        },
      },
    };
  });

  await page.goto('/');

  await expect(page.getByTestId('bootstrap-error')).toBeVisible();
  // Пустой список не показывается: «не удалось» и «пусто» — разные состояния.
  await expect(page.getByTestId('projects-empty')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Повторить' })).toBeVisible();
});

test('попытка после ошибки загрузки реестра открывает проекты', async ({ page }) => {
  await page.addInitScript(() => {
    let attempts = 0;
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        get_projects: () => {
          attempts += 1;
          if (attempts === 1) {
            throw new Error('реестр недоступен');
          }
          return {
            projects: [
              {
                id: 'ws-1',
                name: 'Проект',
                created_at_millis: 1,
                opened_at_millis: 1,
                tabs: [],
                active_tab_id: null,
              },
            ],
            active_project_id: 'ws-1',
          };
        },
      },
    };
  });

  await page.goto('/');
  await expect(page.getByTestId('bootstrap-error')).toBeVisible();

  await page.getByRole('button', { name: 'Повторить' }).click();

  await expect(page.getByTestId('projects-page')).toBeVisible();
  await expect(page.getByTestId('project-name').first()).toContainText('Проект');
});

test('список проектов показывает обложки книг с числом остальных', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');

  // Добавляем книгу: обложка извлекается из самого файла.
  await page.getByRole('button', { name: /Добавить книгу/ }).click();
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await pickProjectIfAsked(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await backToList(page);

  // Обложка видна картинкой, а не пустым квадратом-заглушкой, даже без
  // открытой библиотеки: она берётся из файла книги.
  const cover = page.getByTestId('project-covers').locator('img');
  await expect(cover).toHaveCount(1);
  await expect.poll(async () => (await cover.getAttribute('src')) ?? '').toContain('data:image');

  // Числа книг и вкладок — в одном блоке метаинформации.
  const meta = page.getByTestId('project-meta');
  await expect(meta.getByTestId('project-book-count')).toContainText('1 книга');
  await expect(meta.getByTestId('project-tab-count')).toContainText('1 вкладка');
});

test('числа книг и вкладок совпадают, когда книга открыта одной вкладкой', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');
  await page.getByRole('button', { name: /Добавить книгу/ }).click();
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await pickProjectIfAsked(page);

  // Дублируем вкладку: книга та же, вкладок стало две.
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  await backToList(page);

  const meta = page.getByTestId('project-meta');
  await expect(meta.getByTestId('project-book-count')).toContainText('1 книга');
  // Русское склонение: 2 вкладки (форма 2–4), а не «вкладок».
  await expect(meta.getByTestId('project-tab-count')).toContainText('2 вкладки');
  // Обложка показана один раз — по книге, а не по вкладке.
  await expect(page.getByTestId('project-covers').locator('img')).toHaveCount(1);
  await expect(page.getByTestId('project-covers-more')).toHaveCount(0);
});

test('пустой реестр показывает подсказку создать проект', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByTestId('projects-empty')).toBeVisible();
});

test('создание проекта добавляет его в список и открывает', async ({ page }) => {
  await page.goto('/');

  await createProject(page, 'Исследование');

  await backToList(page);
  await expect(page.getByTestId('project-name')).toContainText('Исследование');
  // Открытый проект показан панелью справа: метки «Текущее» больше нет.
  await expect(page.getByTestId('project-panel')).toContainText('Исследование');
});

test('переключение между проектами сохраняет их вкладки', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');

  await page.getByRole('button', { name: /Добавить книгу/ }).click();
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  await pickProjectIfAsked(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await backToList(page);
  await createProject(page, 'Второе');
  await expect(page.getByTestId('project-active-tab')).toHaveCount(0);

  await backToList(page);
  await page
    .locator('[data-testid="project-item"]', { hasText: 'Первое' })
    .getByTestId('project-open')
    .click();
  await page.getByTestId('project-panel-open').click();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await backToList(page);
  await page
    .locator('[data-testid="project-item"]', { hasText: 'Второе' })
    .getByTestId('project-open')
    .click();
  await page.getByTestId('project-panel-open').click();
  await expect(page.getByTestId('project-active-tab')).toHaveCount(0);
});

test('переименование проекта отражается в списке', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Черновик');
  await backToList(page);

  // Меню строки: в панели справа есть такое же, поэтому цель — пункт списка.
  await page.getByTestId('project-item').getByLabel('Действия с проектом').click();
  await page.getByRole('menuitem', { name: 'Редактировать название' }).click();
  await page.getByRole('textbox', { name: 'Название проекта' }).fill('Основное');
  await page.getByLabel('Сохранить').click();

  await expect(page.getByTestId('project-name')).toContainText('Основное');
});

test('удаление проекта убирает его из списка', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');
  await backToList(page);
  await createProject(page, 'Второе');
  await backToList(page);

  await page
    .locator('[data-testid="project-item"]', { hasText: 'Первое' })
    .getByLabel('Действия с проектом')
    .click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();

  await expect(page.getByTestId('project-item')).toHaveCount(1);
  await expect(page.getByTestId('project-name')).toContainText('Второе');
  // Удалён не текущий проект — Второе остаётся текущим и видным в панели.
  await expect(page.getByTestId('project-panel')).toContainText('Второе');
});

test('удаление последнего проекта показывает пустой список', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Единственное');
  await backToList(page);

  await page.getByTestId('project-item').getByLabel('Действия с проектом').click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();

  await expect(page.getByTestId('projects-empty')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toHaveCount(0);
});

test('реестр проектов переживает перезагрузку', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Исследование');
  await backToList(page);
  await createProject(page, 'Второе');

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.length ?? 0;
    })
    .toBe(2);

  await page.reload();

  // При запуске открывается список проектов — он и есть точка входа.
  await expect(page.getByTestId('projects-page')).toBeVisible();
  await expect(page.getByTestId('project-open')).toHaveCount(2);
});

test('кнопка создания не переезжает при вводе имени', async ({ page }) => {
  // Кнопка стоит на одном месте до и во время ввода: меняется только её
  // действие (с введённым именем — сохранить, с пустым — закрыть). Иначе она
  // уходила бы из-под курсора и нажатие попадало бы мимо.
  for (const width of [390, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Создать проект' }).click();

    const before = await page.getByLabel('Отменить создание').boundingBox();
    await page.getByPlaceholder('Новый проект').fill('Новое');
    const after = await page.getByRole('button', { name: 'Создать проект' }).boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    expect(Math.abs(before!.x - after!.x)).toBeLessThan(2);
    expect(Math.abs(before!.y - after!.y)).toBeLessThan(2);

    // Поле стоит вплотную к кнопке справа: левый край поля примыкает к
    // правому краю кнопки, а не тянется через всю полосу.
    const field = await page.getByPlaceholder('Новый проект').boundingBox();
    expect(field).not.toBeNull();
    expect(Math.abs(field!.x - (after!.x + after!.width) - 8)).toBeLessThan(10);

    // На телефоне и планшете поле занимает свободное место полосы (минус
    // кнопка и промежуток), на широком окне остаётся компактным.
    const controls = await page.getByTestId('projects-controls').boundingBox();
    const expected = width < 1024 ? controls!.width - 44 : 22 * 16;
    expect(Math.abs(field!.width - expected)).toBeLessThan(8);

    await page.getByRole('button', { name: 'Создать проект' }).click();
    await expect(page.getByTestId('project-tabs')).toBeVisible();
  }
});

test('список проектов адаптивен к ширине окна', async ({ page }) => {
  // Узкое окно: список занимает ширину без горизонтальной прокрутки.
  await page.setViewportSize({ width: 600, height: 700 });
  await page.goto('/');
  await createProject(page, 'Первое');
  await backToList(page);
  await createProject(page, 'Второе');
  await backToList(page);

  await expect(page.getByTestId('projects-page').getByPlaceholder('Поиск проекта')).toBeVisible();
  // Создание и поиск стоят в одной полосе: кнопка и поле на одной высоте, а не
  // двумя отдельными рядами.
  const search = await page.getByPlaceholder('Поиск проекта').boundingBox();
  const create = await page.getByRole('button', { name: 'Создать проект' }).boundingBox();
  expect(search).not.toBeNull();
  expect(create).not.toBeNull();
  expect(Math.abs(search!.y - create!.y)).toBeLessThan(5);
  // Кнопка стоит слева от поля поиска, как в списке библиотек.
  expect(create!.x).toBeLessThan(search!.x);
  // Счётчик найденного — часть поля поиска, а не отдельный элемент полосы.
  await expect(page.getByTestId('projects-controls').getByTestId('projects-counter')).toBeVisible();

  const narrow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(narrow).toBe(true);

  // Широкое окно: список остаётся вертикальным, форма поиска — в полосе
  // управления над списком, а не колонкой сбоку.
  await page.setViewportSize({ width: 1400, height: 800 });
  // Режим показа задаётся явно: предыдущие проверки могли сохранить его в
  // браузере, а измеряется раскладка плитки.
  await page.getByRole('button', { name: 'Плитка' }).click();
  const grid = page.getByTestId('projects-grid');
  await expect(grid).toBeVisible();
  const gridBox = await grid.boundingBox();
  const searchBox = await page.getByPlaceholder('Поиск проекта').boundingBox();
  expect(gridBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(searchBox!.y).toBeLessThan(gridBox!.y);
});
