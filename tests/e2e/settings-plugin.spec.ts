import { expect, test } from '@playwright/test';

import { bottomReachable } from './scroll';
import { openCurrentProject } from './project-area';

test('в узком окне раздел настроек прокручивается до нижнего края', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 260 });
  await page.goto('/');
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-section').first().waitFor();

  const result = await bottomReachable(page, '[data-testid="settings-section"]');
  expect(result.reason ?? '').toBe('');
  expect(result.ok).toBe(true);
  expect(result.scrollTop!).toBeGreaterThan(0);
  expect(result.lastBottom!).toBeLessThanOrEqual(result.scrollerBottom! + 1);
});

test('прокрутка настроек не даёт горизонтальной прокрутки документа', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 260 });
  await page.goto('/');
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-section').first().waitFor();

  await bottomReachable(page, '[data-testid="settings-section"]');

  const noHorizontalScroll = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(noHorizontalScroll).toBe(true);
});

test('страница настроек рендерит секции и поля', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const settings = page.locator('main');
  await expect(settings.getByTestId('settings-group-heading').first()).toBeVisible();
  await expect(settings.getByText('Язык интерфейса')).toBeVisible();
  await expect(settings.getByText('Тема оформления')).toBeVisible();
  await expect(settings.getByText('Подробность журнала для разбора проблем')).toHaveCount(0);
});

test('порядок полей: сперва язык, затем тема, затем остальное', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const labels = await page.locator('main label:visible').allTextContents();
  const order = labels.map((text) => text.trim());
  expect(order[0]).toBe('Язык интерфейса');
  expect(order[1]).toBe('Тема оформления');
});

test('диагностика не имеет настроек в разделе «Система»', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await menu.getByRole('button', { name: 'Система' }).click();

  await expect(page.getByText('Приложение', { exact: true })).toBeVisible();
  await expect(page.getByText('Плагины', { exact: true })).toBeVisible();
  await expect(page.getByTestId('app-info-page')).toBeVisible();
  await expect(page.getByText('Подробность журнала для разбора проблем')).toHaveCount(0);
});

test('журнал для разбора находится в сведениях о приложении', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();
  await page
    .getByRole('navigation', { name: 'Разделы настроек' })
    .getByRole('button', { name: 'Система' })
    .click();

  const log = page.getByTestId('app-path-diagnostics');
  await expect(log).toContainText('diagnostics.log');
  await expect(log.getByRole('button', { name: 'Открыть' })).toBeVisible();
});

test('секция рисуется группой: поля выровнены по заголовку', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const heading = page.getByTestId('settings-group-heading').first();
  await expect(heading).toBeVisible();
  const borders = await heading.evaluate((el) =>
    [getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderBottomWidth].map((v) =>
      Number.parseFloat(v),
    ),
  );
  expect(borders.every((width) => width === 0)).toBe(true);
  const body = page.getByTestId('settings-group-body').first();
  const padding = await body.evaluate((el) => getComputedStyle(el).paddingLeft);
  expect(Number.parseFloat(padding)).toBe(0);
});

test('оформление собрано в блоке «Интерфейс», общие параметры — отдельно', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();
  const settings = page.getByTestId('settings-page');
  await expect(settings.getByTestId('settings-section')).toHaveCount(2);

  const interfaceBlock = settings
    .getByTestId('settings-section')
    .filter({ has: page.getByRole('heading', { name: 'Интерфейс' }) });
  await expect(interfaceBlock).toHaveCount(1);
  for (const label of ['Язык интерфейса', 'Тема оформления', 'Режим интерфейса']) {
    await expect(interfaceBlock.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(interfaceBlock.getByText('Лимит открытых вкладок', { exact: true })).toHaveCount(0);

  const generalBlock = settings
    .getByTestId('settings-section')
    .filter({ has: page.getByRole('heading', { name: 'Общие' }) });
  await expect(generalBlock).toHaveCount(1);
  await expect(generalBlock.getByText('Лимит открытых вкладок', { exact: true })).toBeVisible();
  await expect(generalBlock.getByText('Открывать последний проект', { exact: true })).toBeVisible();
});

test('заголовки блоков «Общие» и «Система» одинаковы по кеглю и отступам', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();
  const settings = page.getByTestId('settings-page');

  const generalHeading = settings.getByRole('heading', { name: 'Интерфейс' }).first();
  const generalFont = await generalHeading.evaluate((el) => getComputedStyle(el).fontSize);
  const generalMargin = await settings
    .getByTestId('settings-group-heading')
    .first()
    .evaluate((el) => getComputedStyle(el).marginBottom);

  await settings
    .getByRole('navigation', { name: 'Разделы настроек' })
    .getByRole('button', { name: 'Система' })
    .click();

  const systemHeading = settings.getByRole('heading', { name: 'Приложение' }).first();
  const systemFont = await systemHeading.evaluate((el) => getComputedStyle(el).fontSize);
  const systemMargin = await systemHeading.evaluate(
    (el) => getComputedStyle(el.closest('[data-block-heading]')!).marginBottom,
  );

  expect(systemFont).toBe(generalFont);
  expect(systemMargin).toBe(generalMargin);
});

