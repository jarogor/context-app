import { expect, test } from '@playwright/test';
import {
  booksPanel,
  ensureBooksPanel,
  addBookToProject,
  enableOpenLastProject,
  ensureProjectRail,
} from './project-area';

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
        window_pane_limit: () =>
          (window as unknown as { __TEXTURE_MOCK_PANE_LIMIT__?: number })
            .__TEXTURE_MOCK_PANE_LIMIT__ ?? 3,
      },
    };
  }, ACTIVE_LIBRARY);
});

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

function visiblePanes(page: import('@playwright/test').Page) {
  return page.locator('[data-testid="project-pane"]:visible');
}

async function paneBoxes(page: import('@playwright/test').Page, axis: 'x' | 'y') {
  const boxes = await visiblePanes(page).evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().toJSON()),
  );
  return boxes.sort((left, right) => left[axis] - right[axis]);
}

function row(page: import('@playwright/test').Page, title: string) {
  return booksPanel(page).locator('[data-testid="open-books-item"]', { hasText: title });
}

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
  await expect(visiblePanes(page)).toHaveCount(1);
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  const [left, right] = await paneBoxes(page, 'x');
  expect(Math.round(left.y)).toBe(Math.round(right.y));
  expect(right.x).toBeGreaterThan(left.x + left.width - 4);
  expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(4);
  expect(left.width).toBeGreaterThan(200);
});

test('подпись о числе областей называет вкладки и не липнет к кнопке', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  const metrics = await page.evaluate(() => {
    const label = document.querySelector('[data-testid="book-bar-panes"]') as HTMLElement;
    const lead = document.querySelector('[data-testid="book-bar-lead"]') as HTMLElement;
    const labelBox = label.getBoundingClientRect();
    const leadBox = lead.getBoundingClientRect();
    return {
      text: label.textContent?.trim() ?? '',
      gap: Math.round(labelBox.left - leadBox.right),
    };
  });

  expect(metrics.text).toBe('2 вкладки');
  expect(metrics.gap).toBeGreaterThanOrEqual(8);
});

test('вкладка встаёт друг под другом и делит высоту', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-rows').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  const [top, bottom] = await paneBoxes(page, 'y');
  expect(Math.round(top.x)).toBe(Math.round(bottom.x));
  expect(bottom.y).toBeGreaterThan(top.y + top.height - 4);
});

test('кнопка на вкладке вставляет её до опорной', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Вторая книга', 'before');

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
  await expect(heads.filter({ hasText: 'Третья книга' })).toHaveCount(1);
  await expect(heads.filter({ hasText: 'Демо-книга' })).toHaveCount(1);

  await heads.filter({ hasText: 'Демо-книга' }).click();
  await expect(
    page.locator('[data-testid="project-pane"][data-tab-id]').filter({ hasText: 'Демо-книга' }),
  ).toHaveAttribute('data-active', 'true');
});

test('формат и путь каждой области видны по её вкладке', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  await expect(page.getByTestId('book-bar').getByTestId('book-bar-path')).toHaveCount(0);
  await expect(page.getByTestId('project-pane-foot')).toHaveCount(0);

  const heads = page.getByTestId('project-pane-head');
  await expect(heads).toHaveCount(2);
  await expect(heads.filter({ hasText: 'Демо-книга' })).toHaveCount(1);
  await expect(heads.filter({ hasText: 'Третья книга' })).toHaveCount(1);
});

test('удаление области возвращает одиночный режим', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  await page.getByTestId('project-pane-remove').last().click();

  await expect(visiblePanes(page)).toHaveCount(1);
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
});

