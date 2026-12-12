import { addBookToProject, enableOpenLastProject, ensureProjectRail } from './project-area';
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

/** Показ панели проектов: она открывается и закрывается кнопкой в шапке. */
async function ensureRail(page: import('@playwright/test').Page) {
  await ensureProjectRail(page);
}

/** Создание проекта с указанным именем через панель проектов. */
async function createProject(page: import('@playwright/test').Page, name: string) {
  await ensureRail(page);
  await page.getByTestId('project-switcher-add').click();
  await page.getByPlaceholder('Новый проект').fill(name);
  await page.getByTestId('project-composer-create').click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
}

/** Открытие проекта из панели: список открывается кнопкой, выбор её закрывает. */
async function openProject(page: import('@playwright/test').Page, name: string) {
  await ensureRail(page);
  await page
    .getByTestId('project-item')
    .filter({ hasText: name })
    .getByTestId('project-open')
    .click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
}

test('до готовности реестра показывается загрузка, а не пустой проект', async ({ page }) => {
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
  // Сценарий проверяет восстановление проекта: иначе он бы не открылся.
  await enableOpenLastProject(page);

  await page.goto('/');

  // Пока реестр грузится, оболочка ещё не смонтирована: видна загрузка.
  await expect(page.getByTestId('bootstrap-loading')).toBeVisible();
  await expect(page.getByTestId('project-switcher')).toHaveCount(0);
  await expect(page.getByTestId('projects-empty')).toHaveCount(0);
  // Проект готов: имя стоит в шапке области, а список — в панели по кнопке.
  await expect(page.getByTestId('project-header-name')).toContainText('Проект');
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

test('попытка после ошибки загрузки реестра открывает проект', async ({ page }) => {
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
  await enableOpenLastProject(page);

  await page.goto('/');
  await expect(page.getByTestId('bootstrap-error')).toBeVisible();

  await page.getByRole('button', { name: 'Повторить' }).click();

  // Сохранённый проект открывается сразу: его область справа, а список
  // проектов — в панели по кнопке.
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-header-name')).toContainText('Проект');
  await ensureRail(page);
  await expect(page.getByTestId('project-name').first()).toContainText('Проект');
});

test('панель проекта показывает сведения и книги выбранного проекта', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');

  await addBookToProject(page, 'Демо-книга');
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  // Сведения открываются строкой списка: панель показывает их на месте списка.
  await ensureRail(page);
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-card-name')).toContainText('Первое');
  await expect(page.getByTestId('project-panel-counts')).toContainText('1 книга');
  await expect(page.getByTestId('project-panel-counts')).toContainText('1 вкладка');
  await expect(page.getByTestId('project-panel-cover')).toHaveCount(1);
});

test('числа книг и вкладок совпадают, когда книга открыта одной вкладкой', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');
  await addBookToProject(page, 'Демо-книга');

  // Дублируем вкладку: книга та же, вкладок стало две.
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();

  await ensureRail(page);
  const item = page.getByTestId('project-item').filter({ hasText: 'Первое' });
  await expect(item).toContainText('1 книга');
  // Русское склонение: 2 вкладки (форма 2–4), а не «вкладок».
  await expect(item).toContainText('2 вкладки');
});

test('пустой реестр показывает подсказку создать проект', async ({ page }) => {
  await page.goto('/');

  await ensureRail(page);
  await expect(page.getByTestId('projects-empty')).toBeVisible();
});

test('создание проекта добавляет его в панель и открывает', async ({ page }) => {
  await page.goto('/');

  await createProject(page, 'Исследование');

  // Созданный проект сразу открыт: имя в шапке, вкладок ещё нет.
  await expect(page.getByTestId('project-header-name')).toContainText('Исследование');
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
  await ensureRail(page);
  await expect(page.getByTestId('project-name')).toContainText('Исследование');
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-card-name')).toContainText('Исследование');
});

test('переключение между проектами сохраняет их вкладки', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');

  await addBookToProject(page, 'Демо-книга');
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await createProject(page, 'Второе');
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);

  await openProject(page, 'Первое');
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await openProject(page, 'Второе');
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
});

test('переименование проекта отражается в панели', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Черновик');

  // Действия — в сведениях выбранного проекта: панель показывает их на месте
  // списка, как у библиотеки.
  await ensureRail(page);
  await page.getByTestId('project-properties-open').click();
  await page.getByLabel('Действия с проектом').click();
  await page.getByRole('menuitem', { name: 'Редактировать название' }).click();
  await page.getByRole('textbox', { name: 'Название проекта' }).fill('Основное');
  await page.getByLabel('Сохранить').click();

  await expect(page.getByTestId('project-card-name')).toContainText('Основное');
  await page.getByTestId('project-details-back').click();
  await expect(page.getByTestId('project-name')).toContainText('Основное');
});

