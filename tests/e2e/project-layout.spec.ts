import { expect, test } from '@playwright/test';
import {
  booksPanel,
  ensureBooksPanel,
  addBookToProject,
  enableOpenLastProject,
  ensureProjectRail,
} from './project-area';

/**
 * Раскладка областей чтения.
 *
 * Раскладка — свойство проекта: выбранная пользователем она переживает
 * перезапуск. Области собираются кнопками на строках списка вкладок: у вкладки
 * нажимают «слева/справа» или «сверху/снизу», и она встаёт рядом с опорной
 * (активной) вкладкой.
 */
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
        // Предел областей читается на бутстрапе. Тест задаёт его глобальной
        // переменной до загрузки страницы; без неё действует значение 3.
        window_pane_limit: () =>
          (window as unknown as { __TEXTURE_MOCK_PANE_LIMIT__?: number })
            .__TEXTURE_MOCK_PANE_LIMIT__ ?? 3,
      },
    };
  }, ACTIVE_LIBRARY);
});

/** Создание проекта с тремя открытыми вкладками. */
async function projectWithTabs(page: import('@playwright/test').Page) {
  await page.goto('/');
  await ensureProjectRail(page);
  await page.getByTestId('project-switcher-add').click();
  await page.getByPlaceholder('Новый проект').fill('Гераклит и Парменид');
  await page.getByTestId('project-composer-create').click();
  await page.getByTestId('project-tabs').waitFor();

  await addBookToProject(page, 'Демо-книга');
  await addBookToProject(page, 'Вторая книга');
  await addBookToProject(page, 'Третья книга');
}

/** Видимые области чтения. */
function visiblePanes(page: import('@playwright/test').Page) {
  return page.locator('[data-testid="project-pane"]:visible');
}

/**
 * Границы видимых областей в порядке чтения.
 *
 * Контейнеры стоят в постоянном порядке DOM (перемещение `<iframe>` перезагружало
 * бы книгу), а места областей задаются порядком состава. Поэтому слева-направо и
 * сверху-вниз области упорядочиваются по своим границам, а не по разметке.
 */
async function paneBoxes(page: import('@playwright/test').Page, axis: 'x' | 'y') {
  const boxes = await visiblePanes(page).evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().toJSON()),
  );
  return boxes.sort((left, right) => left[axis] - right[axis]);
}

/** Строка вкладки в панели списка по названию книги. */
function row(page: import('@playwright/test').Page, title: string) {
  return booksPanel(page).locator('[data-testid="open-books-item"]', { hasText: title });
}

/** Добавление вкладки областью кнопкой на её строке. */
async function addPane(
  page: import('@playwright/test').Page,
  title: string,
  direction: 'before' | 'after',
) {
  await ensureBooksPanel(page);
  await row(page, title).getByTestId(`open-books-pane-${direction}`).click();
}

test('одна область показывает только активную вкладку', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-single').click();

  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
  await expect(visiblePanes(page)).toHaveCount(1);
});

test('вкладка встаёт рядом с опорной и делит ширину', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  // Раскладка оставляет активную вкладку одной областью: вторая добавляется
  // кнопкой на строке списка.
  await expect(visiblePanes(page)).toHaveCount(1);
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  const [left, right] = await paneBoxes(page, 'x');
  // Рядом — одна высота и разные колонки.
  expect(Math.round(left.y)).toBe(Math.round(right.y));
  expect(right.x).toBeGreaterThan(left.x + left.width - 4);
  expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(4);
  expect(left.width).toBeGreaterThan(200);
});

test('вкладка встаёт друг под другом и делит высоту', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-rows').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  const [top, bottom] = await paneBoxes(page, 'y');
  // Друг под другом — одна ширина и разные строки.
  expect(Math.round(top.x)).toBe(Math.round(bottom.x));
  expect(bottom.y).toBeGreaterThan(top.y + top.height - 4);
});

