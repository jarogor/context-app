import { expect, test } from '@playwright/test';
import { addBookToProject, openCurrentProject } from './project-area';

/** Ответ активной библиотеки для сценариев заметок. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => {
          const raw = window.localStorage.getItem('projects');
          return raw
            ? JSON.parse(raw)
            : {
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
              };
        },
        save_projects: (payload: unknown) => {
          const registry = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(registry));
          return { ok: true };
        },
      },
    };
  }, ACTIVE_LIBRARY);
});

/** Открытие текущего проекта. */
async function openProject(page: import('@playwright/test').Page) {
  await openCurrentProject(page);
}

/** Добавление книги вкладкой в проект: панель добавления, поиск, «Вкладкой». */
async function addBook(page: import('@playwright/test').Page, title: string) {
  await addBookToProject(page, title);
}

/** Открытие панели проекта (заметки, вкладки, свойства).
 *
 * На широком окне панель открывается своей кнопкой в полосе, на узком — из
 * меню панелей слева от вкладки: там отдельных кнопок нет.
 */
async function openPanel(page: import('@playwright/test').Page, label: string) {
  // Кнопка панели переключает её: нажатие на уже открытую закрыло бы панель.
  const panelByLabel: Record<string, string> = {
    Вкладки: 'open-books-panel',
    Заметки: 'notes-panel',
    Книга: 'properties-panel',
  };
  const testId = panelByLabel[label];
  if (
    testId &&
    (await page
      .getByTestId(testId)
      .isVisible()
      .catch(() => false))
  ) {
    return;
  }
  // Поиск только в панели проекта: в навигации есть одноимённые разделы.
  const bar = page.getByTestId('project-tabs');
  const direct = bar.getByRole('button', { name: label, exact: true });
  await direct.first().click();
}

/** Открытие панели заметок в проекте. */
async function openNotes(page: import('@playwright/test').Page) {
  await openPanel(page, 'Заметки');
  await expect(page.getByTestId('notes-panel')).toBeVisible();
}

/** Открытие раздела «Заметки» (реестр) из меню разделов. */
async function openNotesRegistry(page: import('@playwright/test').Page) {
  await page.getByTestId('nav-notes').click();
  await expect(page.getByTestId('notes-library')).toBeVisible();
}

/** Триггер выпадающего списка наборов заметок. */
function noteSetSelect(page: import('@playwright/test').Page) {
  // Поле выбора набора — комбобокс (WAI-ARIA), а не кнопка.
  return page.getByRole('combobox', { name: 'Набор заметок' });
}

/** Выбор набора заметок в выпадающем списке. */
async function selectNoteSet(page: import('@playwright/test').Page, name: string) {
  await noteSetSelect(page).click();
  await page.getByRole('option', { name: new RegExp(name) }).click();
}

/** Открытие списка наборов и проверка набора доступных вариантов. */
async function expectNoteSetOptions(
  page: import('@playwright/test').Page,
  expected: string[],
  absent: string[] = [],
) {
  await noteSetSelect(page).click();
  for (const name of expected) {
    await expect(page.getByRole('option', { name: new RegExp(name) })).toHaveCount(1);
  }
  for (const name of absent) {
    await expect(page.getByRole('option', { name: new RegExp(name) })).toHaveCount(0);
  }
  await page.keyboard.press('Escape');
}

/** Документ активной вкладки в области чтения.
 *
 * Открытые вкладки остаются смонтированными (переключение не перезагружает
 * книгу), поэтому документ адресуется странице активной вкладки.
 */
function bookDocument(page: import('@playwright/test').Page) {
  return page
    .locator('[data-testid="project-tab-page"][data-active="true"]')
    .locator('iframe[title="Содержимое книги"]')
    .contentFrame();
}

/** Выделение абзаца демо-книги и подтверждение создания заметки. */
async function highlightParagraph(page: import('@playwright/test').Page, text: string) {
  const paragraph = bookDocument(page).getByText(text);
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await page.getByTestId('quote-menu').getByTestId('note-color-yellow').click();
  // Создание заметки асинхронно. Дожидаемся её появления, иначе следующий шаг
  // (например, перезагрузка страницы) прервёт незавершённую запись, и заметка
  // не сохранится.
  await expect(page.getByTestId('notes-item-link').filter({ hasText: text }).first()).toBeVisible();
}

test('меню создания заметки закрывается кликом мимо него', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  const paragraph = bookDocument(page).getByText('Первый абзац книги.');
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await expect(page.getByTestId('quote-menu')).toBeVisible();

  // Клик в стороне от меню — по левому меню, вне области книги.
  await page.mouse.click(80, 400);

  // Меню не остаётся висеть: заметка без подтверждения не создаётся.
  await expect(page.getByTestId('quote-menu')).toHaveCount(0);
});

test('кнопка поиска гаснет, когда его место справа занимает книга', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Поиск открывает свою панель справа и зажигает свою кнопку.
  await page.getByTestId('reader-search-toggle').click();
  await expect(page.getByTestId('search-panel')).toBeVisible();
  await expect(page.getByTestId('reader-search-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-properties-toggle')).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Вкладки стоят слева и правую панель не трогают: поиск остаётся открытым.
  // Панель вкладок уже могла быть открыта добавлением книги — тогда нажатие
  // её закрыло бы, поэтому открытие проверяется по состоянию.
  if (
    !(await page
      .getByTestId('open-books-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-books-toggle').click();
  }
  await expect(page.getByTestId('open-books-panel')).toBeVisible();
  await expect(page.getByTestId('search-panel')).toBeVisible();
  await expect(page.getByTestId('reader-search-toggle')).toHaveAttribute('aria-pressed', 'true');

  // Заметки и книга делят правое место: поиск уступает его.
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(page.getByTestId('search-panel')).toHaveCount(0);
  await expect(page.getByTestId('reader-search-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('project-properties-toggle')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  // Вкладки слева при этом остались.
  await expect(page.getByTestId('open-books-panel')).toBeVisible();
});

test('выделение показывает меню создания одной палитрой', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  const paragraph = bookDocument(page).getByText('Первый абзац книги.');
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });

  await expect(page.getByTestId('quote-menu')).toBeVisible();
  // Палитра меню создания — пять цветов, без чёрного.
  await expect(
    page.getByTestId('quote-menu').locator('button[data-testid^="note-color-"]'),
  ).toHaveCount(5);
  await expect(page.getByTestId('quote-menu').getByTestId('note-color-black')).toHaveCount(0);
  await expect(page.getByTestId('quote-menu').getByTestId('note-color-purple')).toBeVisible();

  // Кнопки закрытия у меню нет: отказ — клик мимо него. Лишняя кнопка рядом
  // с палитрой занимала место и дублировала то, что и так работает.
  await expect(page.getByTestId('quote-menu').getByRole('button', { name: 'Отмена' })).toHaveCount(
    0,
  );
  await expect(page.getByTestId('quote-menu').getByRole('button', { name: 'Закрыть' })).toHaveCount(
    0,
  );

  // Клик мимо меню закрывает его и не создаёт заметку.
  await page.mouse.click(80, 400);
  await expect(page.getByTestId('quote-menu')).toHaveCount(0);
  await expect(page.getByTestId('notes-item')).toHaveCount(0);
});

