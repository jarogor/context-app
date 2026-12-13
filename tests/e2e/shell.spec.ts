import { expect, test } from '@playwright/test';
import { ensureLibraryRail, openCurrentProject, showLibraryBookList } from './project-area';

/** Показ списка книг библиотеки через раздел «Библиотеки». */
async function showLibrary(page: import('@playwright/test').Page) {
  await showLibraryBookList(page);
}

test('знак приложения — логотип из файла, окрашенный в акцент темы', async ({ page }) => {
  await page.goto('/');
  const name = page.getByTestId('app-name');
  await expect(name).toBeVisible();

  // Знак — логотип `context-logo.svg`: квадратная область того же размера,
  // что прежняя плашка, поэтому шапка не меняет высоту.
  const box = await name.boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(1);
  // Контуры логотипа рисуются `currentColor` и берут акцент темы: знак виден
  // на светлой и тёмной стороне и согласован с выделением раздела.
  await expect(name).toHaveClass(/text-\[var\(--primary\)\]/);
  await expect(name.locator('svg')).toHaveCount(1);
  await expect(name.locator('svg path')).toHaveCount(3);

  // Цвет контуров следует теме: он равен акценту активной палитры и стороны,
  // а не задан в файле логотипа жёстко.
  const logoColor = await name
    .locator('svg path')
    .first()
    .evaluate((path) => getComputedStyle(path).fill);
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
  );
  expect(logoColor).toBe(
    await page.evaluate((hex) => {
      const probe = document.createElement('span');
      probe.style.color = hex;
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    }, primary),
  );

  // В тёмной стороне цвет меняется вместе с темой.
  await page.getByLabel('Переключить тему', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const darkLogoColor = await name
    .locator('svg path')
    .first()
    .evaluate((path) => getComputedStyle(path).fill);
  expect(darkLogoColor).not.toBe(logoColor);
  // Настоящее имя остаётся доступным именем для экранных дикторов и следует
  // языку интерфейса.
  await expect(name).toHaveAttribute('aria-label', 'Контекст');
});

test('оболочка показывает панель и переключает настройки', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('project-area')).toBeVisible();

  // Настройки — страница справа от меню: меню остаётся на месте.
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('section-nav')).toBeVisible();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await expect(menu.getByRole('button', { name: 'Общие' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Система' })).toBeVisible();

  await menu.getByRole('button', { name: 'Система' }).click();
  // Раздел «Система» открывается на обновлениях: приложение и плагины —
  // два отдельных раздела.
  await expect(page.locator('main').getByRole('heading', { name: 'Приложение' })).toBeVisible();
  await expect(
    page.locator('main').getByRole('heading', { name: 'Плагины', exact: true }),
  ).toBeVisible();
});

test('разделы меню показывают активный раздел', async ({ page }) => {
  await page.goto('/');

  const libraries = page.getByTestId('nav-library');
  const project = page.getByTestId('nav-project');

  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(libraries).toHaveAttribute('aria-pressed', 'false');

  await libraries.click();
  await expect(libraries).toHaveAttribute('aria-pressed', 'true');
  await expect(project).toHaveAttribute('aria-pressed', 'false');

  await project.click();
  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(libraries).toHaveAttribute('aria-pressed', 'false');

  // Настройки — такая же страница, как остальные разделы: меню остаётся.
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await expect(page.getByTestId('section-nav')).toBeVisible();
});

test('левое меню запоминает свёрнутость между запусками', async ({ page }) => {
  // Дефект: значение записывалось, но не читалось — ключ объявлялся ниже вызова,
  // и чтение падало в `catch`, оставляя меню развёрнутым при каждом запуске.
  await page.goto('/');
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');

  await page.getByTestId('nav-collapse').click();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'true');

  // Перезапуск приложения — перезагрузка окна с тем же хранилищем.
  await page.reload();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'true');

  // Обратно: развёрнутое состояние тоже запоминается.
  await page.getByTestId('nav-collapse').click();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');
  await page.reload();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');
});

