import { expect, test } from '@playwright/test';

async function chooseLanguage(page: import('@playwright/test').Page, option: string) {
  await page.locator('main').getByRole('combobox', { name: 'Язык интерфейса' }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await page.getByTestId('settings-page').getByTestId('settings-save').click();
}

test('выбор языка переводит интерфейс без перезапуска', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-label', 'Проекты');

  await page.getByLabel('Настройки', { exact: true }).click();
  await expect(page.getByTestId('settings-page')).toBeVisible();

  await chooseLanguage(page, 'English');

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('page-header')).toContainText('Settings');
  await expect(page.locator('main').getByRole('button', { name: 'General' })).toBeVisible();
  await expect(
    page.locator('main').getByRole('combobox', { name: 'Interface language' }),
  ).toBeVisible();

  await page.getByLabel('Close settings').click();
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-label', 'Projects');
  await expect(page.getByTestId('nav-library')).toHaveAttribute('aria-label', 'Libraries');

  await expect(page).toHaveTitle('Context');
  await expect(page.getByTestId('app-name')).toHaveAttribute('aria-label', 'Context');

  await page.getByLabel('Settings', { exact: true }).click();
  await page.locator('main').getByRole('combobox', { name: 'Interface language' }).click();
  await page.getByRole('option', { name: 'Русский', exact: true }).click();
  await page.getByTestId('settings-page').getByTestId('settings-save').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveTitle('Контекст');
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('app-name')).toHaveAttribute('aria-label', 'Контекст');
});

test('даты в окне проектов следуют выбранному языку', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  await page.getByTestId('project-properties-open').click();
  const date = page.getByTestId('project-meta');
  await expect(date.first()).toBeVisible();
  await expect(date.first()).toContainText(/\d{2}\.\d{2}\.\d{4}/);

  await page.getByLabel('Настройки', { exact: true }).click();
  await chooseLanguage(page, 'English');
  await page.getByLabel('Close settings').click();

  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-meta').first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
});