test('поле раскладывается двумя колонками: название слева, контрол справа', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 800 });
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const label = page.locator('main label', { hasText: 'Тема оформления' });
  const labelBox = await label.boundingBox();
  const checkbox = page
    .locator('main [data-testid="settings-group-body"]')
    .locator('button')
    .first();
  const checkboxBox = await checkbox.boundingBox();
  expect(labelBox).not.toBeNull();
  expect(checkboxBox).not.toBeNull();
  expect(checkboxBox!.x).toBeGreaterThan(labelBox!.x + labelBox!.width - 1);
});

test('кнопка сохранения стоит в шапке раздела и недоступна без правок', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const settings = page.getByTestId('settings-page');
  const save = settings.getByTestId('settings-save');
  await expect(save).toBeVisible();

  await expect(page.getByTestId('settings-footer')).toHaveCount(0);
  const headerBox = (await settings.getByTestId('page-header').boundingBox())!;
  const saveBox = (await save.boundingBox())!;
  expect(saveBox.y).toBeGreaterThanOrEqual(headerBox.y);
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(headerBox.y + headerBox.height);

  await expect(save).toBeDisabled();

  const theme = settings.locator('[data-testid="settings-group-body"] button').nth(1);
  const label = settings.locator('label[data-changed]', { hasText: 'Тема оформления' });
  const current = (await theme.textContent())?.trim() ?? '';
  expect(label).toHaveAttribute('data-changed', 'false');

  await theme.click();
  await page.getByRole('option', { name: current === 'Тёмная' ? 'Светлая' : 'Тёмная' }).click();
  await expect(save).toBeEnabled();
  await expect(label).toHaveAttribute('data-changed', 'true');

  await theme.click();
  await page.getByRole('option', { name: current }).click();
  await expect(save).toBeDisabled();
  await expect(label).toHaveAttribute('data-changed', 'false');
});

test('дискретное поле сохраняется по кнопке, а не сразу', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const settings = page.getByTestId('settings-page');
  await settings.locator('[data-testid="settings-group-body"] button').first().click();
  await page.getByRole('option', { name: 'English' }).click();

  const save = page.getByTestId('settings-page').getByTestId('settings-save');
  await expect(save).toBeEnabled();

  await save.click();
  await expect(save).toBeDisabled();
});

test('раздел «Система» показывает версию и расположение конфигов', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await menu.getByRole('button', { name: 'Система' }).click();

  await expect(page.getByText('Приложение', { exact: true })).toBeVisible();
  await expect(page.locator('main').getByText('0.1.0', { exact: true }).first()).toBeVisible();
  const info = page.getByTestId('app-info-page');
  await expect(info.getByText('Служебные данные приложения')).toBeVisible();
  await expect(info.getByText('/home/user/.context', { exact: true })).toBeVisible();
  await expect(info.getByText('Настройки, плагины, кеш и обновления')).toBeVisible();
  await expect(info.getByText(/в поставке/)).toHaveCount(0);
  await expect(info.getByText('Каркас')).toHaveCount(0);
  await expect(info.getByText('Кэш плагинов')).toHaveCount(0);
});

test('настройки открываются справа от меню, как остальные разделы', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('section-nav')).toBeVisible();

  await page.getByTestId('nav-settings').click();

  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await expect(page.getByLabel('Закрыть настройки')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Разделы настроек' })).toBeVisible();
});

test('кнопка закрытия доступна с любой страницы настроек', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await menu.getByRole('button', { name: 'Система' }).click();
  await expect(page.getByLabel('Закрыть настройки')).toBeVisible();

  await menu.getByRole('button', { name: 'Общие' }).click();
  await expect(page.getByLabel('Закрыть настройки')).toBeVisible();

  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('settings-page')).toBeHidden();
});

test('кнопка закрытия и Escape возвращают прежнюю область', async ({ page }) => {
  await page.goto('/');
  await openCurrentProject(page);
  await expect(page.getByTestId('project-tabs')).toBeVisible();

  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('section-nav')).toBeVisible();
  await expect(page.getByTestId('project-tabs')).toBeVisible();

  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-page')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-page')).toBeHidden();
  await expect(page.getByTestId('project-tabs')).toBeVisible();
});

test('поле настроек имеет акцентное название и мелкое пояснение под контролом', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  const nameLabel = page.locator('main label', { hasText: 'Режим интерфейса' });
  const nameFont = await nameLabel.evaluate((el) => getComputedStyle(el).fontSize);
  const nameColor = await nameLabel.evaluate((el) => getComputedStyle(el).color);

  const description = page.locator('main p').filter({ hasText: 'Какой вид интерфейса включить' });
  await expect(description).toBeVisible();
  const descFont = await description.evaluate((el) => getComputedStyle(el).fontSize);
  const descColor = await description.evaluate((el) => getComputedStyle(el).color);

  expect(Number.parseFloat(nameFont)).toBeGreaterThan(Number.parseFloat(descFont));
  expect(nameColor).not.toBe(descColor);
});

test('у переключения темы нет описания: название говорит само за себя', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-settings').click();

  await expect(page.locator('main p').filter({ hasText: 'Светлая или тёмная тема' })).toHaveCount(
    0,
  );
  await expect(page.locator('main label', { hasText: 'Тема оформления' })).toBeVisible();
});