test('меню создания появляется у конца многострочного выделения', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Выделяем три абзаца: рамка диапазона накрывает всю ширину, и позиция по
  // её левому краю увела бы меню к левому отступу страницы.
  const geometry = await bookDocument(page)
    .locator('body')
    .evaluate((body) => {
      const paragraphs = Array.from(body.querySelectorAll('p')) as HTMLElement[];
      const range = body.ownerDocument.createRange();
      range.setStart(paragraphs[0], 0);
      const last = paragraphs[2].firstChild;
      range.setEnd(last ?? paragraphs[2], last ? (last.textContent?.length ?? 0) : 0);
      const rects = Array.from(range.getClientRects());
      const bounds = range.getBoundingClientRect();
      const selection = body.ownerDocument.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      paragraphs[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      const lastRect = rects[rects.length - 1];
      return {
        boundsLeft: bounds.left,
        lastRight: lastRect.right,
        pageLeftPadding: 90,
      };
    });

  await expect(page.getByTestId('quote-menu')).toBeVisible();
  const frameBox = await page
    .locator('[data-testid="project-tab-page"][data-active="true"]')
    .locator('iframe[title="Содержимое книги"]')
    .boundingBox();
  const menuBox = await page.getByTestId('quote-menu').boundingBox();
  // Меню стоит у конца выделения (правого края последней строки), а не у
  // левого отступа страницы.
  expect(menuBox!.x).toBeGreaterThan(frameBox!.x + geometry.pageLeftPadding + 100);
  expect(menuBox!.x).toBeLessThanOrEqual(frameBox!.x + geometry.lastRight + 2);
});

test('активное выделение показывает метки только у краёв выделения', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Выделяем три абзаца, не подтверждая заметку: это живое выделение на
  // несколько строк.
  await bookDocument(page)
    .locator('body')
    .evaluate((body) => {
      const paragraphs = Array.from(body.querySelectorAll('p')) as HTMLElement[];
      const range = body.ownerDocument.createRange();
      range.setStart(paragraphs[0], 0);
      const last = paragraphs[2].firstChild;
      range.setEnd(last ?? paragraphs[2], last ? (last.textContent?.length ?? 0) : 0);
      const selection = body.ownerDocument.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      paragraphs[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

  const layer = bookDocument(page).locator('.context-selection-layer');
  await expect(layer).toHaveCount(1);
  // Полосок несколько (по строке), но метки — только у первой и последней.
  const bands = bookDocument(page).locator('.context-selection-band');
  expect(await bands.count()).toBeGreaterThanOrEqual(3);
  const edges = await bookDocument(page)
    .locator('.context-selection-band')
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset.edge));
  expect(edges[0]).toBe('start');
  expect(edges[edges.length - 1]).toBe('end');
  expect(edges.slice(1, -1).every((edge) => edge === 'none')).toBe(true);

  /* Метка — внутренняя тень самой полосы, а не отдельный элемент. Её высота и
     положение берутся из того же прямоугольника, что и заливка, поэтому разойтись
     с полосой они не могут: отдельную метку приходилось подгонять под строку, и
     она снова «торчала» на каждой правке. */
  const left = await bookDocument(page)
    .locator('.context-selection-band')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        shadow: style.boxShadow,
        radius: style.borderRadius,
        // Отдельного элемента метки больше нет: её рисует сама полоса.
        before: getComputedStyle(element, '::before').content,
        after: getComputedStyle(element, '::after').content,
      };
    });
  expect(left.shadow).toContain('inset');
  expect(left.shadow).not.toBe('none');
  // Своего радиуса у полосы нет: скругление обрезало бы концы метки.
  expect(Number.parseFloat(left.radius)).toBe(0);
  expect(left.before).toBe('none');
  expect(left.after).toBe('none');

  /* Заливку и обводку краёв рисует один элемент слоя: их высота и положение
     берутся из одного прямоугольника, поэтому разойтись им нечем. Раньше
     заливку давало нативное `::selection` своим прямоугольником от движка, и на
     каждой правке обводка оказывалась другой высоты. */
  const band = await bookDocument(page)
    .locator('.context-selection-band')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      const rect = (element as HTMLElement).getBoundingClientRect();
      // Слой лежит в корне документа, а не внутри абзаца: нативную заливку
      // читаем с самого абзаца книги, иначе получили бы пустое значение и тест
      // проходил бы при любом оформлении.
      const paragraph = element.ownerDocument.querySelector('.context-chapter p');
      const native = paragraph ? getComputedStyle(paragraph, '::selection') : null;
      return {
        bandBackground: style.backgroundColor,
        nativeBackground: native ? native.backgroundColor : '',
        edgeWidth: style.boxShadow.includes('inset') ? '1px' : '0px',
        height: rect.height,
      };
    });
  expect(band.bandBackground).not.toBe('rgba(0, 0, 0, 0)');
  // Нативное выделение прозрачно: иначе заливка легла бы дважды своим
  // прямоугольником от движка, и обводка края расходилась бы с ней по высоте.
  expect(band.nativeBackground).toBe('rgba(0, 0, 0, 0)');
  expect(Number.parseFloat(band.edgeWidth)).toBeGreaterThan(0);
  /* Полоса идёт по строке: обводка на её краю той же высоты, что и заливка,
     потому что это один элемент. */
  expect(band.height).toBeGreaterThan(0);

  // Снятие выделения убирает слой и метки.
  await bookDocument(page)
    .locator('p')
    .first()
    .evaluate((element) => {
      element.ownerDocument.getSelection()?.removeAllRanges();
      element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await expect(page.getByTestId('quote-menu')).toHaveCount(0);
  await expect(bookDocument(page).locator('.context-selection-layer')).toHaveCount(0);
});

test('панель заметок показывает пустое состояние без книги', async ({ page }) => {
  await page.goto('/');
  await openProject(page);
  await openNotes(page);

  await expect(page.getByTestId('notes-panel-empty')).toBeVisible();
});

test('подсветка заметки-абзаца видна в тексте', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await highlightParagraph(page, 'Первый абзац книги.');

  const background = await bookDocument(page)
    .locator('mark.context-note')
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).toBe('rgb(242, 205, 82)');

  // Фон подсветки расширен до высоты строки: иначе между строками заметки
  // остаются щели, которых нет в PDF (там полосы строк уже включают интервал).
  const sizes = await bookDocument(page)
    .locator('mark.context-note')
    .first()
    .evaluate((element) => ({
      markHeight: element.getClientRects()[0]?.height ?? 0,
      lineHeight: Number.parseFloat(getComputedStyle(element.parentElement as Element).lineHeight),
    }));
  expect(Math.abs(sizes.markHeight - sizes.lineHeight)).toBeLessThan(1);
});

test('в тёмной теме фон подсветки непрозрачный, чтобы стык строк не темнел', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Тёмная сторона темы области чтения.
  await page.getByTestId('reader-theme-toggle').click();
  await expect(bookDocument(page).locator('html[data-reader-theme="dark"]')).toHaveCount(1);

  const background = await bookDocument(page)
    .locator('mark.context-note')
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  // Непрозрачный цвет: перенесённые куски подсветки перекрываются на доли
  // пикселя, и полупрозрачные слои складывали бы альфу в тёмную полосу.
  expect(background).toMatch(/^rgb\(/);
  expect(background).not.toMatch(/rgba\(/);
});

test('выделение текста создаёт заметку-цитату с подсветкой', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await highlightParagraph(page, 'Первый абзац книги.');

  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');
  const highlighted = bookDocument(page).locator('mark').first();
  await expect(highlighted).toHaveText('Первый абзац книги.');
});