test('области занимают всю область чтения от панели до свободного края', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const edges = () =>
    page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector) as HTMLElement | null;
        return element ? element.getBoundingClientRect().toJSON() : null;
      };
      const panes = [...document.querySelectorAll('[data-testid="project-pane"]')]
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.getBoundingClientRect().toJSON());
      return {
        reading: rect('[data-testid="project-reading"]'),
        books: rect('[data-testid="open-books-panel"]'),
        panes,
      };
    });

  const withPanel = await edges();
  for (const pane of withPanel.panes) {
    expect(Math.round(pane.top)).toBe(Math.round(withPanel.reading.top));
    expect(Math.round(pane.bottom)).toBe(Math.round(withPanel.reading.bottom));
  }
  expect(withPanel.books).not.toBeNull();
  expect(Math.round(Math.min(...withPanel.panes.map((pane) => pane.left)))).toBe(
    Math.round(withPanel.books!.right),
  );
  expect(
    Math.round(withPanel.reading.right - Math.max(...withPanel.panes.map((pane) => pane.right))),
  ).toBe(0);

  await page.getByTestId('project-books-toggle').click();
  await expect(page.getByTestId('open-books-panel')).toHaveCount(0);
  const withoutPanel = await edges();
  expect(
    Math.round(
      Math.min(...withoutPanel.panes.map((pane) => pane.left)) - withoutPanel.reading.left,
    ),
  ).toBe(0);
  expect(
    Math.round(
      withoutPanel.reading.right - Math.max(...withoutPanel.panes.map((pane) => pane.right)),
    ),
  ).toBe(0);
  const strips = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="project-pane-head"]')]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.parentElement!.getBoundingClientRect().toJSON()),
  );
  for (const strip of strips) {
    expect(Math.round(strip.top)).toBe(Math.round(withoutPanel.reading.top));
  }
});

test('полоса вкладки стоит на фоне панелей и показывает активную вкладку', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const colors = await page.evaluate(() => {
    const bg = (element: Element | null) => {
      let current = element;
      while (current) {
        const color = getComputedStyle(current).backgroundColor;
        if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') {
          return color;
        }
        current = current.parentElement;
      }
      return '';
    };
    const reading = document.querySelector('[data-testid="project-reading"]');
    return {
      panel: bg(reading),
      panels: bg(document.querySelector('[data-testid="open-books-panel"]')),
      panes: [...document.querySelectorAll('[data-testid="project-pane"]')]
        .filter(
          (pane) =>
            pane.getBoundingClientRect().width > 0 &&
            pane.querySelector('[data-testid="project-pane-head"]'),
        )
        .map((pane) => ({
          active: pane.getAttribute('data-active'),
          head: bg(pane.querySelector('[data-testid="project-pane-head"]')?.parentElement ?? null),
        })),
    };
  });

  const active = colors.panes.find((pane) => pane.active === 'true')!;
  const inactive = colors.panes.find((pane) => pane.active === 'false')!;

  expect(inactive.head).toBe(colors.panel);
  expect(colors.panel).toBe(colors.panels);
  expect(active.head).not.toBe(inactive.head);
  expect(active.head).not.toBe(colors.panel);
});

test('активная область чтения обведена цветом активной шапки', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const panes = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="project-pane"]')]
      .filter(
        (pane) =>
          pane.getBoundingClientRect().width > 0 &&
          pane.querySelector('[data-testid="project-pane-head"]'),
      )
      .map((pane) => {
        const head = pane.querySelector('[data-testid="project-pane-head"]')?.parentElement ?? null;
        const outline = pane.querySelector('[data-testid="project-pane-outline"]');
        const headLine = pane.querySelector('[data-testid="project-pane-head-line"]');
        const style = outline ? getComputedStyle(outline) : null;
        const lineStyle = headLine ? getComputedStyle(headLine) : null;
        return {
          active: pane.getAttribute('data-active'),
          width: style ? Number.parseFloat(style.borderTopWidth) : 0,
          color: style?.borderTopColor ?? '',
          head: head ? getComputedStyle(head).backgroundColor : '',
          headLineHeight: lineStyle ? Number.parseFloat(lineStyle.height) : 0,
          headLineColor: lineStyle?.backgroundColor ?? '',
          outlined: Boolean(outline),
          hasHeadLine: Boolean(headLine),
        };
      }),
  );

  const active = panes.find((pane) => pane.active === 'true')!;
  const inactive = panes.find((pane) => pane.active === 'false')!;

  expect(active.outlined).toBe(true);
  expect(active.width).toBeGreaterThanOrEqual(3);
  expect(active.color).toBe(active.head);
  expect(active.hasHeadLine).toBe(true);
  expect(active.headLineHeight).toBe(1);
  expect(inactive.outlined).toBe(false);
  expect(inactive.hasHeadLine).toBe(true);
  expect(inactive.headLineHeight).toBe(1);
  expect(inactive.headLineColor).toBe(active.headLineColor);
});

