/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Содержимое статичного экрана загрузки из `index.html`. */
const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

/** Содержимое токенов дизайн-системы: источник истины по шрифту и кеглю. */
const tokens = readFileSync(resolve(process.cwd(), 'packages/ui/src/tokens.css'), 'utf8');

/** Значение токена из `tokens.css` (первое объявление). */
function tokenValue(name: string): string {
  const match = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!match) {
    throw new Error(`токен --${name} не найден`);
  }
  return match[1].replace(/\s+/g, ' ').trim();
}

/** Тело правила CSS по селектору (до закрывающей скобки). */
function ruleBody(css: string, selector: string): string {
  const index = css.indexOf(selector);
  if (index < 0) {
    throw new Error(`правило ${selector} не найдено`);
  }
  const start = css.indexOf('{', index);
  const end = css.indexOf('}', start);
  return css.slice(start + 1, end);
}

describe('экран загрузки', () => {
  it('использует тот же стек шрифта, что и приложение', () => {
    // Статичный экран (index.html) и приложение (body через --font-sans) должны
    // рисоваться одним шрифтом: иначе в момент загрузки бандла текст «прыгает».
    // В WebKitGTK на Linux `system-ui` и generic `sans-serif` — разные шрифты.
    const screen = ruleBody(indexHtml, 'html,\n      body {').replace(/\s+/g, ' ').trim();
    const expected = tokenValue('font-sans');
    expect(screen).toContain(`font-family: ${expected}`);
  });

  it('использует тот же базовый кегль, что и приложение', () => {
    const htmlRule = ruleBody(
      readFileSync(resolve(process.cwd(), 'src/app/app.css'), 'utf8'),
      '\nhtml {',
    );
    expect(htmlRule).toContain('font-size: 16px');
    const boot = ruleBody(indexHtml, 'body {\n        margin: 0;');
    expect(boot).toContain('font-size: 16px');
  });

  it('повторяет цвета установленной темы без расхождений', () => {
    // Статичный экран дублирует фон и приглушённый текст светлой и тёмной
    // стороны темы (до бандла токены недоступны). Значения взяты из темы
    // daisyUI `cmyk`/`dracula` и совпадают с `reader-theme.ts`.
    const dark = ruleBody(indexHtml, ":root[data-mode='dark'] {");
    expect(dark).toContain('--boot-background: #232530;');
    expect(dark).toContain('--boot-muted-foreground: #b2b2b3;');
    const light = ruleBody(indexHtml, '      :root {');
    expect(light).toContain('--boot-background: #eeeeee;');
    expect(light).toContain('--boot-muted-foreground: #4e4e4e;');
  });
});