test('создание заметки с выбранным цветом и смена цвета', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Создаём заметку синим цветом: подсветка и полоса записи — синие.
  const paragraph = bookDocument(page).getByText('Первый абзац книги.');
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await expect(page.getByTestId('quote-menu')).toBeVisible();
  await page.getByTestId('quote-menu').getByTestId('note-color-blue').click();
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');

  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-color', 'blue');
  // Подсветка на странице и метка заметки в списке — одна пара «заливка и
  // подпись»: синий плотный, текст под ним светлый, как в лейбле.
  const blue = await bookDocument(page)
    .locator('mark.context-note')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color };
    });
  expect(blue.background).toBe('rgb(16, 109, 197)');
  expect(blue.color).toBe('rgb(247, 243, 236)');

  // Смена цвета из меню заметки: полоса и подсветка становятся зелёными.
  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByTestId('menu-color-green').click();

  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-color', 'green');
  const green = await bookDocument(page)
    .locator('mark.context-note')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color };
    });
  // Зелёный светлый по природе — текст на нём тёмный, как у метки.
  expect(green.background).toBe('rgb(130, 217, 145)');
  expect(green.color).toBe('rgb(35, 24, 10)');
});

test('подсветка заметок разных цветов видна одновременно', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await highlightParagraph(page, 'Первый абзац книги.');

  const paragraph = bookDocument(page).getByText('Второй абзац книги.');
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.getByTestId('quote-menu').getByTestId('note-color-purple').click();
  await expect(page.getByTestId('notes-item')).toHaveCount(2);

  const colors = await bookDocument(page)
    .locator('mark.context-note')
    .evaluateAll((marks) => marks.map((mark) => mark.getAttribute('data-color')));
  expect(colors).toContain('yellow');
  expect(colors).toContain('purple');
});

test('заметки идут по расположению в книге, а не по времени добавления', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Сначала заметка ниже по тексту, затем выше: в списке верхняя должна быть первой.
  await highlightParagraph(page, 'Второй абзац книги.');
  await highlightParagraph(page, 'Первый абзац книги.');

  const links = page.getByTestId('notes-item-link');
  await expect(links).toHaveCount(2);
  await expect(links.first()).toContainText('Первый абзац книги.');
  await expect(links.last()).toContainText('Второй абзац книги.');
});

test('выделение восстанавливается после перезагрузки страницы', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Дожидаемся сохранения реестра: перезагрузка до записи восстановила бы
  // проект без вкладки.
  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.[0]?.tabs?.length ?? 0;
    })
    .toBe(1);

  await page.reload();
  await openProject(page);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await openNotes(page);

  await expect(bookDocument(page).locator('mark').first()).toHaveText('Первый абзац книги.');
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
});

test('меню заметки закрывается при снятии выделения', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  const paragraph = bookDocument(page).getByText('Первый абзац книги.');
  await paragraph.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await expect(page.getByTestId('quote-menu')).toBeVisible();

  // Щелчок мимо снимает выделение — меню закрывается.
  await paragraph.evaluate((element) => {
    element.ownerDocument.getSelection()?.removeAllRanges();
  });

  await expect(page.getByTestId('quote-menu')).toHaveCount(0);
});

test('клик по подсветке открывает панель заметок и выбирает заметку', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Панель закрыта, книга видна.
  await page.getByTestId('project-notes-toggle').click();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);

  await bookDocument(page).locator('mark').first().click();

  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-selected', 'true');
});

test('клик по подсветке закрывает открытую чужую панель', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Открываем книгу справа: заметки уступают ей правое место.
  await page.getByTestId('project-properties-toggle').click();
  await expect(page.getByTestId('properties-panel')).toBeVisible();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);

  await bookDocument(page).locator('mark').first().click();

  // Клик по подсветке возвращает заметки справа, книга уходит; вкладки слева
  // остаются, потому что это другая сторона.
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(page.getByTestId('properties-panel')).toHaveCount(0);
  await expect(page.getByTestId('project-notes-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('project-properties-toggle')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.getByTestId('notes-item')).toHaveAttribute('data-selected', 'true');
});

test('меню заметки закрывается кликом мимо него', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  const mark = bookDocument(page).locator('mark').first();

  // Клик по подсветке открывает меню заметки.
  await mark.click();
  await expect(page.getByTestId('note-menu')).toBeVisible();

  // Клик мимо — по пустому месту в книге: меню закрывается.
  const box = await page.locator('iframe[title="Содержимое книги"]').boundingBox();
  if (!box) {
    throw new Error('область книги не найдена');
  }
  await page.mouse.click(box.x + box.width - 40, box.y + box.height - 40);
  await expect(page.getByTestId('note-menu')).toHaveCount(0);

  // И клик по панели заметок тоже закрывает его.
  await mark.click();
  await expect(page.getByTestId('note-menu')).toBeVisible();
  await page.getByTestId('notes-panel').click({ position: { x: 100, y: 600 } });
  await expect(page.getByTestId('note-menu')).toHaveCount(0);
});

test('клик по заметке ведёт к выделению в книге', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Второй абзац книги.');

  await page.getByTestId('notes-item-link').click();

  await expect(bookDocument(page).locator('mark').first()).toHaveText('Второй абзац книги.');
});

test('строка книги — под панелями во всю ширину, заметки открываются справа', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Открытая панель проектов стоит слева колонкой, а чтение занимает
  // оставшееся место: полоса книги идёт во всю ширину именно этой колонки.
  const area = await page.getByTestId('project-tabs-layer').boundingBox();
  const reading = await page.getByTestId('project-reading').boundingBox();
  const bar = await page.getByTestId('book-bar').boundingBox();
  const notes = await page.getByTestId('notes-panel').boundingBox();
  const tabs = await page.getByTestId('project-tabs').boundingBox();
  expect(area).not.toBeNull();
  expect(reading).not.toBeNull();
  expect(bar).not.toBeNull();
  expect(notes).not.toBeNull();
  expect(tabs).not.toBeNull();

  // Строка книги идёт во всю ширину проекта под панелью и книгой,
  // поэтому открытие панели не сдвигает её кнопки.
  expect(Math.abs(bar!.width - area!.width)).toBeLessThanOrEqual(1);
  // Она стоит под областью чтения, а панель заметок — справа от него и во всю
  // высоту области чтения: заметки относятся к книге, а не к составу проекта.
  expect(bar!.y).toBeGreaterThanOrEqual(reading!.y + reading!.height - 1);
  expect(Math.abs(notes!.y - reading!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(notes!.height - reading!.height)).toBeLessThanOrEqual(1);
  expect(reading!.x + reading!.width).toBeLessThanOrEqual(notes!.x + 1);
  // Полоса вкладок остаётся над областью чтения во всю ширину проекта.
  expect(Math.abs(tabs!.width - area!.width)).toBeLessThanOrEqual(1);
  expect(tabs!.y + tabs!.height).toBeLessThanOrEqual(reading!.y + 1);
});