test('кнопка на вкладке вставляет её до опорной', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Вторая книга', 'before');

  // Вторая книга встала первой, а опорная (третья, активная) — второй.
  const panes = await paneBoxes(page, 'x');
  expect(panes).toHaveLength(2);
  const texts = await visiblePanes(page).evaluateAll((elements) =>
    elements
      .map((element) => ({
        x: element.getBoundingClientRect().x,
        text: element.textContent ?? '',
      }))
      .sort((left, right) => left.x - right.x)
      .map((item) => item.text),
  );
  expect(texts[0]).toContain('Вторая книга');
  expect(texts[1]).toContain('Третья книга');
});

test('область подписана вкладкой и переключает активную', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  const heads = page.getByTestId('project-pane-head');
  await expect(heads).toHaveCount(2);
  // Первой стоит опорная (третья, активная) вкладка, второй — добавленная.
  await expect(heads.filter({ hasText: 'Третья книга' })).toHaveCount(1);
  await expect(heads.filter({ hasText: 'Демо-книга' })).toHaveCount(1);

  // Нажатие на полосу области делает её вкладку активной.
  await heads.filter({ hasText: 'Демо-книга' }).click();
  await expect(
    page.locator('[data-testid="project-pane"][data-tab-id]').filter({ hasText: 'Демо-книга' }),
  ).toHaveAttribute('data-active', 'true');
});

test('формат и путь стоят в каждой области своей полосой', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  // Путь в общей нижней строке больше не показывается: у каждой области своя
  // книга, и путь принадлежит ей.
  await expect(page.getByTestId('book-bar').getByTestId('book-bar-path')).toHaveCount(0);

  const feet = page.getByTestId('project-pane-foot');
  await expect(feet).toHaveCount(2);
  // У каждой области путь своей книги: одинаковых путей у двух областей нет.
  const paths = await feet.getByTestId('project-pane-path').allTextContents();
  expect(paths.sort()).toEqual(['/demo-library/demo-1.epub', '/demo-library/demo-3.epub']);
  await expect(feet.getByTestId('project-pane-format')).toHaveText(['EPUB', 'EPUB']);
});

test('удаление области возвращает одиночный режим', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  // Убираем одну область: остаётся одна, и раскладка складывается сама.
  await page.getByTestId('project-pane-remove').last().click();

  await expect(visiblePanes(page)).toHaveCount(1);
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
});

test('области стоят вплотную к панелям, зазора вокруг нет', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const boxes = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector) as HTMLElement;
      return element.getBoundingClientRect().toJSON();
    };
    return {
      reading: rect('[data-testid="project-reading"]'),
      panes: [...document.querySelectorAll('[data-testid="project-pane"]')]
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.getBoundingClientRect().toJSON()),
      heads: [...document.querySelectorAll('[data-testid="project-pane-head"]')]
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.getBoundingClientRect().toJSON()),
      feet: [...document.querySelectorAll('[data-testid="project-pane-foot"]')]
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.getBoundingClientRect().toJSON()),
    };
  });

  // Верх области начинается с полосы вкладки, низ — с футера: полей у
  // раскладки нет, и полезное место не съедается.
  for (const pane of boxes.panes) {
    expect(Math.round(pane.top)).toBe(Math.round(boxes.reading.top));
    expect(Math.round(pane.bottom)).toBe(Math.round(boxes.reading.bottom));
  }
  // Крайняя левая и крайняя правая области прижаты к краям области чтения.
  const left = Math.min(...boxes.panes.map((pane) => pane.left));
  const right = Math.max(...boxes.panes.map((pane) => pane.right));
  expect(Math.round(left)).toBe(Math.round(boxes.reading.left));
  expect(Math.round(right)).toBe(Math.round(boxes.reading.right));
  // Полоса вкладки — первое, футер — последнее в области.
  for (const head of boxes.heads) {
    expect(Math.round(head.top)).toBe(Math.round(boxes.reading.top));
  }
  for (const foot of boxes.feet) {
    expect(Math.round(foot.bottom)).toBe(Math.round(boxes.reading.bottom));
  }
});

