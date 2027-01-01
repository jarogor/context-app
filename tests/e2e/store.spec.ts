import { expect, test } from '@playwright/test';

test('обновления приложения, плагинов и источники разведены по разделам', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Настройки', { exact: true }).click();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await menu.getByRole('button', { name: 'Система' }).click();

  const store = page.getByTestId('store-page');

  await expect(store.getByText('Приложение', { exact: true })).toBeVisible();
  await expect(store.getByText('Плагины', { exact: true })).toBeVisible();
  await expect(store.getByText('Источник', { exact: true })).toHaveCount(2);

  await expect(store.getByTestId('store-app-source')).toHaveText('/home/user/.context/updates');
  await expect(store.getByTestId('store-plugin-source')).toHaveText(
    '/home/user/.context/plugin-updates',
  );
});

test('стор показывает перечень плагинов и активность', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Настройки', { exact: true }).click();

  const menu = page.getByRole('navigation', { name: 'Разделы настроек' });
  await menu.getByRole('button', { name: 'Система' }).click();

  const store = page.getByTestId('store-page');
  await expect(store.getByText('books-source-calibre', { exact: true })).toBeVisible();
  await expect(store.getByText('installed-plugin', { exact: true })).toBeVisible();
  await expect(store.getByTestId('store-plugins').locator('li')).toHaveCount(2);

  await expect(store.getByRole('button', { name: 'Удалить' })).toHaveCount(1);
});
