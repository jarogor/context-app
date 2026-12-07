import { expect, test } from '@playwright/test';
import { ensureLibraryRail } from './project-area';

/** Ответ активной библиотеки для сценария. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

/**
 * Переключение библиотеки: пока ядро не ответило, панель показывает прогресс,
 * а не притворяется, что книги уже загружены.
 */
test('выбор библиотеки показывает прогресс в панели', async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        library_history_list: () => ({
          entries: [
            {
              path: '/other-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 1,
              available: true,
            },
            {
              path: '/demo-library',
              provider: 'books-source',
              provider_name: 'books-source',
              added_at_millis: 2,
              available: true,
            },
          ],
        }),
        // Выбор библиотеки не завершается: интерфейс должен показать прогресс.
        select_source_library: () => new Promise(() => {}),
      },
    };
  }, ACTIVE_LIBRARY);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await ensureLibraryRail(page);

  const rail = page.getByTestId('library-switcher');
  const item = rail.getByTestId('library-switcher-item').filter({ hasText: 'other-library' });
  await item.getByTestId('library-open').click();

  // Пока загрузка идёт, пункт библиотеки показывает прогресс на себе, а
  // каталог не пустеет.
  await expect(item).toHaveAttribute('data-progress', 'true');
  await expect(item.getByTestId('library-progress-fill')).toHaveCount(1);
  // Отдельной полосы прогресса над списком больше нет.
  await expect(rail.getByTestId('library-index-progress')).toHaveCount(0);
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-not-selected')).toHaveCount(0);

  // Список не заблокирован: курсор обычный, а не «запрещено».
  const cursor = await item
    .getByTestId('library-open')
    .evaluate((element) => getComputedStyle(element).cursor);
  expect(cursor).not.toBe('not-allowed');
});