test('удаление проекта убирает его из панели', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Первое');
  await createProject(page, 'Второе');

  await ensureRail(page);
  await page
    .getByTestId('project-item')
    .filter({ hasText: 'Первое' })
    .getByTestId('project-properties-open')
    .click();
  await page.getByLabel('Действия с проектом').click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();

  await expect(page.getByTestId('project-item')).toHaveCount(1);
  await expect(page.getByTestId('project-name')).toContainText('Второе');
});

test('удаление последнего проекта показывает приглашение создать проект', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Единственное');

  await ensureRail(page);
  await page.getByTestId('project-properties-open').click();
  await page.getByLabel('Действия с проектом').click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();

  await expect(page.getByTestId('projects-empty')).toBeVisible();
  // Верхняя полоса остаётся и без проекта: вкладок в ней нет.
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
});

test('реестр проектов переживает перезагрузку и открывает сохранённый проект', async ({ page }) => {
  await enableOpenLastProject(page);
  await page.goto('/');
  await createProject(page, 'Исследование');
  await createProject(page, 'Второе');

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.length ?? 0;
    })
    .toBe(2);

  await page.reload();

  // При запуске открывается сохранённый проект, как библиотека: сразу вкладки,
  // а не отдельная страница со списком.
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await ensureRail(page);
  await expect(page.getByTestId('project-open')).toHaveCount(2);
});

test('поле создания в панели появляется по кнопке и создаёт проект', async ({ page }) => {
  for (const width of [390, 1400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');

    // На узком окне панель накладная: сначала её открывают кнопкой в шапке.
    await ensureRail(page);

    // Формы по умолчанию нет: она открывается кнопкой создания.
    expect(await page.getByPlaceholder('Новый проект').count()).toBe(0);
    await page.getByTestId('project-switcher-add').click();
    await page.getByPlaceholder('Новый проект').fill('Новое');
    await page.getByTestId('project-composer-create').click();
    await expect(page.getByTestId('project-header-name')).toContainText('Новое');
  }
});

test('полоса проекта одной высоты при открытом и неоткрытом проекте', async ({ page }) => {
  // Дефект: без проекта полоса была низкой (одна строка кнопки), а с проектом
  // выше — шапка прыгала при выборе проекта. Высота полосы постоянна: на
  // десктопе одна строка контекста, на узком окне две.
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 600, height: 700 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const empty = await page.getByTestId('project-tabs').boundingBox();
    expect(empty).not.toBeNull();

    await createProject(page, 'Первое');
    const open = await page.getByTestId('project-tabs').boundingBox();
    expect(open).not.toBeNull();

    expect(Math.abs(open!.height - empty!.height), `окно ${viewport.width}`).toBeLessThanOrEqual(1);
    expect(Math.abs(open!.y - empty!.y), `окно ${viewport.width}`).toBeLessThanOrEqual(1);
  }
});

test('свойства проекта не прижимаются к нижнему краю окна', async ({ page }) => {
  // Дефект: при открытии свойств окно росло вниз и упиралось низом в край окна
  // приложения. Отступ держится и на маленькой высоте, где окно почти всё место.
  for (const height of [900, 520]) {
    await page.setViewportSize({ width: 1100, height });
    await page.goto('/');
    await createProject(page, 'Первое');

    await page.getByTestId('project-switcher-open').click();
    await page.getByTestId('project-properties-open').click();
    await expect(page.getByTestId('project-card')).toBeVisible();

    const gaps = await page.getByTestId('project-switcher').evaluate((el) => {
      const box = el.getBoundingClientRect();
      return {
        bottom: Math.round(window.innerHeight - box.bottom),
        top: Math.round(box.top),
        height: Math.round(box.height),
      };
    });
    // Низ окна отстоит от края окна приложения, а не лежит на нём.
    expect(gaps.bottom, `высота ${height}`).toBeGreaterThanOrEqual(15);
    // Окно не выше места в окне приложения: верх тоже не уходит за край.
    expect(gaps.top, `высота ${height}`).toBeGreaterThan(0);
    expect(gaps.top + gaps.height, `высота ${height}`).toBeLessThanOrEqual(
      (await page.evaluate(() => window.innerHeight)) - 15,
    );
  }
});