test('при запуске раздел проектов открыт, но проект не выбран', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByLabel('Проекты', { exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-area')).toBeVisible();
  // Последний проект при запуске не открывается: пользователь выбирает его
  // сам в окне, которое без проекта открыто и обязательно. Полоса одна и без
  // проекта: название раздела — клавиша списка.
  await expect(page.getByTestId('project-not-selected')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
  await expect(page.getByTestId('project-header-name')).toHaveText('Проекты');
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  await page.getByTestId('project-open').first().click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  // Выбор проекта закрывает окно: это ответ, ради которого его открывали.
  await expect(page.getByTestId('project-switcher')).toHaveCount(0);
});

test('закрытие настроек возвращает к проекту', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  await expect(page.getByTestId('project-tabs')).toBeVisible();

  await page.getByTestId('nav-settings').click();
  await expect(page.getByRole('navigation', { name: 'Разделы настроек' })).toBeVisible();

  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByLabel('Проекты', { exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('настройки закрываются клавишей Escape', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(page.getByTestId('settings-page')).toBeHidden();
  await expect(page.getByTestId('section-nav')).toBeVisible();
});

test('кнопка проекта возвращает к проекту из раздела библиотеки', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  await page.getByTestId('nav-library').click();
  // Раздел сразу показывает каталог: панель библиотек стоит слева.
  await expect(page.getByTestId('library-page')).toBeVisible();

  await page.getByLabel('Проекты', { exact: true }).click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
});

test('кнопка проекта нажата, пока раздел открыт', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  const project = page.getByLabel('Проекты', { exact: true });

  // Старт: раздел проектов открыт, показывается проект — кнопка нажата.
  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-tabs')).toBeVisible();

  // Уход в другой раздел снимает нажатие.
  await page.getByTestId('nav-library').click();
  await expect(project).toHaveAttribute('aria-pressed', 'false');

  // Возврат снова делает кнопку нажатой.
  await project.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(project).toHaveAttribute('aria-pressed', 'true');
});

test('панель библиотек показывает историю с временем', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  // Навигационный текст в шапке называет раздел, пока библиотека не выбрана.
  await expect(page.getByTestId('app-context')).toContainText('Библиотеки');
  const entry = page
    .getByTestId('library-switcher-item')
    .filter({ hasText: 'demo-library' })
    .first();
  await expect(entry).toBeVisible();
  await expect(entry).toContainText('3 книги');
});

test('без активной библиотеки каталог пуст, а панель предлагает выбор', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: { active_library: () => null },
    };
  });
  await page.goto('/');

  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  // Отдельной страницы списка нет: открывается каталог, а библиотеку выбирают
  // или добавляют в панели слева.
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-not-selected')).toBeVisible();
  await expect(page.getByTestId('library-switcher-item').first()).toBeVisible();
});

test('список книг открывается через раздел «Библиотеки»', async ({ page }) => {
  await page.goto('/');
  await showLibrary(page);

  await expect(page.getByTestId('library-page')).toBeVisible();
});

test('кнопка проекта не «отжимается» и не уводит с проекта', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  const project = page.getByLabel('Проекты', { exact: true });

  // Старт: раздел проектов открыт — кнопка нажата.
  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-tabs')).toBeVisible();

  // Повторное нажатие ничего не меняет: проект остаётся, кнопка нажата,
  // страница «Библиотека не открыта» не показывается.
  await project.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Библиотека не открыта')).toBeHidden();
});

test('раздел остаётся открытым при повторном нажатии по его кнопке', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  const libraries = page.getByTestId('nav-library');
  const notes = page.getByTestId('nav-notes');
  const project = page.getByRole('button', { name: 'Проекты', exact: true });

  // Раздел «Библиотеки»: повторное нажатие оставляет раздел открытым.
  await libraries.click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await libraries.click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  // Раздел «Заметки»: то же поведение.
  await notes.click();
  await expect(page.getByTestId('notes-library')).toBeVisible();
  await notes.click();
  await expect(page.getByTestId('notes-library')).toBeVisible();

  // Возврат к проекту — своей кнопкой.
  await project.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
});

