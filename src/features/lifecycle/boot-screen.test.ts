/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

const tokens = readFileSync(resolve(process.cwd(), 'packages/ui/src/tokens.css'), 'utf8');

function tokenValue(name: string): string {
  const match = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!match) {
    throw new Error(`токен --${name} не найден`);
  }
  return match[1].replace(/\s+/g, ' ').trim();
}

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
    const dark = ruleBody(indexHtml, ":root[data-mode='dark'] {");
    expect(dark).toContain('--boot-background: #16181a;');
    expect(dark).toContain('--boot-muted-foreground: #9aa0a6;');
    const light = ruleBody(indexHtml, '      :root {');
    expect(light).toContain('--boot-background: #f2f4f6;');
    expect(light).toContain('--boot-muted-foreground: #565b60;');
  });
});