test('окно проектов по центру на любой ширине и не сдвигает полосу', async ({ page }) => {
  // Дефект: список проектов был колонкой на широком окне и накладной панелью
  // на узком, поэтому одно и то же действие выглядело по-разному. Теперь это
  // одно окно по центру, и раскладка под ним не меняется.
  for (const width of [600, 1400]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await createProject(page, 'Первое');

    const bar = await page.getByTestId('project-tabs').boundingBox();
    await page.getByTestId('project-switcher-open').click();
    const dialog = await page.getByTestId('project-switcher').boundingBox();
    expect(dialog).not.toBeNull();
    expect(bar).not.toBeNull();

    // Окно стоит по центру области раздела, а не колонкой у края.
    const center = await page.getByTestId('project-switcher').evaluate((el) => {
      const box = el.getBoundingClientRect();
      const area = (el.parentElement as HTMLElement).getBoundingClientRect();
      return { dialog: box.x + box.width / 2, area: area.x + area.width / 2 };
    });
    expect(Math.abs(center.dialog - center.area)).toBeLessThanOrEqual(2);
    // Полоса проекта под окном не сдвинулась: окно не занимает места.
    const after = await page.getByTestId('project-tabs').boundingBox();
    expect(after).toEqual(bar);

    const narrow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    );
    expect(narrow, `ширина ${width}`).toBe(true);
  }
});

test('поиск по проектам и счётчик в панели', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await createProject(page, 'Первое');
  await createProject(page, 'Второе');
  await ensureRail(page);

  const search = page.getByPlaceholder('Поиск проекта');
  await expect(search).toBeVisible();
  await search.fill('втор');
  await expect(page.getByTestId('project-item')).toHaveCount(1);
  await expect(page.getByTestId('projects-counter')).toBeVisible();

  await search.fill('нет такого');
  await expect(page.getByTestId('project-switcher-list')).toContainText('Проектов не найдено');
});

test('окно проектов открывается названием и закрывается мимо или выбором', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await createProject(page, 'Первое');

  const dialog = page.getByTestId('project-switcher');

  // Создание закрывает окно: проект выбран, список больше не нужен.
  await expect(dialog).toHaveCount(0);

  // Название проекта в шапке открывает список.
  await page.getByTestId('project-switcher-open').click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('project-item')).toHaveCount(1);

  // Нажатие мимо окна закрывает его, состояние остаётся: проект по-прежнему
  // открыт, шапка называет его.
  await page.mouse.click(5, 500);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('project-header-name')).toHaveText('Первое');

  // Повторное открытие снова показывает список с активным проектом.
  await page.getByTestId('project-switcher-open').click();
  await expect(dialog.getByTestId('project-item')).toHaveAttribute('data-active', 'true');
});

test('окно проектов не помнит открытых свойств при следующем вызове', async ({ page }) => {
  // Дефект: свойства, открытые в прошлый раз, оставались при повторном вызове.
  // Каждый вызов — новый: список и пустой поиск.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await createProject(page, 'Первое');

  await page.getByTestId('project-switcher-open').click();
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-card')).toBeVisible();

  await page.mouse.click(5, 500);
  await expect(page.getByTestId('project-switcher')).toHaveCount(0);

  await page.getByTestId('project-switcher-open').click();
  await expect(page.getByTestId('project-switcher-list')).toBeVisible();
  await expect(page.getByTestId('project-card')).toHaveCount(0);
});

test('свойства проекта: открытие кликом по названию и метка активности', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await createProject(page, 'Первое');
  await ensureRail(page);
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-card')).toBeVisible();

  // Кнопки «Открыть проект» больше нет: открывает сам блок названия.
  await expect(page.getByTestId('project-panel-open')).toHaveCount(0);
  // Метка состояния — подпись с цветом рядом с меню.
  const status = page.getByTestId('project-card-status').getByTestId('card-status-label');
  await expect(status).toHaveText('активно');

  await page.getByTestId('project-card').click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
});

test('свойства проекта: миниатюры книг вдвое меньше', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await createProject(page, 'Первое');
  await addBookToProject(page, 'Демо-книга');
  await ensureRail(page);
  await page.getByTestId('project-properties-open').click();

  const column = await page.evaluate(() => {
    const grid = document.querySelector('[data-testid="project-panel-covers"]') as HTMLElement;
    const cover = document.querySelector('[data-testid="project-panel-cover"]') as HTMLElement;
    const style = getComputedStyle(grid);
    return {
      columns: style.gridTemplateColumns.split(' ').length,
      coverWidth: Math.round(cover.getBoundingClientRect().width),
      gridWidth: Math.round(grid.getBoundingClientRect().width),
    };
  });

  // Миниатюра — 7 шагов вместо 14: вдвое уже, поэтому в ряд влезает вдвое больше.
  expect(column.coverWidth).toBeLessThan(column.gridWidth / 2);
  expect(column.columns).toBeGreaterThanOrEqual(2);
});