test('номер вкладки — круглая метка с равными отступами в полосе', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');

  const metrics = await page.evaluate(() => {
    const pane = document.querySelector(
      '[data-testid="project-pane"][data-active="true"]',
    ) as HTMLElement;
    const head = pane.querySelector('[data-testid="project-pane-head"]') as HTMLElement;
    const strip = head.parentElement as HTMLElement;
    const number = head.querySelector('span') as HTMLElement;
    const close = pane.querySelector('[data-testid="project-pane-remove"]') as HTMLElement;
    const style = getComputedStyle(strip);
    const numberStyle = getComputedStyle(number);
    const box = (element: Element) => element.getBoundingClientRect().toJSON();
    return {
      number: box(number),
      close: box(close),
      strip: box(strip),
      numberRadius: Number.parseFloat(numberStyle.borderTopLeftRadius),
      numberFont: Number.parseFloat(numberStyle.fontSize),
      labelFont: Number.parseFloat(
        getComputedStyle(head.querySelector('[data-testid="project-tab"]') as HTMLElement).fontSize,
      ),
      padding: {
        top: Number.parseFloat(style.paddingTop),
        right: Number.parseFloat(style.paddingRight),
        bottom: Number.parseFloat(style.paddingBottom),
        left: Number.parseFloat(style.paddingLeft),
      },
    };
  });

  expect(Math.round(metrics.number.width)).toBe(Math.round(metrics.number.height));
  expect(metrics.numberRadius).toBeGreaterThanOrEqual(metrics.number.width / 2);
  expect(metrics.numberFont).toBeGreaterThan(0);
  expect(metrics.numberFont).toBeLessThanOrEqual(metrics.labelFont);
  expect(metrics.padding.right).toBe(metrics.padding.left);
  expect(metrics.padding.top).toBe(metrics.padding.bottom);
  expect(metrics.padding.left).toBe(metrics.padding.top);
  const numberLeft = Math.round(metrics.number.left - metrics.strip.left);
  const numberTop = Math.round(metrics.number.top - metrics.strip.top);
  const numberBottom = Math.round(metrics.strip.bottom - metrics.number.bottom);
  expect(numberLeft).toBe(numberTop);
  expect(numberTop).toBe(numberBottom);
  expect(Math.round(metrics.strip.right - metrics.close.right)).toBe(metrics.padding.right);
  const closeCenter = metrics.close.top + metrics.close.height / 2;
  expect(Math.round(closeCenter)).toBe(Math.round(metrics.strip.top + metrics.strip.height / 2));
});

test('полоса вкладки держит ту же высоту, что строка книги', async ({ page }) => {
  await projectWithTabs(page);

  const sizes = await page.evaluate(() => {
    const head = document.querySelector('[data-testid="project-pane-head"]') as HTMLElement;
    const strip = head.parentElement as HTMLElement;
    const bar = document.querySelector('[data-testid="book-bar"]') as HTMLElement;
    return {
      strip: strip.getBoundingClientRect().height,
      bar: bar.getBoundingClientRect().height,
    };
  });

  expect(sizes.strip).toBeLessThanOrEqual(sizes.bar);
});

test('шапка области одной высоты в раскладке и в одиночном режиме', async ({ page }) => {
  await projectWithTabs(page);

  const height = async () =>
    page.evaluate(() => {
      const head = document.querySelector('[data-testid="project-pane-head"]') as HTMLElement;
      const strip = head.parentElement as HTMLElement;
      return Math.round(strip.getBoundingClientRect().height);
    });

  await page.getByTestId('project-layout-single').click();
  const single = await height();

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);
  const split = await height();

  expect(single).toBe(split);
  await expect(page.getByTestId('project-pane-remove').first()).toBeVisible();
});

