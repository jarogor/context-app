import { expect, test } from '@playwright/test';
import { ensureLibraryRail, openCurrentProject, showLibraryBookList } from './project-area';

async function showLibrary(page: import('@playwright/test').Page) {
  await showLibraryBookList(page);
}

test('знак приложения — логотип из файла, окрашенный в акцент темы', async ({ page }) => {
  await page.goto('/');
  const name = page.getByTestId('app-name');
  await expect(name).toBeVisible();

  const box = await name.boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(1);
  await expect(name).toHaveClass(/text-primary/);
  await expect(name.locator('svg')).toHaveCount(1);
  await expect(name.locator('svg path')).toHaveCount(3);

  const primary = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-primary)';
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  const logoColor = await name
    .locator('svg path')
    .first()
    .evaluate((path) => getComputedStyle(path).fill);
  expect(logoColor).toBe(primary);

  await page.getByLabel('Переключить тему', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  const darkLogoColor = await name
    .locator('svg path')
    .first()
    .evaluate((path) => getComputedStyle(path).fill);
  expect(darkLogoColor).toBeTruthy();
  await expect(name).toHaveAttribute('aria-label', 'Контекст');
});

test('оболочка показывает панель и переключает настройки', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('project-area')).toBeVisible();

  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('section-nav')).toBeVisible();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await expect(menu.getByRole('button', { name: 'Общие' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Система' })).toBeVisible();

  await menu.getByRole('button', { name: 'Система' }).click();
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

  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await expect(page.getByTestId('section-nav')).toBeVisible();
});

test('левое меню запоминает свёрнутость между запусками', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');

  await page.getByTestId('nav-collapse').click();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'true');

  await page.reload();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'true');

  await page.getByTestId('nav-collapse').click();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');
  await page.reload();
  await expect(page.getByTestId('side-nav')).toHaveAttribute('data-collapsed', 'false');
});

test('при запуске раздел проектов открыт, но проект не выбран', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByLabel('Проекты', { exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('project-not-selected')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(page.getByTestId('project-pane-head')).toHaveCount(0);
  await expect(page.getByTestId('project-header-name')).toHaveText('Проекты');
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  await page.getByTestId('project-open').first().click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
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
  await expect(page.getByTestId('library-page')).toBeVisible();

  await page.getByLabel('Проекты', { exact: true }).click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
});

test('кнопка проекта нажата, пока раздел открыт', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);

  const project = page.getByLabel('Проекты', { exact: true });

  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-tabs')).toBeVisible();

  await page.getByTestId('nav-library').click();
  await expect(project).toHaveAttribute('aria-pressed', 'false');

  await project.click();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
  await expect(project).toHaveAttribute('aria-pressed', 'true');
});

test('панель библиотек показывает историю с временем', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('nav-library').click();
  await ensureLibraryRail(page);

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

  await expect(project).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-tabs')).toBeVisible();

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

  await libraries.click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await libraries.click();
  await expect(page.getByTestId('library-page')).toBeVisible();

  await notes.click();
  await expect(page.getByTestId('notes-library')).toBeVisible();
  await notes.click();
  await expect(page.getByTestId('notes-library')).toBeVisible();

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
  for (const width of [600, 1400]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await page.getByTestId('nav-library').click();
    await expect(page.getByTestId('library-page')).toBeVisible();

    await page.getByTestId('app-context-name').click();
    const dialog = page.getByTestId('library-switcher');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByPlaceholder('Поиск библиотеки')).toBeVisible();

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
  await expect(nav).toHaveAttribute('data-mobile', 'false');
  await expect(nav.getByText('Заметки')).toBeVisible();
  await expect(page.getByTestId('nav-notes')).toHaveAttribute('aria-label', 'Заметки');

  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('nav-notes')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-pressed', 'false');
});

test('значок сворачивания стоит на линии значков соседних кнопок', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/');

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
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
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
  expect(measured.after.label).toBe(false);
  expect(measured.after.width).toBeLessThan(measured.before.width / 2);
});

test('левое меню держит разделы и действия внутри своих границ', async ({ page }) => {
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

  expect(navBox!.y).toBeGreaterThanOrEqual(sideBox!.y - 1);
  expect(settingsBox!.y).toBeGreaterThanOrEqual(navBox!.y + navBox!.height - 1);
  expect(settingsBox!.y + settingsBox!.height).toBeLessThanOrEqual(
    sideBox!.y + sideBox!.height + 1,
  );
  expect(settingsBox!.x).toBeGreaterThanOrEqual(sideBox!.x - 1);
  expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(sideBox!.x + sideBox!.width + 1);

  const order = await nav
    .getByRole('button')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).getAttribute('aria-label') ?? ''),
    );
  const sections = order.filter((label) => ['Проекты', 'Библиотеки', 'Заметки'].includes(label));
  expect(sections).toEqual(['Проекты', 'Библиотеки', 'Заметки']);
});

test('на узком окне шапка показывает только имя выбранного, без раздела', async ({ page }) => {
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

  const context = page.getByTestId('app-context');
  await expect(context).toHaveText('demo-library');
  await expect(context).not.toContainText('Библиотеки');
  await expect(context).toHaveAttribute('title', 'demo-library');

  const library = page.locator('main');
  await library.getByRole('button', { name: /Демо-книга/ }).click();
  await library.getByRole('button', { name: /Читать/ }).click();
  const picker = page.getByTestId('project-picker-item');
  if (await picker.count()) {
    await picker.first().click();
  }
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(page.getByTestId('app-context')).toHaveCount(0);
});