test('окно библиотек одно на узком и широком окне', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
  // Панелей больше нет: список — одно окно по центру на любой ширине.
  for (const width of [600, 1400]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await page.getByTestId('nav-library').click();
    await expect(page.getByTestId('library-page')).toBeVisible();

    await page.getByTestId('app-context-name').click();
    const dialog = page.getByTestId('library-switcher');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByPlaceholder('Поиск библиотеки')).toBeVisible();

    // Окно по центру области раздела и не даёт горизонтальной прокрутки.
    const center = await dialog.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const area = (el.parentElement as HTMLElement).getBoundingClientRect();
      return { dialog: box.x + box.width / 2, area: area.x + area.width / 2 };
    });
    expect(Math.abs(center.dialog - center.area)).toBeLessThanOrEqual(2);
    const noHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    );
    expect(noHorizontalScroll, `ширина ${width}`).toBe(true);
  }
});

test('реестр заметок и библиотеки используют общую полосу управления', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 800 });
  await page.goto('/');

  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('notes-library').getByTestId('page-controls')).toBeVisible();
});

test('меню разделов показывает разделы левого меню с подписями', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');

  const nav = page.getByTestId('section-nav');
  // Разделы левого меню показывают названия.
  await expect(nav).toHaveAttribute('data-mobile', 'false');
  await expect(nav.getByText('Заметки')).toBeVisible();
  await expect(page.getByTestId('nav-notes')).toHaveAttribute('aria-label', 'Заметки');

  // Выбор раздела отмечает вкладку нажатой.
  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('nav-notes')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-pressed', 'false');
});

test('значок сворачивания стоит на линии значков соседних кнопок', async ({ page }) => {
  // Кнопка сворачивания — клавиша полосы: её подложка шире прочих и идёт от
  // края до края. Значок при этом обязан стоять там же, где у соседей: по
  // левому краю на их линии, а внутри своей кнопки — на той же высоте. Иначе в
  // развёрнутом меню он прижимался к краю, а в свёрнутом стоял ниже остальных.
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/');

  /**
   * Место значка: общий левый край и отступ от верхнего края своей кнопки.
   *
   * Левый край сравнивается по странице: подложка кнопки сворачивания шире
   * остальных (она идёт от края до края), поэтому отсчёт от её левого края
   * показал бы разницу там, где значки выровнены.
   */
  async function iconPlace(testId: string) {
    const button = page.getByTestId(testId);
    const buttonBox = await button.boundingBox();
    const iconBox = await button.locator('svg').first().boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(iconBox).not.toBeNull();
    return { left: iconBox!.x, top: iconBox!.y - buttonBox!.y };
  }

  const neighbour = await iconPlace('nav-settings');
  const collapse = await iconPlace('nav-collapse');
  expect(collapse.left).toBe(neighbour.left);
  expect(collapse.top).toBe(neighbour.top);

  // Свёрнутое состояние: значок по центру полосы у всех кнопок, включая
  // сворачивание.
  await page.getByTestId('nav-collapse').click();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'true');

  await expect
    .poll(async () => {
      const collapse = await iconPlace('nav-collapse');
      const neighbour = await iconPlace('nav-settings');
      return { left: collapse.left - neighbour.left, top: collapse.top - neighbour.top };
    })
    .toEqual({ left: 0, top: 0 });
});

