import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Проверка лестницы строк списков во всех восьми наборах темы.
 *
 * Одно правило на все палитры и обе стороны темы:
 *   - неактивная строка стоит на полосе (`--panel`);
 *   - наведение — шаг от полосы к чернилам (`--surface-hover`);
 *   - выбранная строка — приподнятая нейтральная поверхность палитры
 *     (`--overlay-surface`) с обычной подписью темы.
 *
 * Акцент для вкладки не берётся: сплошная заливка акцентом слишком плотная для
 * строки, которая стоит на виду постоянно. Тест держит этот порядок и ловит
 * возврат вкладки на акцент.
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

/** Обратное преобразование линейного канала в sRGB 0–255. */
function encode(channel: number): number {
  const value = channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}

/** Oklab-координаты цвета из `#rrggbb`. */
function toOklab(value: string): [number, number, number] {
  const [r, g, b] = channels(value).map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Цвет из Oklab-координат в `#rrggbb`. */
function fromOklab([L, a, b]: [number, number, number]): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const hex = [
    encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
  return `#${hex.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** Смешение в Oklab: `ratio` — доля первого цвета, как `color-mix(in oklab, …)`. */
function mix(first: string, second: string, ratio: number): string {
  const a = toOklab(first);
  const b = toOklab(second);
  return fromOklab([
    a[0] * ratio + b[0] * (1 - ratio),
    a[1] * ratio + b[1] * (1 - ratio),
    a[2] * ratio + b[2] * (1 - ratio),
  ]);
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
    dark: boolean,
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
    const foreground = color(block, 'foreground');
    // Наведение — доля цвета текста в полосе, выбор — приподнятая поверхность
    // палитры: в светлой стороне карточка, в тёмной — карточка светлее на долю
    // чернил (`--overlay-surface`).
    const hover = mix(foreground, panel, 0.08);
    const active = dark ? mix(foreground, card, 0.07) : card;
    return { panel, card, primary, inactive: panel, hover, active };
  }

  it('находит восемь наборов', () => {
    expect(themes).toHaveLength(8);
  });

  it('ставит неактивную строку на полосу, а выбранную — на приподнятую поверхность', () => {
    // Одно правило на все наборы, без исключений по стороне темы. Выбранная
    // вкладка не берёт акцент палитры: сплошной акцент слишком плотный для
    // строки, которая стоит на виду постоянно.
    expect(declaration('surface-selected')).toBe('var(--primary)');
    expect(declaration('surface-selected-foreground')).toBe('var(--primary-foreground)');
    expect(declaration('tab-inactive-surface')).toBe('var(--panel)');
    expect(declaration('tab-active-surface')).toBe('var(--overlay-surface)');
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
    for (const { name, block, dark } of themes) {
      const { panel, inactive, hover, active } = surfaces(block, dark);

      // Неактивная строка — это полоса: она не притворяется отдельной плашкой.
      expect(inactive, `${name}: неактивная строка на полосе`).toBe(panel);
      // Наведение заметно отзывается на полосе.
      expect(contrast(hover, panel), `${name}: курсор к полосе`).toBeGreaterThan(1.12);
      // Выбранное отличается от полосы и от наведения.
      expect(contrast(active, panel), `${name}: выбор к полосе`).toBeGreaterThan(1.2);
      expect(contrast(active, hover), `${name}: выбор к курсору`).toBeGreaterThan(1.03);
    }
  });

  it('делает обводку наведения светлее строки в обеих сторонах темы', () => {
    // Обводка выводится из приподнятой поверхности палитры, поэтому светлее
    // полосы в любом наборе: строка отзывается на курсор светлым контуром, а не
    // тёмным, который на светлой бумаге читался вторым текстом.
    expect(declaration('tab-hover-line')).toBe(
      'color-mix(in oklab, var(--overlay-surface) 80%, var(--panel))',
    );
    for (const { name, block, dark } of themes) {
      const panel = color(block, 'app-bar-strip');
      const card = color(block, 'card');
      const foreground = color(block, 'foreground');
      const overlay = dark ? mix(foreground, card, 0.07) : card;
      const line = mix(overlay, panel, 0.8);
      expect(luminance(line), `${name}: обводка светлее полосы`).toBeGreaterThan(luminance(panel));
      // Обводка видна на полосе и остаётся тише выбранной строки: она лишь
      // отзывается на курсор, а не повторяет выбор.
      expect(contrast(line, panel), `${name}: обводка к полосе`).toBeGreaterThan(1.1);
      expect(contrast(line, panel), `${name}: обводка к полосе`).toBeLessThan(
        contrast(overlay, panel) + 0.001,
      );
    }
  });

  it('держит подпись выбранной строки читаемой во всех наборах', () => {
    for (const { name, block, dark } of themes) {
      const foreground = color(block, 'foreground');
      const active = surfaces(block, dark).active;
      const muted = color(block, 'muted-foreground');
      expect(contrast(foreground, active), `${name}: подпись строки`).toBeGreaterThan(4.5);
      expect(contrast(muted, active), `${name}: описание строки`).toBeGreaterThan(3);
    }
  });

  it('не берёт для выбранной строки акцент палитры', () => {
    // Акцент остаётся за разделом меню: вкладка на виду постоянно, и сплошная
    // заливка акцентом для неё слишком плотная.
    for (const { name, block, dark } of themes) {
      const { active, primary } = surfaces(block, dark);
      expect(active, `${name}: вкладка не на акценте`).not.toBe(primary);
    }
  });

  it('делает выбранную строку тоном своей палитры', () => {
    // Выбор — приподнятая поверхность палитры, поэтому наборы различаются.
    const actives = new Set(themes.map(({ block, dark }) => surfaces(block, dark).active));
    expect(actives.size).toBeGreaterThanOrEqual(6);
  });
});
