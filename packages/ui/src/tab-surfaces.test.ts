import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Проверка лестницы строк списков во всех восьми наборах темы.
 *
 * Одно правило на все палитры и обе стороны темы:
 *   - неактивная строка стоит на полосе (`--panel`);
 *   - наведение — готовая ступень палитры (`--surface-hover` = `--muted`);
 *   - выбранная строка — поверхность поля (`--surface-selected` =
 *     `--control-surface`) с обычной подписью темы.
 *
 * Акцент для строки не берётся: сплошная заливка акцентом слишком контрастна
 * для списка. Тест держит этот порядок и ловит возврат строки на акцент.
 */

/** Содержимое файла токенов дизайн-системы. */
const tokens = readFileSync(resolve(process.cwd(), 'src/tokens.css'), 'utf8');

/** Каналы цвета из `#rrggbb` в 0–255. */
function channels(value: string): number[] {
  const hex = value.replace('#', '');
  return [0, 2, 4].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

/** Линейный канал sRGB. */
function linear(channel: number): number {
  const unit = channel / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

/** Относительная яркость цвета по WCAG. */
function luminance(value: string): number {
  const [r, g, b] = channels(value).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Контраст двух цветов по WCAG. */
function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** Объявление токена любой формы (для проверки формулы). */
function declaration(name: string): string {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(tokens)?.[1]?.trim() ?? '';
}

/** Блоки тем: у каждого объявлен фон полосы — это все восемь наборов. */
function themeBlocks(): Array<{ name: string; block: string; dark: boolean }> {
  // Комментарии снимаются: в них упоминаются селекторы, и проверка по
  // селектору иначе срабатывала бы на чужом блоке.
  const source = tokens.replace(/\/\*[\s\S]*?\*\//g, '');
  return Array.from(source.matchAll(/:root([^{]*)\{([\s\S]*?)\n\}/g))
    .map((match) => ({
      name: match[1].trim() || 'по умолчанию',
      block: match[2],
      dark: match[1].includes("data-theme='dark'"),
    }))
    .filter(({ block }) => block.includes('--app-bar-strip:'));
}

describe('ступени строк списков во всех наборах темы', () => {
  const themes = themeBlocks();

  /** Значение токена-цвета с учётом ссылки на другой токен. */
  function color(block: string, name: string, depth = 0): string {
    const raw = new RegExp(`--${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim() ?? '';
    const reference = /^var\(--([a-z0-9-]+)\)$/.exec(raw);
    if (reference && depth < 5) {
      return color(block, reference[1], depth + 1);
    }
    return raw;
  }

  /** Поверхности строки по формулам из `tokens.css`. */
  function surfaces(
    block: string,
  ): {
    panel: string;
    card: string;
    primary: string;
    inactive: string;
    hover: string;
    active: string;
  } {
    const panel = color(block, 'app-bar-strip');
    const card = color(block, 'card');
    const primary = color(block, 'primary');
    // Наведение — готовая ступень палитры (`--hover-surface`), выбор —
    // поверхность поля: `--field-surface` задан в каждом блоке, корневой
    // служит светлым.
    const hover = color(block, 'hover-surface') || color(rootBlock, 'hover-surface');
    const rootBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(
      tokens.replace(/\/\*[\s\S]*?\*\//g, ''),
    )?.[1] ?? '';
    const active = color(block, 'field-surface') || color(rootBlock, 'field-surface');
    return { panel, card, primary, inactive: panel, hover, active };
  }

  it('находит восемь наборов', () => {
    expect(themes).toHaveLength(8);
  });

  it('ставит неактивную строку на полосу, а выбранную — на приподнятую поверхность', () => {
    // Одно правило на все наборы, без исключений по стороне темы. Выбранная
    // вкладка не берёт акцент палитры: сплошной акцент слишком плотный для
    // строки, которая стоит на виду постоянно.
    expect(declaration('surface-selected')).toBe('var(--control-surface)');
    expect(declaration('surface-selected-foreground')).toBe('var(--foreground)');
    expect(declaration('tab-inactive-surface')).toBe('var(--panel)');
    expect(declaration('tab-active-surface')).toBe('var(--panel)');
    expect(declaration('tab-active-foreground')).toBe('var(--foreground)');

    // Палитры не переопределяют это своими цветами: иначе стороны разойдутся.
    for (const match of tokens.matchAll(
      /:root\[data-palette='[a-z]+'\](?:\[data-theme='dark'\])?\s*\{([\s\S]*?)\n\}/g,
    )) {
      for (const name of [
        '--surface-selected:',
        '--surface-selected-foreground:',
        '--tab-active-surface:',
        '--tab-inactive-surface:',
        '--surface-hover:',
      ]) {
        expect(match[1], `палитра не задаёт ${name} на месте`).not.toContain(name);
      }
    }
  });

  it('держит порядок ступеней: полоса → курсор → выбор', () => {
    for (const { name, block } of themes) {
      const { panel, inactive, hover, active } = surfaces(block);

      // Неактивная строка — это полоса: она не притворяется отдельной плашкой.
      expect(inactive, `${name}: неактивная строка на полосе`).toBe(panel);
      // Наведение заметно отзывается на полосе.
      expect(contrast(hover, panel), `${name}: курсор к полосе`).toBeGreaterThan(1.12);
      // Выбранное отличается от полосы и от наведения.
      expect(contrast(active, panel), `${name}: выбор к полосе`).toBeGreaterThan(1.2);
      expect(contrast(active, hover), `${name}: выбор к курсору`).toBeGreaterThan(1.03);
    }
  });

  it('отвечает на курсор цветом контрола строки, без обводки', () => {
    // Дефект: строка отзывалась контуром — светлый был блёклым, тёмный грязным.
    // Наведение берёт тот же цвет, что кнопка контекстного меню строки и группа
    // кнопок добавления области (`--control-surface`), поэтому в списке нет двух
    // разных подсветок одной роли.
    expect(declaration('control-surface')).toBe('var(--field-surface)');
    expect(declaration('surface-hover')).toBe('var(--hover-surface)');
    for (const { name, block } of themes) {
      const panel = color(block, 'app-bar-strip');
      const hover = color(block, 'hover-surface') || color(block, 'muted');
      // Подсветка отличима от полосы: строка отзывается на курсор заметно.
      expect(contrast(hover, panel), `${name}: наведение к полосе`).toBeGreaterThan(1.03);
    }
  });

  it('держит подпись выбранной строки читаемой во всех наборах', () => {
    for (const { name, block } of themes) {
      const foreground = color(block, 'foreground');
      const active = surfaces(block).active;
      const muted = color(block, 'muted-foreground');
      expect(contrast(foreground, active), `${name}: подпись строки`).toBeGreaterThan(4.5);
      expect(contrast(muted, active), `${name}: описание строки`).toBeGreaterThan(3);
    }
  });

  it('не берёт для выбранной строки акцент палитры', () => {
    // Акцент остаётся за разделом меню: вкладка на виду постоянно, и сплошная
    // заливка акцентом для неё слишком плотная.
    for (const { name, block } of themes) {
      const { active, primary } = surfaces(block);
      expect(active, `${name}: вкладка не на акценте`).not.toBe(primary);
    }
  });

  it('делает выбранную строку поверхностью поля: белой в светлых, своей в тёмных', () => {
    // Выбор — та же поверхность, что у поля ввода: в светлых наборах белая,
    // в тёмных — своя ступень каждого набора.
    const light = themes
      .filter(({ dark }) => !dark)
      .map(({ block }) => surfaces(block).active);
    const dark = themes
      .filter(({ dark }) => dark)
      .map(({ block }) => surfaces(block).active);
    expect(new Set(light).size).toBe(1);
    expect(light[0].toLowerCase()).toBe('#ffffff');
    expect(new Set(dark).size).toBe(4);
  });
});