test('на узком окне строка книги остаётся одной линией', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  const area = await page.getByTestId('project-area').boundingBox();
  const bar = await page.getByTestId('book-bar').boundingBox();
  const zoom = await page.getByTestId('reader-zoom-group').boundingBox();
  const theme = await page.getByTestId('reader-theme-toggle').boundingBox();
  expect(area).not.toBeNull();
  expect(bar).not.toBeNull();
  expect(zoom).not.toBeNull();
  expect(theme).not.toBeNull();

  // Строка прижата к низу области проекта и не переносится: высота —
  // та же, что на широком окне.
  expect(Math.abs(bar!.y + bar!.height - (area!.y + area!.height))).toBeLessThanOrEqual(1);
  expect(bar!.height).toBeLessThanOrEqual(48);

  // Всё управление чтением на месте и стоит в той же строке.
  for (const name of ['Увеличить масштаб', 'Уменьшить масштаб', 'Тёмная тема области чтения']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }
  expect(zoom!.x + zoom!.width).toBeLessThanOrEqual(bar!.x + bar!.width + 1);
  expect(zoom!.y + zoom!.height).toBeLessThanOrEqual(bar!.y + bar!.height + 1);
});

test('на узком окне панель активной вкладки показывает книгу целиком', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Горизонтальной полосы нет: панель называет одну активную книгу и не
  // прокручивается, поэтому навигации по диапазону и счётчика тоже нет.
  await expect(page.getByTestId('project-tab-item')).toHaveCount(0);
  await expect(page.getByLabel('Предыдущие вкладки')).toHaveCount(0);
  await expect(page.getByLabel('Следующие вкладки')).toHaveCount(0);
  await expect(page.getByTestId('project-tabs-counter')).toHaveCount(0);

  // На панели — название книги целиком, без пути: полосы пути под книгой нет,
  // а полный адрес копируется действием в меню вкладки.
  const active = page.getByTestId('project-pane-head');
  await expect(active.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(page.getByTestId('project-pane-foot')).toHaveCount(0);

  // Весь состав места живёт в панели списка. Книгу добавляли из этой панели,
  // поэтому она открыта; на телефоне видна только активная вкладка.
  await openPanel(page, 'Вкладки');
  await expect(page.getByTestId('open-books-panel').getByTestId('open-books-item')).toHaveCount(1);
});

test('на узком окне панель заметок — на всю ширину, а выбор заметки закрывает её', async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  const area = await page.getByTestId('project-area').boundingBox();
  const notes = await page.getByTestId('notes-panel').boundingBox();
  expect(area).not.toBeNull();
  expect(notes).not.toBeNull();
  // Панель заметок занимает всю ширину области проекта.
  expect(Math.abs(notes!.width - area!.width)).toBeLessThanOrEqual(1);
  // Единая панель чтения остаётся видимой.
  await expect(page.getByTestId('book-bar')).toBeVisible();

  // Переход к заметке в этом режиме закрывает панель, и видно страницу текста.
  await page.getByTestId('notes-item-link').click();
  await expect(page.getByTestId('notes-panel')).toHaveCount(0);
  await expect(page.getByTestId('book-bar')).toBeVisible();
});

test('удаление заметки убирает подсветку из книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();

  await expect(page.getByTestId('notes-item')).toHaveCount(0);
  await expect(bookDocument(page).locator('mark')).toHaveCount(0);
});

test('заметки книги общие для двух вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  // Дублирование — пункт контекстного меню вкладки в панели списка.
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Список вкладок и панель заметок занимают одно место: чтобы переключить
  // вкладку, список открывают снова, а затем возвращаются к заметкам.
  await openPanel(page, 'Вкладки');
  await page.getByTestId('open-books-item').first().getByRole('button').first().click();
  await expect(bookDocument(page).locator('mark').first()).toHaveText('Первый абзац книги.');
});

test('подсветка заметки видна в обеих областях одной книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Обе вкладки одной книги ставятся областями рядом: заметки принадлежат
  // книге, и подсветка нужна у каждой области, а не только у активной.
  await openPanel(page, 'Вкладки');
  await page.getByTestId('project-layout-columns').click();
  await page.getByTestId('open-books-item').first().getByTestId('open-books-pane-after').click();

  const marks = page.locator('[data-testid="project-pane"] iframe');
  await expect(marks).toHaveCount(2);
  for (const frame of await marks.all()) {
    await expect(
      frame.contentFrame().locator('mark').filter({ hasText: 'Первый абзац книги.' }).first(),
    ).toBeVisible();
  }
});

/** Создание набора заметок с указанным именем; он становится активным. */
async function createNoteSet(page: import('@playwright/test').Page, name: string) {
  await page.getByLabel('Действия с набором заметок').click();
  await page.getByRole('menuitem', { name: 'Новый набор' }).click();
  await page.getByPlaceholder('Новый набор').fill(name);
  await page
    .getByTestId('notes-sets')
    .getByRole('button', { name: 'Создать', exact: true })
    .click();
  await expect(noteSetSelect(page)).toContainText(name);
}

test('переключение набора меняет список и изолирует заметки', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await createNoteSet(page, 'Конспект');
  await highlightParagraph(page, 'Первый абзац книги.');
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');
  await expect(bookDocument(page).locator('mark')).toHaveCount(1);

  // Новый набор пуст: ни заметок в списке, ни подсветок в книге.
  await createNoteSet(page, 'Черновик');
  await expect(page.getByTestId('notes-item')).toHaveCount(0);
  await expect(bookDocument(page).locator('mark')).toHaveCount(0);

  await highlightParagraph(page, 'Второй абзац книги.');
  await expect(page.getByTestId('notes-item-link')).toContainText('Второй абзац книги.');

  // Возврат к первому набору показывает только его заметку и подсветку.
  await selectNoteSet(page, 'Конспект');
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');
  await expect(bookDocument(page).locator('mark').first()).toHaveText('Первый абзац книги.');
});

test('активный набор книги сохраняется при переключении вкладок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await createNoteSet(page, 'Конспект');
  await highlightParagraph(page, 'Первый абзац книги.');
  await expect(page.getByTestId('notes-item')).toHaveCount(1);

  // Созданный позже пустой набор становится активным.
  await createNoteSet(page, 'Черновик');
  await expect(page.getByTestId('notes-item')).toHaveCount(0);

  // Переключение на другую книгу и обратно не сбрасывает выбор набора.
  await addBook(page, 'Третья книга');
  await openPanel(page, 'Вкладки');
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  await page.getByTestId('open-books-item').first().getByRole('button').first().click();
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }

  await expect(noteSetSelect(page)).toContainText('Черновик');
  await expect(page.getByTestId('notes-item')).toHaveCount(0);
  await expect(bookDocument(page).locator('mark')).toHaveCount(0);
});

test('наборы одной книги не появляются у другой книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await createNoteSet(page, 'Конспект');

  // Вторая книга: наборов у неё ещё нет, чужие наборы показываться не должны.
  await addBook(page, 'Третья книга');
  await openPanel(page, 'Вкладки');
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(noteSetSelect(page)).toContainText('Наборов нет');

  // Свой набор второй книги не показывается у первой.
  await createNoteSet(page, 'Вторая книга');
  await expect(noteSetSelect(page)).toContainText('Вторая книга');

  await openPanel(page, 'Вкладки');
  await page.getByTestId('open-books-item').first().getByRole('button').first().click();
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }
  await expectNoteSetOptions(page, ['Конспект'], ['Вторая книга']);
});