test('шапка и содержимое области — единый блок без скруглений', async ({ page }) => {
  await projectWithTabs(page);
  await page.getByTestId('project-layout-single').click();

  const metrics = await page.evaluate(() => {
    const pane = document.querySelector(
      '[data-testid="project-pane"][data-active="true"]',
    ) as HTMLElement;
    const strip = pane.querySelector('[data-testid="project-pane-head"]')
      ?.parentElement as HTMLElement;
    const content = pane.querySelector('[data-testid="project-tab-page"]') as HTMLElement;
    const style = getComputedStyle(strip);
    const contentStyle = getComputedStyle(content);
    const stripBox = strip.getBoundingClientRect();
    const contentBox = content.getBoundingClientRect();
    const corners = (value: CSSStyleDeclaration) =>
      [
        value.borderTopLeftRadius,
        value.borderTopRightRadius,
        value.borderBottomRightRadius,
        value.borderBottomLeftRadius,
      ].map((corner) => Number.parseFloat(corner));
    return {
      stripRadius: corners(style),
      pageRadius: corners(contentStyle),
      gap: Math.round(contentBox.top - stripBox.bottom),
      widths: [Math.round(stripBox.width), Math.round(contentBox.width)],
    };
  });

  expect(metrics.stripRadius).toEqual([0, 0, 0, 0]);
  expect(metrics.pageRadius).toEqual([0, 0, 0, 0]);
  expect(metrics.gap).toBe(0);
  expect(metrics.widths[0]).toBe(metrics.widths[1]);
});

test('клик по книге неактивной области активирует вкладку сразу', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  const panes = page.getByTestId('project-pane');
  await expect(panes).toHaveCount(3);
  await expect(visiblePanes(page)).toHaveCount(2);

  const inactive = page.locator('[data-testid="project-pane"][data-active="false"]:visible');
  const book = inactive.locator('iframe').first();
  await book.waitFor({ timeout: 30000 });
  await expect(inactive.getByTestId('project-pane-activate')).toHaveCount(0);

  const box = (await book.boundingBox())!;
  const hit = await page.evaluate(
    ([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return { tag: el?.tagName ?? '', cursor: el ? getComputedStyle(el).cursor : '' };
    },
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(hit.tag).toBe('IFRAME');
  expect(hit.cursor).not.toBe('pointer');

  const tabId = await inactive.getAttribute('data-tab-id');
  await book.click();
  const activePane = page.locator('[data-testid="project-pane"][data-active="true"]:visible');
  await expect(activePane).toHaveCount(1);
  expect(await activePane.getAttribute('data-tab-id')).toBe(tabId);
});

test('закрытие вкладки убирает её область, остальные остаются', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  await row(page, 'Демо-книга').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Закрыть вкладку' }).click();

  await expect(visiblePanes(page)).toHaveCount(1);
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'single');
  await expect(page.getByTestId('project-pane-head')).toContainText('Вторая книга');
});

test('выбор вкладки вне раскладки показывает её областью', async ({ page }) => {
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  await row(page, 'Вторая книга').getByRole('button').first().click();

  await expect(visiblePanes(page)).toHaveCount(3);
  await expect(page.locator('[data-testid="project-pane"][data-active="true"]')).toContainText(
    'Вторая книга',
  );
});

test('предел областей скрывает кнопки добавления', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_PANE_LIMIT__?: number }).__TEXTURE_MOCK_PANE_LIMIT__ = 2;
  });
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(visiblePanes(page)).toHaveCount(2);

  await expect(page.getByTestId('open-books-pane-after')).toHaveCount(0);
  await ensureBooksPanel(page);
  await expect(page.getByTestId('open-books-pane-after')).toHaveCount(0);
});

test('выбранная раскладка переживает перезагрузку', async ({ page }) => {
  await enableOpenLastProject(page);
  await projectWithTabs(page);

  await page.getByTestId('project-layout-columns').click();
  await addPane(page, 'Демо-книга', 'after');
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'columns');
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('projects')))
    .toContain('"layout":"columns"');
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('projects')))
    .toContain('"pane_tab_ids"');

  await page.reload();
  await expect(page.getByTestId('project-panes')).toHaveAttribute('data-layout', 'columns');
  await expect(visiblePanes(page)).toHaveCount(2);
});