test('подписи и ширина меню меняются одновременно, без отдельного движения панели', async ({
  page,
}) => {
  // Дефект: ширина колонки шла переходом, а подписи исчезали в первом же кадре.
  // Кнопки прыгали к центру ещё широкой панели, и только потом она доезжала —
  // читалось как два разных движения. Теперь ширина меняется сразу, вместе с
  // подписями: переход ширины у колонки не задан.
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  // Меню монтируется после готовности оболочки: до неё кнопок ещё нет.
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');

  const measured = await page.evaluate(async () => {
    const side = document.querySelector('[data-testid="side-nav"]') as HTMLElement;
    const button = document.querySelector('[data-testid="nav-collapse"]') as HTMLElement;
    const labelShown = () => (side.textContent ?? '').includes('Библиотеки');
    const before = {
      width: Math.round(side.getBoundingClientRect().width),
      label: labelShown(),
      transition: getComputedStyle(side).transitionProperty,
    };
    button.click();
    // Один кадр после нажатия: переход ширины успел бы только начаться.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    return {
      before,
      after: {
        width: Math.round(side.getBoundingClientRect().width),
        label: labelShown(),
      },
    };
  });

  expect(measured.before.label).toBe(true);
  expect(measured.before.transition).not.toContain('width');
  // В первом же кадре колонка уже узкая, и подписи уже скрыты.
  expect(measured.after.label).toBe(false);
  expect(measured.after.width).toBeLessThan(measured.before.width / 2);
});

test('левое меню держит разделы и действия внутри своих границ', async ({ page }) => {
  // Разделы стоят сверху, служебные действия — внизу меню: колонка не обрезает
  // ни то, ни другое.
  await page.setViewportSize({ width: 1600, height: 800 });
  await page.goto('/');

  const side = page.getByTestId('side-nav');
  const sideBox = await side.boundingBox();
  const nav = page.getByTestId('section-nav');
  const navBox = await nav.boundingBox();
  const settings = page.getByTestId('nav-settings');
  const settingsBox = await settings.boundingBox();
  expect(sideBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(settingsBox).not.toBeNull();

  // Разделы сверху, действия — ниже них и внутри меню.
  expect(navBox!.y).toBeGreaterThanOrEqual(sideBox!.y - 1);
  expect(settingsBox!.y).toBeGreaterThanOrEqual(navBox!.y + navBox!.height - 1);
  expect(settingsBox!.y + settingsBox!.height).toBeLessThanOrEqual(
    sideBox!.y + sideBox!.height + 1,
  );
  expect(settingsBox!.x).toBeGreaterThanOrEqual(sideBox!.x - 1);
  expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(sideBox!.x + sideBox!.width + 1);

  // Порядок разделов слева направо: проекты, библиотека, заметки.
  const order = await nav
    .getByRole('button')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).getAttribute('aria-label') ?? ''),
    );
  const sections = order.filter((label) => ['Проекты', 'Библиотеки', 'Заметки'].includes(label));
  expect(sections).toEqual(['Проекты', 'Библиотеки', 'Заметки']);
});

test('на узком окне шапка показывает только имя выбранного, без раздела', async ({ page }) => {
  // Планшетная ширина: меню разделов уже иконками, а название раздела в тексте
  // шапки дублировало бы его и занимало место.
  await page.setViewportSize({ width: 800, height: 800 });
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => ({ path: '/demo-library', provider_name: 'books-source' }),
      },
    };
  });
  await page.goto('/');
  await showLibraryBookList(page);

  // Открыта библиотека: в шапке только имя библиотеки, без названия раздела —
  // на узком окне раздел показывают иконки меню.
  const context = page.getByTestId('app-context');
  await expect(context).toHaveText('demo-library');
  await expect(context).not.toContainText('Библиотеки');
  // Полный путь с разделом остаётся в подсказке.
  await expect(context).toHaveAttribute('title', 'demo-library');

  // Открыто проект: то же правило.
  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  const picker = page.getByTestId('project-picker-item');
  if (await picker.count()) {
    await picker.first().click();
  }
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  // В проекте шапки с контекстом нет: сверху стоит панель активной
  // вкладки, и она называет книгу.
  await expect(page.getByTestId('app-context')).toHaveCount(0);
});
