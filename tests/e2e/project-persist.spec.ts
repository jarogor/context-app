import { expect, test } from '@playwright/test';

import { addBookToProject } from './project-area';
import { viewerBundle } from './plugin-viewer';

/** Ответ активной библиотеки для сценариев сохранения проекта. */
const ACTIVE_LIBRARY = { path: '/demo-library', provider_name: 'books-source' };

test('состав и активная вкладка восстанавливаются после перезагрузки', async ({ page }) => {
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
          const projects = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(projects));
          return { ok: true };
        },
      },
    };
  }, ACTIVE_LIBRARY);

  await page.goto('/');
  await addBookToProject(page, /Демо-книга/);
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('projects'));
      const registry = raw ? JSON.parse(raw) : null;
      return registry?.projects?.[0]?.tabs?.length ?? 0;
    })
    .toBe(1);

  await page.reload();

  const openAfterReload = page.getByTestId('project-open').first();
  await openAfterReload.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  if (await openAfterReload.isVisible().catch(() => false)) {
    await openAfterReload.click();
    await page.getByTestId('project-panel-open').click();
  }
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
});

test('прежнее одиночное состояние переносится в проект', async ({ page }) => {
  await page.addInitScript((active) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        active_library: () => active,
        get_projects: () => ({
          projects: [
            {
              id: 'default',
              name: 'Проект',
              created_at_millis: 1_700_000_000_000,
              opened_at_millis: 1_700_000_000_000,
              tabs: [
                {
                  id: 't1',
                  path: '/demo-library/demo-1.epub',
                  title: 'Демо-книга',
                  format: 'epub',
                  zoom: 130,
                  position: 40,
                  mode: 'scroll',
                },
              ],
              active_tab_id: 't1',
            },
          ],
          active_project_id: 'default',
        }),
      },
    };
  }, ACTIVE_LIBRARY);

  await page.goto('/');

  const open = page.getByTestId('project-open').first();
  await open.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  if (await open.isVisible().catch(() => false)) {
    await open.click();
    await page.getByTestId('project-panel-open').click();
  }
  await expect(page.getByTestId('project-tab')).toHaveText('Демо-книга');
  await expect(page.getByTestId('reader-zoom')).toHaveText('130%');
});

test('недоступную книгу можно переуказать на файл с диска', async ({ page }) => {
  const bundle = viewerBundle('format-epub');
  await page.addInitScript((viewer) => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      // Пользователь выбирает на диске доступный файл книги.
      dialogResult: '/library/demo-1.epub',
      handlers: {
        // Книгу рисует плагин формата: его модуль нужен и здесь,
        // иначе недоступность файла неотличима от пустой области.
        reader_plugin_for_format: () => ({ plugin_id: 'format-epub', flowing: true }),
        reader_viewer: () => viewer.entry,
        reader_viewer_files: () =>
          viewer.files.map((file: { path: string; mime: string }) => ({
            path: file.path,
            mime: file.mime,
          })),
        reader_viewer_file: (input: unknown) => {
          const path = (input as { path?: string } | null)?.path ?? '';
          const found = viewer.files.find((file: { path: string }) => file.path === path);
          return { path, data: found?.data ?? '' };
        },
        // Файл недоступен, пока путь не переуказан: чтение по старому
        // пути завершается ошибкой, по новому — отдаёт содержимое.
        reader_content: (payload: unknown) => {
          const path = (payload as { path?: string })?.path ?? '';
          if (path.includes('gone')) {
            throw new Error('файл книги не читается');
          }
          return {
            title: 'Демо-книга',
            authors: [],
            chapters: [{ title: 'Глава 1', html: '<p>Первый абзац книги.</p>' }],
          };
        },
        get_projects: () => ({
          projects: [
            {
              id: 'ws-1',
              name: 'Проект',
              created_at_millis: 1_700_000_000_000,
              opened_at_millis: 1_700_000_000_000,
              tabs: [
                {
                  id: 'tab-gone',
                  path: '/library/gone-1.epub',
                  title: 'Пропавшая книга',
                  format: 'epub',
                  zoom: 130,
                  position: 40,
                  mode: 'scroll',
                },
              ],
              active_tab_id: 'tab-gone',
            },
          ],
          active_project_id: 'ws-1',
        }),
        save_projects: (payload: unknown) => {
          const projects = (payload as { projects?: unknown })?.projects;
          window.localStorage.setItem('projects', JSON.stringify(projects));
          return { ok: true };
        },
      },
    };
  }, bundle);

  await page.goto('/');

  const open = page.getByTestId('project-open').first();
  await open.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  if (await open.isVisible().catch(() => false)) {
    await open.click();
    await page.getByTestId('project-panel-open').click();
  }
  // Книга не читается — вкладка предлагает указать файл, не падает.
  await expect(page.getByTestId('reader-unavailable')).toBeVisible();
  await page.getByRole('button', { name: 'Указать файл' }).click();

  await expect(page.getByTestId('reader-unavailable')).toHaveCount(0);
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Первый абзац книги.'),
  ).toBeVisible();
});

test('проект читает книгу без открытой библиотеки', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __TEXTURE_MOCK_OVERRIDES__: unknown }).__TEXTURE_MOCK_OVERRIDES__ = {
      handlers: {
        // Библиотека вовсе не открыта: проект не зависит от неё.
        active_library: () => null,
        get_projects: () => ({
          projects: [
            {
              id: 'ws-1',
              name: 'Проект',
              created_at_millis: 1_700_000_000_000,
              opened_at_millis: 1_700_000_000_000,
              tabs: [
                {
                  id: 't1',
                  path: '/books/с-диска.epub',
                  title: 'Книга с диска',
                  format: 'epub',
                  zoom: 100,
                  position: 0,
                  mode: 'scroll',
                },
              ],
              active_tab_id: 't1',
            },
          ],
          active_project_id: 'ws-1',
        }),
        save_projects: () => ({ ok: true }),
      },
    };
  });

  await page.goto('/');
  const open = page.getByTestId('project-open').first();
  await open.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  if (await open.isVisible().catch(() => false)) {
    await open.click();
    await page.getByTestId('project-panel-open').click();
  }

  // Никакого состояния «библиотека не открыта»: книга просто читается.
  await expect(page.getByTestId('reader-unavailable')).toHaveCount(0);
  await expect(page.getByTestId('reader-error')).toHaveCount(0);
  await expect(
    page.frameLocator('iframe[title="Содержимое книги"]').getByText('Первый абзац книги.'),
  ).toBeVisible();
});
