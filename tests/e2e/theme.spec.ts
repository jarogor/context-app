import { expect, test } from '@playwright/test';

async function openSettings(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByLabel('Настройки', { exact: true }).click();
  await expect(page.locator('main').getByTestId('settings-group-heading').first()).toBeVisible();
  return page.locator('main');
}

async function chooseSelect(page: import('@playwright/test').Page, label: string, option: string) {
  await page.locator('main').getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
}

async function chooseAndSave(page: import('@playwright/test').Page, label: string, option: string) {
  await chooseSelect(page, label, option);
  await page.getByTestId('settings-page').getByRole('button', { name: 'Сохранить' }).click();
}

function themeButton(page: import('@playwright/test').Page) {
  return page.getByLabel('Переключить тему', { exact: true });
}

test('кнопка в шапке переключает только светлую и тёмную', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: светлая');

  await themeButton(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: тёмная');

  await themeButton(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: светлая');
});

test('нажатие кнопки в режиме «как в системе» ставит противоположную теме ОС', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: тёмная');

  await themeButton(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: светлая');
});

test('режим «как в системе» ставится в настройках', async ({ page }) => {
  const settings = await openSettings(page);

  await chooseAndSave(page, 'Тема оформления', 'Тёмная');
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');

  await page.getByLabel('Настройки', { exact: true }).click();
  await chooseAndSave(page, 'Тема оформления', 'Как в системе');
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await expect(themeButton(page)).toHaveAttribute('title', 'Тема: светлая');
  expect(settings).toBeTruthy();
});

test('переключение темы кнопкой меняет цвета интерфейса', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  const background = await page
    .locator('body')
    .evaluate((element) => getComputedStyle(element).backgroundColor);

  await themeButton(page).click();

  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect
    .poll(async () =>
      page.locator('body').evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .not.toBe(background);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});

test('тема оформления есть и кнопкой, и настройкой', async ({ page }) => {
  const settings = await openSettings(page);

  await expect(settings.getByRole('combobox', { name: 'Тема оформления' })).toBeVisible();
});

test('то, что переключается кнопкой в чтении, в настройках не дублируется', async ({ page }) => {
  const settings = await openSettings(page);

  await expect(settings.getByRole('combobox', { name: 'Шрифт книги' })).toHaveCount(0);
  await expect(settings.getByRole('combobox', { name: 'Тема области чтения' })).toHaveCount(0);
});