test('у двух вкладок одной книги свои наборы заметок', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');

  // Дублирование — та же книга во второй вкладке: своё рабочее место.
  if (
    !(await page
      .getByTestId('open-books-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-books-toggle').click();
  }
  await page.getByTestId('open-books-panel').getByLabel('Оформление вкладки').click();
  await page.getByRole('menuitem', { name: 'Дублировать вкладку' }).click();
  await expect(page.getByTestId('open-books-item')).toHaveCount(2);

  // В первой вкладке — свой набор и заметка. Дубликат становится активным,
  // поэтому сначала возвращаемся на первую вкладку.
  await openPanel(page, 'Вкладки');
  await page.getByTestId('open-books-item').nth(0).getByRole('button').first().click();
  await openNotes(page);
  await createNoteSet(page, 'Конспект');
  await highlightParagraph(page, 'Первый абзац книги.');
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');

  // Во второй вкладке пока набор книги (та же книга — тот же последний набор),
  // но свой выбор изолирует её: новый набор пуст, заметок первой вкладки нет.
  await openPanel(page, 'Вкладки');
  await page.getByTestId('open-books-item').nth(1).getByRole('button').first().click();
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }
  await createNoteSet(page, 'Второй');
  await expect(page.getByTestId('notes-item')).toHaveCount(0);

  // Возврат к первой вкладке показывает её набор и её заметку: выбор живёт во
  // вкладке, а не в книге.
  await openPanel(page, 'Вкладки');
  await page.getByTestId('open-books-item').first().getByRole('button').first().click();
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }
  await expect(noteSetSelect(page)).toContainText('Конспект');
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');
});

test('активный набор книги сохраняется после перезапуска', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await createNoteSet(page, 'Конспект');
  await createNoteSet(page, 'Черновик');
  await highlightParagraph(page, 'Второй абзац книги.');
  await expect(noteSetSelect(page)).toContainText('Черновик');
  // Реестр сохраняется с задержкой: перезапуск ждёт записи.
  await page.waitForFunction(() => window.localStorage.getItem('projects') !== null);

  // Перезапуск приложения: активным должен остаться выбранный набор книги.
  await page.reload();
  await openProject(page);

  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }

  await expect(noteSetSelect(page)).toContainText('Черновик');
  await expect(page.getByTestId('notes-item-link')).toContainText('Второй абзац книги.');
});

test('создание, переименование и удаление набора', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  await createNoteSet(page, 'Конспект');
  await createNoteSet(page, 'Черновик');

  // Переименование активного набора.
  await page.getByLabel('Действия с набором заметок').click();
  await page.getByRole('menuitem', { name: 'Переименовать' }).click();
  await page.getByPlaceholder('Новое имя').fill('Наброски');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(noteSetSelect(page)).toContainText('Наброски');

  // Удаление активного набора переводит на оставшийся.
  await page.getByLabel('Действия с набором заметок').click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();
  await expect(noteSetSelect(page)).toContainText('Конспект');
  await expectNoteSetOptions(page, ['Конспект'], ['Наброски']);
});

test('в EPUB доступен только инструмент «цитата»', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  const toolbar = page.getByTestId('book-bar');
  // Текучее чтение не предлагает текст и фигуру: их точки неустойчивы к потоку.
  await expect(toolbar.getByRole('button', { name: 'Цитата' })).toHaveCount(0);
  await expect(toolbar.getByRole('button', { name: 'Текст' })).toHaveCount(0);
  await expect(toolbar.getByRole('button', { name: 'Фигура' })).toHaveCount(0);
  // Единственному типу не нужны ни кнопка выбора, ни палитра цветов: цвет
  // цитаты выбирается в меню создания при выделении. Панель остаётся ради
  // масштаба и переключателя темы области чтения.
  await expect(toolbar.getByTestId('note-tool-color-picker')).toHaveCount(0);
  await expect(page.getByTestId('note-tool-shape')).toHaveCount(0);
  await expect(page.getByTestId('reader-zoom')).toBeVisible();
  await expect(page.getByTestId('reader-theme-toggle')).toBeVisible();
});

test('название и комментарий заметки правятся в панели и переживают перезагрузку', async ({
  page,
}) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Пункт «Изменить» разворачивает форму названия и комментария.
  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await page.getByLabel('Название заметки').fill('Тезис о тексте');
  await page.getByLabel('Комментарий заметки').fill('Разобрать позже');
  await page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' }).click();

  // Название вытесняет цитату в имени записи, комментарий виден отдельной строкой.
  await expect(page.getByTestId('notes-item-link')).toContainText('Тезис о тексте');
  await expect(page.getByTestId('notes-item-comment')).toHaveText('Разобрать позже');

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.[0]?.tabs?.length ?? 0;
    })
    .toBe(1);

  await page.reload();
  await openProject(page);
  await openNotes(page);

  await expect(page.getByTestId('notes-item-link')).toContainText('Тезис о тексте');
  await expect(page.getByTestId('notes-item-comment')).toHaveText('Разобрать позже');
});

test('в списке виден тип заметки и начало цитаты', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Название не задано: имя — это цитата, отдельного повтора нет.
  await expect(page.getByTestId('notes-item-type')).toHaveText('Цитата');
  await expect(page.getByTestId('notes-item-preview')).toHaveCount(0);

  // После задания названия цитата остаётся видна отдельной строкой.
  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await page.getByLabel('Название заметки').fill('Тезис');
  await page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByTestId('notes-item-link')).toContainText('Тезис');
  await expect(page.getByTestId('notes-item-preview')).toContainText('Первый абзац книги.');
});

test('комментарий заметки можно удалить из формы правки', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await page.getByLabel('Комментарий заметки').fill('Временный');
  await page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('notes-item-comment')).toHaveText('Временный');

  // Кнопка «Удалить комментарий» очищает поле, заметка остаётся.
  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await page
    .getByTestId('notes-item-editor')
    .getByRole('button', { name: 'Удалить комментарий' })
    .click();
  await page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-comment')).toHaveCount(0);
});

test('при малой высоте окна форма правки остаётся доступной', async ({ page }) => {
  // Ширина достаточная, чтобы панель проектов осталась колонкой, а не накладной.
  await page.setViewportSize({ width: 1440, height: 420 });
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  await page.getByLabel('Действия с заметкой').first().click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();

  // Форма не сжата и не обрезана: её кнопки видны и попадают в область панели.
  const save = page.getByTestId('notes-item-editor').getByRole('button', { name: 'Сохранить' });
  await expect(save).toBeVisible();
  const box = await save.boundingBox();
  const panel = await page.getByTestId('notes-panel').boundingBox();
  expect(box).not.toBeNull();
  expect(panel).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(panel!.y + panel!.height + 1);
});

test('границы цитаты в EPUB применяются по отпусканию маркера', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  // Меню заметки (общий компонент) открывает правку границ.
  const frame = page.frameLocator('iframe[title="Содержимое книги"]');
  await frame.locator('mark.context-note').first().click();
  await expect(page.getByTestId('note-menu')).toBeVisible();
  await page.getByTestId('note-menu').getByRole('button', { name: 'Изменить выделение' }).click();

  // Плашки с подтверждением нет: правка завершается по отпусканию кнопки.
  await expect(page.getByTestId('note-editing-hint')).toHaveCount(0);
  await expect(frame.locator('.context-note-handle')).toHaveCount(2);

  const handle = frame.locator('.context-note-handle[data-note-handle="end"]').first();
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2, { steps: 6 });
  await page.mouse.up();

  // После отпускания маркеры и правка снимаются, цитата остаётся подсвеченной.
  await expect(frame.locator('.context-note-handle')).toHaveCount(0);
  await expect(frame.locator('mark.context-note').first()).toBeVisible();
});