test('шапка и футер вкладки одного цвета и отличаются от панелей', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const colors = await page.evaluate(() => {
    const bg = (element: Element | null) =>
      element ? getComputedStyle(element).backgroundColor : '';
    const reading = document.querySelector('[data-testid="project-reading"]');
    return {
      panel: bg(reading),
      panes: [...document.querySelectorAll('[data-testid="project-pane"]')]
        .filter((pane) => pane.getBoundingClientRect().width > 0)
        .map((pane) => ({
          active: pane.getAttribute('data-active'),
          head: bg(pane.querySelector('[data-testid="project-pane-head"]')?.parentElement ?? null),
          foot: bg(pane.querySelector('[data-testid="project-pane-foot"]')),
        })),
    };
  });

  const active = colors.panes.find((pane) => pane.active === 'true')!;
  const inactive = colors.panes.find((pane) => pane.active === 'false')!;

  // Шапка и футер вкладки — одна полоса: вкладка читается одним блоком,
  // поэтому цвета половин совпадают.
  for (const pane of colors.panes) {
    expect(pane.foot).toBe(pane.head);
  }
  // Полоса отделена от панели вокруг и в неактивной, и в активной вкладке.
  expect(inactive.head).not.toBe(colors.panel);
  expect(active.head).not.toBe(colors.panel);
  // Выбранная книга отличается от прочих вкладок.
  expect(active.head).not.toBe(inactive.head);
});

test('футер области ниже строки книги и набран мельче', async ({ page }) => {
  await projectWithTabs(page);

  const sizes = await page.evaluate(() => {
    const foot = document.querySelector('[data-testid="project-pane-foot"]') as HTMLElement;
    const bar = document.querySelector('[data-testid="book-bar"]') as HTMLElement;
    const path = document.querySelector('[data-testid="project-pane-path"]') as HTMLElement;
    return {
      foot: foot.getBoundingClientRect().height,
      bar: bar.getBoundingClientRect().height,
      pathFont: Number.parseFloat(getComputedStyle(path).fontSize),
    };
  });

  // Футер служебный: он ниже строки книги, а путь в нём мельче обычного поля.
  expect(sizes.foot).toBeLessThan(sizes.bar);
  expect(sizes.pathFont).toBeLessThan(12);
});

test('закрытие вкладки убирает её область, остальные остаются', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  // Закрываем книгу, которая стоит в раскладке: её область уходит, а вторая
  // область остаётся и раскладка сохраняется.
  await row(page, 'Демо-книга').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Закрыть вкладку' }).click();

  await expect(visiblePanes(page)).toHaveCount(1);
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
  // Активной стала соседняя вкладка закрытой; книга при этом не потерялась.
  await expect(page.getByTestId('project-pane-head')).toContainText('Вторая книга');
});

test('выбор вкладки вне раскладки показывает её областью', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  // Клик по вкладке, которой нет в раскладке, — переход к книге: она встаёт
  // областью, а не прячется за краем.
  await row(page, 'Вторая книга').getByRole('button').first().click();

  await expect(visiblePanes(page)).toHaveCount(3);
  await expect(page.locator('[data-testid="project-pane"][data-active="true"]')).toContainText(
    'Вторая книга',
  );
});

test('предел областей гасит кнопки добавления', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_PANE_LIMIT__?: number }).__TEXTURE_MOCK_PANE_LIMIT__ = 2;
  });
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  // Предел в две области: свободная вкладка остаётся, но добавить её нечем.
  await expect(row(page, 'Вторая книга').getByTestId('open-books-pane-after')).toBeVisible();
  await ensureBooksPanel(page);
  await expect(row(page, 'Вторая книга').getByTestId('open-books-pane-after')).toBeDisabled();
});

test('выбранная раскладка переживает перезагрузку', async ({ page }) => {
  // Проект восстанавливается при запуске только по настройке: её и включает
  // сценарий, потому что проверяет сохранение раскладки.
  await enableOpenLastProject(page);
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'columns');
  // Сохранение асинхронное: ждём, пока раскладка и состав попадут в файл.
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('projects')))
    .toContain('"layout":"columns"');
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('projects')))
    .toContain('"pane_tab_ids"');

  await page.reload();
  // При запуске открывается сохранённый проект: раскладка читается из его полей.
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'columns');
  await expect(visiblePanes(page)).toHaveCount(2);
});
