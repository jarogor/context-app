import { expect, test } from '@playwright/test';

/** Выбор значения поля «Язык интерфейса» и сохранение страницы настроек. */
async function chooseLanguage(page: import('@playwright/test').Page, option: string) {
  // Поле списка — комбобокс (WAI-ARIA), а не кнопка.
  await page.locator('main').getByRole('combobox', { name: 'Язык интерфейса' }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await page.getByTestId('settings-page').getByRole('button', { name: 'Сохранить' }).click();
}

test('выбор языка переводит интерфейс без перезапуска', async ({ page }) => {
  await page.goto('/');

  // Исходный язык — русский: подписи разделов и атрибут документа тоже.
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-label', 'Проекты');

  await page.getByLabel('Настройки', { exact: true }).click();
  await expect(page.getByTestId('settings-page')).toBeVisible();

  await chooseLanguage(page, 'English');

  // Язык меняется сразу после сохранения, не дожидаясь перезапуска: шапка
  // настроек и меню разделов уже английские.
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Шапка настроек называет раздел постоянно, а не выбранную страницу.
  await expect(page.getByTestId('page-header')).toContainText('Settings');
  await expect(page.locator('main').getByRole('button', { name: 'General' })).toBeVisible();
  // Поле осталось выбранным и показывает тот же язык уже по-английски.
  await expect(
    page.locator('main').getByRole('combobox', { name: 'Interface language' }),
  ).toBeVisible();

  // Разделы приложения переводятся вместе со всем интерфейсом.
  await page.getByLabel('Close settings').click();
  await expect(page.getByTestId('nav-project')).toHaveAttribute('aria-label', 'Projects');
  await expect(page.getByTestId('nav-library')).toHaveAttribute('aria-label', 'Libraries');

  // Имя приложения — тоже текст интерфейса: знак-логотип не меняется, а имя
  // и заголовок документа переводятся.
  await expect(page).toHaveTitle('Context');
  await expect(page.getByTestId('app-name')).toHaveAttribute('aria-label', 'Context');

  await page.getByLabel('Settings', { exact: true }).click();
  await page.locator('main').getByRole('combobox', { name: 'Interface language' }).click();
  await page.getByRole('option', { name: 'Русский', exact: true }).click();
  await page.getByTestId('settings-page').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveTitle('Контекст');
  // Шапка скрыта в настройках: имя приложения проверяется после их закрытия.
  await page.getByLabel('Закрыть настройки').click();
  await expect(page.getByTestId('app-name')).toHaveAttribute('aria-label', 'Контекст');
});

test('даты в окне проектов следуют выбранному языку', async ({ page }) => {
  await page.goto('/');
  // Сведения проекта открываются в окне проектов: без выбранного проекта окно
  // открыто сразу.
  await expect(page.getByTestId('project-switcher')).toBeVisible();
  await page.getByTestId('project-properties-open').click();
  // Время создания проекта в браузерных тестах фиксировано фикстурой.
  const date = page.getByTestId('project-meta');
  await expect(date.first()).toBeVisible();
  await expect(date.first()).toContainText(/\d{2}\.\d{2}\.\d{4}/);

  await page.getByLabel('Настройки', { exact: true }).click();
  await chooseLanguage(page, 'English');
  await page.getByLabel('Close settings').click();

  // Окно не помнит прошлого вызова: после возврата из настроек оно снова
  // начинается со списка, поэтому свойства открываются заново.
  await page.getByTestId('project-properties-open').click();
  await expect(page.getByTestId('project-meta').first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
});