/** Создание заметки в наборе книги и возврат к реестру. */
async function noteInBook(page: import('@playwright/test').Page, book: string, text: string) {
  await addBook(page, book);
  if (
    !(await page
      .getByTestId('notes-panel')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('project-notes-toggle').click();
  }
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await highlightParagraph(page, text);
  await expect(page.getByTestId('notes-item-link')).toContainText(text);
}

test('заметки разных книг остаются в своих областях при смене активной', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await addBook(page, 'Третья книга');

  // Две книги областями рядом: у каждой свой набор заметок и своя подсветка.
  await page.getByTestId('project-layout-columns').click();
  await page
    .getByTestId('open-books-item')
    .filter({ hasText: 'Демо-книга' })
    .getByTestId('open-books-pane-after')
    .click();
  await expect(page.getByTestId('project-pane')).toHaveCount(2);

  // Заметка в первой области.
  await page.getByTestId('project-pane-head').filter({ hasText: 'Демо-книга' }).click();
  await openNotes(page);
  await highlightParagraph(page, 'Первый абзац книги.');

  const paneFrames = page.locator('[data-testid="project-pane"] iframe');
  const firstPaneMarks = paneFrames.nth(0).contentFrame().locator('mark.context-note');
  await expect(firstPaneMarks.first()).toBeVisible();

  // Переход на вторую книгу не должен снимать подсветку первой: заметка
  // поставлена в книге первой области и исчезала вместе с активностью, потому
  // что соседней книге отдавался пустой список.
  await page.getByTestId('project-pane-head').filter({ hasText: 'Третья книга' }).click();
  await expect(
    page
      .getByTestId('project-pane')
      .filter({ has: page.getByTestId('project-pane-head').filter({ hasText: 'Третья книга' }) }),
  ).toHaveAttribute('data-active', 'true');
  await expect(firstPaneMarks.first()).toBeVisible();

  // Обратный переход оставляет заметку на месте.
  await page.getByTestId('project-pane-head').filter({ hasText: 'Демо-книга' }).click();
  await expect(firstPaneMarks.first()).toBeVisible();
});

test('реестр заметок раскрывает заметки набора нажатием по строке', async ({ page }) => {
  await page.goto('/');
  // Заметка в первой книге создаёт набор с именем книги.
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');
  // Вторая книга со своим набором.
  await noteInBook(page, 'Третья книга', 'Первый абзац книги.');

  await openNotesRegistry(page);

  // В списке видны наборы с файлом книги, а не заметки.
  const sets = page.getByTestId('notes-library-set');
  await expect(sets).toHaveCount(2);
  await expect(sets.filter({ hasText: 'demo-1.epub' })).toHaveCount(1);
  await expect(sets.filter({ hasText: 'demo-3.epub' })).toHaveCount(1);
  await expect(page.getByTestId('notes-library-notes')).toHaveCount(0);

  // Выбор строки сам раскрывает заметки и открывает панель проекта: отдельного
  // пункта меню «Показать заметки» больше нет.
  const first = sets.filter({ hasText: 'demo-1.epub' });
  await first.getByTestId('notes-library-set-toggle').click();
  const notes = first.getByTestId('notes-library-notes');
  await expect(notes.getByTestId('notes-item')).toContainText('Первый абзац книги.');
  await expect(notes.getByTestId('notes-item-type')).toHaveText('Цитата');
  // Заметка в раскрытом наборе не кликабельна: это чтение, а не переход.
  await expect(notes.getByTestId('notes-item-link')).toHaveCount(0);
  await expect(page.getByTestId('notes-set-panel')).toBeVisible();

  // Повторное нажатие по выбранной строке сворачивает заметки.
  await first.getByTestId('notes-library-set-toggle').click();
  await expect(page.getByTestId('notes-library-notes')).toHaveCount(0);
});

test('реестр заметок находит записи глобальным поиском', async ({ page }) => {
  await page.goto('/');
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');
  await noteInBook(page, 'Третья книга', 'Первый абзац книги.');

  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-set')).toHaveCount(2);

  const registry = page.getByTestId('notes-library');
  const search = registry.getByPlaceholder('Поиск по заметкам');

  // Поиск по имени книги оставляет только её.
  await search.fill('Третья книга');
  await expect(page.getByTestId('notes-library-set')).toHaveCount(1);
  await expect(page.getByTestId('notes-library-book')).toContainText('demo-3.epub');

  // Поиск без совпадений сообщает об этом.
  await search.fill('нет такого');
  await expect(page.getByTestId('notes-library-empty')).toContainText('ничего не найдено');
});

test('реестр заметок ведёт к книге и заметке', async ({ page }) => {
  await page.goto('/');
  await noteInBook(page, 'Демо-книга', 'Второй абзац книги.');

  await openNotesRegistry(page);
  const registry = page.getByTestId('notes-library');
  // Клик по набору открывает панель выбора проекта поверх реестра.
  await registry.getByTestId('notes-library-set-toggle').click();
  const panel = page.getByTestId('notes-set-panel');
  await expect(panel).toBeVisible();
  await expect(registry).toBeVisible();

  // Выбор строки раскрыл заметки; переход открывает набор целиком.
  await expect(registry.getByTestId('notes-library-notes')).toBeVisible();
  // Единственное место уже в истории — выбираем его оттуда.
  await panel.getByTestId('notes-set-history-item').first().click();

  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  // Открывается набор целиком: заметку в реестре не выбирают, её находят в книге.
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-link')).toContainText('Второй абзац книги.');
});

test('место открытия набора хранится в реестре приложения', async ({ page }) => {
  // Набор существовал до учёта мест: истории у него нет.
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'context-notes',
      JSON.stringify([
        {
          id: 'ns-old',
          bookKey: '/demo-library/demo-1.epub',
          bookTitle: 'Демо-книга',
          name: 'Старый набор',
          notes: [{ id: 'n1', type: 'quote', quote: 'Первый абзац книги.' }],
        },
      ]),
    );
  });
  await page.goto('/');

  // Открытие книги в проекте показывает её набор — проект запоминается.
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');

  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-project')).toContainText('Проект');

  // История мест лежит в реестре приложения, а не в наборе заметок.
  await page.waitForFunction(() => {
    const registry = JSON.parse(window.localStorage.getItem('projects') ?? '{}') as {
      note_set_projects?: Record<string, string[]>;
    };
    return (registry.note_set_projects?.['ns-old'] ?? []).includes('ws-1');
  });
  const stored = await page.evaluate(
    () => JSON.parse(window.localStorage.getItem('context-notes') ?? '[]') as unknown[],
  );
  expect(JSON.stringify(stored)).not.toContain('project');
});

test('реестр заметок предлагает места из истории и открывает по выбору', async ({ page }) => {
  await page.goto('/');
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');

  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-project')).toContainText('Проект');

  await page.getByTestId('notes-library-set-toggle').click();
  const panel = page.getByTestId('notes-set-panel');
  await expect(panel).toBeVisible();
  // Где открывалось — отдельным списком, свежее место первым.
  await expect(panel.getByTestId('notes-set-history-item').first()).toContainText('Проект');
  // Реестр не закрывается: выбор проекта — панель поверх него.
  await expect(page.getByTestId('notes-library')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await panel.getByTestId('notes-set-history-item').first().click();
  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');
});

test('реестр заметок переключает набор уже открытой книги', async ({ page }) => {
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);
  await createNoteSet(page, 'Первый');
  await highlightParagraph(page, 'Первый абзац книги.');
  await createNoteSet(page, 'Второй');
  await highlightParagraph(page, 'Второй абзац книги.');

  // Перед переходом из реестра активен другой набор той же книги.
  await selectNoteSet(page, 'Первый');
  await expect(page.getByTestId('notes-item-link')).toContainText('Первый абзац книги.');

  await openNotesRegistry(page);
  const second = page.getByTestId('notes-library-set').filter({ hasText: 'Второй' });
  await second.getByTestId('notes-library-set-toggle').click();
  await expect(second.getByTestId('notes-item')).toContainText('Второй абзац книги.');
  await page.getByTestId('notes-set-panel').getByTestId('notes-set-history-item').first().click();

  // Книга и вкладка те же, но показан набор из реестра.
  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(page.getByTestId('notes-item')).toHaveCount(1);
  await expect(page.getByTestId('notes-item-link')).toContainText('Второй абзац книги.');
});

test('реестр заметок создаёт проект из панели', async ({ page }) => {
  await page.goto('/');
  await openNotesRegistry(page);
  // Пустой реестр: набор добавим, чтобы открыть панель.
  await page.evaluate(() => {
    window.localStorage.setItem(
      'context-notes',
      JSON.stringify([
        {
          id: 'ns-1',
          bookKey: '/demo-library/demo-1.epub',
          bookTitle: 'Демо-книга',
          name: 'Основные',
          notes: [],
        },
      ]),
    );
  });
  await page.reload();
  await openNotesRegistry(page);

  await page.getByTestId('notes-library-set-toggle').click();
  const panel = page.getByTestId('notes-set-panel');
  // Формы создания по умолчанию нет — только кнопка.
  await expect(panel.getByPlaceholder('Новый проект')).toHaveCount(0);
  await panel.getByTestId('notes-set-create-project').click();
  await panel.getByPlaceholder('Новый проект').fill('Новый проект');
  await panel.getByLabel('Создать', { exact: true }).click();

  await expect(page.getByTestId('project-area')).toBeVisible();
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  // Набор открывается вместе со своей панелью, а не с панелью вкладок.
  await expect(page.getByTestId('notes-panel')).toBeVisible();
  await expect(page.getByTestId('open-books-panel')).toHaveCount(0);
  await page.waitForFunction(() => {
    const registry = JSON.parse(window.localStorage.getItem('projects') ?? '{}') as {
      projects?: Array<{ name: string }>;
    };
    return (registry.projects ?? []).some((item) => item.name === 'Новый проект');
  });
});

test('реестр заметок перечитывается при изменении хранилища', async ({ page }) => {
  await page.goto('/');
  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-empty')).toBeVisible();

  // Заметка в книге меняет хранилище: реестр обновляется по событию.
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');
  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-book')).toContainText('demo-1.epub');
});

test('реестр заметок сообщает о книге набора без файла', async ({ page }) => {
  // Набор без файла-книги: переход из реестра должен сообщить о недоступности.
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'context-notes',
      JSON.stringify([
        {
          id: 'ns-missing',
          bookKey: 'no-library',
          bookTitle: 'Без файла',
          name: 'Основные',
          notes: [],
        },
      ]),
    );
  });
  await page.goto('/');

  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-book')).toContainText('no-library');

  await page.getByTestId('notes-library-set-toggle').click();
  const panel = page.getByTestId('notes-set-panel');
  // Остальные проекты — за дополнительным шагом раскрытия списка.
  await panel.getByTestId('notes-set-others-toggle').click();
  await panel.getByTestId('notes-set-project-item').first().click();

  // Раздел остаётся открытым и показывает диагностику недоступности.
  await expect(page.getByTestId('notes-library-error')).toContainText('недоступна');
});

test('реестр заметок адаптивен к ширине окна', async ({ page }) => {
  await page.goto('/');
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');

  // Узкое окно: реестр не даёт горизонтальной прокрутки и сохраняет поиск.
  await page.setViewportSize({ width: 600, height: 700 });
  await openNotesRegistry(page);
  await expect(
    page.getByTestId('notes-library').getByPlaceholder('Поиск по заметкам'),
  ).toBeVisible();
  const narrow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(narrow).toBe(true);
});

test('заметки находят место по тексту цитаты, когда якорь устарел', async ({ page }) => {
  // Заметки сохранены от прежней разборки книги: номер главы и смещения
  // чужие, а текст цитаты совпадает. Подсветка должна стоять на цитате,
  // переход — вести к ней, а повторный клик — не сдвигать текст.
  const quotes = [
    'Абзац 5. Текст для проверки прокрутки книги.',
    'Абзац 40. Текст для проверки прокрутки книги.',
    'Абзац 55. Текст для проверки прокрутки книги.',
  ];
  await page.addInitScript(
    ({ text, bookKey }) => {
      window.localStorage.setItem(
        'context-notes',
        JSON.stringify([
          {
            id: 'ns-1',
            bookKey,
            bookTitle: 'Демо-книга',
            name: 'Основные',
            notes: text.map((quote, index) => ({
              id: `note-${index}`,
              type: 'quote',
              anchor: JSON.stringify({
                v: 1,
                chapter: 9,
                start: 900_000 + index,
                end: 900_400 + index,
                quote,
                percent: 10 + index * 20,
                page: null,
              }),
              quote,
              chapter: '9',
              title: '',
              comment: '',
              color: 'yellow',
              percent: 10 + index * 20,
              page: null,
              text: '',
              shape: 'line',
              geometry: '',
              created_at_millis: 1_700_000_000_000 + index,
              updated_at_millis: 1_700_000_000_000 + index,
            })),
          },
        ]),
      );
      window.localStorage.setItem('context-notes-active', JSON.stringify({ [bookKey]: 'ns-1' }));
    },
    { text: quotes, bookKey: '/demo-library/demo-1.epub' },
  );

  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Все три заметки подсвечены на своих цитатах, хотя смещения якоря в них
  // не попадают.
  const marks = bookDocument(page).locator('mark.context-note');
  await expect(marks).toHaveCount(quotes.length);
  expect(await marks.evaluateAll((items) => items.map((item) => item.textContent))).toEqual(quotes);

  const scrollTop = () =>
    bookDocument(page)
      .locator('html')
      .evaluate((element) => {
        const doc = element.ownerDocument;
        const root = doc.scrollingElement ?? doc.documentElement;
        return Math.round(root.scrollTop);
      });
  const scrollToTop = () =>
    bookDocument(page)
      .locator('html')
      .evaluate((element) => {
        const doc = element.ownerDocument;
        const root = doc.scrollingElement ?? doc.documentElement;
        root.scrollTop = 0;
      });

  // Переход к нижней заметке из начала книги.
  await scrollToTop();
  await page.getByTestId('notes-item-link').last().click();
  await expect(marks.last()).toBeInViewport();
  const reached = await scrollTop();
  expect(reached).toBeGreaterThan(0);

  // Повторный клик не сдвигает текст: место уже видно.
  await page.getByTestId('notes-item-link').last().click();
  expect(await scrollTop()).toBe(reached);
});

test('большая книга с устаревшими якорями открывается без зависания', async ({ page }) => {
  // Объём, близкий к реальным книгам: сотни тысяч символов в одной главе и
  // десятки заметок. Поиск места по тексту не должен выполняться на каждую
  // заметку заново — иначе открытие проекта зависает.
  await page.addInitScript((active) => {
    const paragraphs = Array.from(
      { length: 8000 },
      (_, index) =>
        `<p>Абзац ${index + 1}. Текст для проверки прокрутки книги, длинная строка набора.</p>`,
    ).join('');
    const quotes = Array.from(
      { length: 10 },
      (_, index) =>
        `Абзац ${400 + index * 700}. Текст для проверки прокрутки книги, длинная строка набора.`,
    );
    window.localStorage.setItem(
      'context-notes',
      JSON.stringify([
        {
          id: 'ns-big',
          bookKey: '/demo-library/demo-1.epub',
          bookTitle: 'Демо-книга',
          name: 'Основные',
          notes: quotes.map((quote, index) => ({
            id: `note-big-${index}`,
            type: 'quote',
            anchor: JSON.stringify({
              v: 1,
              chapter: 9,
              start: 900_000 + index,
              end: 900_400 + index,
              quote,
              percent: 5 + index * 9,
              page: null,
            }),
            quote,
            chapter: '9',
            title: '',
            comment: '',
            color: 'yellow',
            percent: 5 + index * 9,
            page: null,
            text: '',
            shape: 'line',
            geometry: '',
            created_at_millis: 1_700_000_000_000 + index,
            updated_at_millis: 1_700_000_000_000 + index,
          })),
        },
      ]),
    );
    window.localStorage.setItem(
      'context-notes-active',
      JSON.stringify({ '/demo-library/demo-1.epub': 'ns-big' }),
    );
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => {
          const raw = window.localStorage.getItem('projects');
          return raw
            ? JSON.parse(raw)
            : {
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
              };
        },
        save_projects: (payload: unknown) => {
          const registry = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(registry));
          return { ok: true };
        },
        reader_content: () => ({
          title: 'Демо-книга',
          authors: ['Тестовый автор'],
          chapters: [
            { title: 'Глава 1', html: '<h1>Глава 1</h1><p>Первый абзац книги.</p>' },
            { title: 'Глава 2', html: `<h2>Глава 2</h2>${paragraphs}` },
          ],
        }),
      },
    };
  }, ACTIVE_LIBRARY);

  const started = Date.now();
  await page.goto('/');
  await addBook(page, 'Демо-книга');
  await openNotes(page);

  // Все заметки найдены по тексту и подсвечены.
  const marks = bookDocument(page).locator('mark.context-note');
  await expect(marks).toHaveCount(10, { timeout: 15000 });

  // Открытие укладывается в разумное время, а не зависает.
  expect(Date.now() - started).toBeLessThan(30000);
});

test('набор заметок выгружается в переносимый файл без пути книги', async ({ page }) => {
  await page.goto('/');
  await noteInBook(page, 'Демо-книга', 'Первый абзац книги.');
  await openNotesRegistry(page);

  // Экспорт — кнопка панели набора: файл пишет ядро по выбору пользователя.
  const set = page.getByTestId('notes-library-set').filter({ hasText: 'demo-1.epub' });
  await set.getByTestId('notes-library-set-toggle').click();
  await page.getByTestId('notes-set-export').click();

  await page.waitForFunction(() => {
    const raw = window.localStorage.getItem('context-notes-files') ?? '{}';
    return Object.keys(JSON.parse(raw) as Record<string, string>).length > 0;
  });
  const files = await page.evaluate(() => {
    const raw = window.localStorage.getItem('context-notes-files') ?? '{}';
    return Object.entries(JSON.parse(raw) as Record<string, string>);
  });
  expect(files).toHaveLength(1);
  const [path, content] = files[0];
  expect(path).toContain('Основные');
  const document = JSON.parse(content) as {
    format?: string;
    book?: { name?: string; title?: string };
    set?: { name?: string; notes?: Array<{ quote?: string }> };
  };
  expect(document.format).toBe('context.notes-set');
  // Книга описана, а не адресована: путь к файлу в документ не попадает.
  expect(document.book?.name).toBe('demo-1.epub');
  expect(document.set?.notes?.[0]?.quote).toContain('Первый абзац книги.');
  expect(content).not.toContain('/demo-library');
  expect(content).not.toContain('book_key');
});

test('импорт принимает набор без книги и позволяет привязать её потом', async ({ page }) => {
  const path = '/tmp/Чужая-книга.notes.json';
  await page.addInitScript((filePath) => {
    const globals = window as unknown as {
      __TEXTURE_MOCK_OVERRIDES__: { dialogResult?: unknown };
    };
    // Диалог выбора файла отвечает путём подготовленного файла: настоящего
    // файла в моке нет, его место занимает виртуальное хранилище.
    globals.__TEXTURE_MOCK_OVERRIDES__ = {
      ...globals.__TEXTURE_MOCK_OVERRIDES__,
      dialogResult: filePath,
    };
    window.localStorage.setItem(
      'context-notes-files',
      JSON.stringify({
        [filePath]: JSON.stringify({
          format: 'context.notes-set',
          version: 1,
          // Книга описана именем файла: у получателя свой путь к ней.
          book: { name: 'demo-1.epub', title: 'Демо-книга' },
          set: {
            name: 'Поделились',
            created_at_millis: 1_700_000_000_000,
            notes: [
              {
                id: 'note-source',
                type: 'quote',
                quote: 'Цитата из чужого набора.',
                chapter: 'Глава 1',
                color: 'yellow',
              },
            ],
          },
        }),
      }),
    );
  }, path);

  await page.goto('/');
  await openNotesRegistry(page);
  await expect(page.getByTestId('notes-library-empty')).toBeVisible();

  await page.getByRole('button', { name: 'Импорт' }).click();

  // Набор принят сразу: он виден, помечен «без книги» и не открывается.
  const sets = page.getByTestId('notes-library-set');
  await expect(sets).toHaveCount(1);
  await expect(sets).toContainText('Поделились');
  // Надпись о книге выделена: без неё набор не открыть.
  await expect(page.getByTestId('notes-library-no-book')).toHaveText('Книга не указана');
  await expect(page.getByTestId('notes-library-no-book')).toHaveClass(/font-medium/);
  // Строка раскрывает заметки и панель: в панели — что сделать с книгой.
  await expect(page.getByTestId('notes-library-set-toggle')).toBeEnabled();

  // Заметки набора видны и находятся поиском, как у любого набора.
  const imported = sets.filter({ hasText: 'Поделились' });
  await imported.getByTestId('notes-library-set-toggle').click();
  await expect(imported.getByTestId('notes-item')).toContainText('Цитата из чужого набора.');
  await expect(page.getByTestId('notes-set-no-book')).toContainText('укажите книгу');
  const search = page.getByTestId('notes-library').getByPlaceholder('Поиск по заметкам');
  await search.fill('чужого набора');
  await expect(page.getByTestId('notes-library-set')).toHaveCount(1);
  await search.fill('');

  // Привязка книги — кнопкой панели: набор связывается с книгой этого хранилища.
  await page.getByTestId('notes-set-bind').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('bind-set-name')).toContainText('Поделились');
  await expect(dialog.getByTestId('bind-set-hint')).toContainText('Демо-книга');
  await dialog.getByTestId('bind-book-item').first().click();

  // После привязки набор открывается как обычный и показывает книгу.
  await expect(page.getByTestId('notes-library-no-book')).toHaveCount(0);
  await expect(page.getByTestId('notes-library-book')).toContainText('demo-1.epub');
  const bound = page.getByTestId('notes-library-set').filter({ hasText: 'demo-1.epub' });
  await bound.getByTestId('notes-library-set-toggle').click();
  await expect(page.getByTestId('notes-set-panel')).toBeVisible();
});
