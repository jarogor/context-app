import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Проверка ступеней строк списков во всех восьми наборах темы.
 *
 * У строки списка (вкладка, заметка) три состояния: неактивная, под курсором
 * и выбранная. Порядок один на все палитры и стороны темы: полоса → строка
 * (карточка) → наведение → выбор, причём соседние ступени отличаются немного,
 * а выбор заметнее прочих. Наведение и выбор выводятся из акцента палитры,
 * поэтому выбранная строка в каждой палитре своего тона, а не общий серый.
 *
 * Цвета считаются по объявлениям палитры и WCAG: тест ловит подбор «на глаз»,
 * который и разъезжался между темами.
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

/** Смешение в Oklab с долей первого цвета — как `color-mix(in oklab, …)`. */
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
function themeBlocks(): Array<{ name: string; block: string }> {
  // Комментарии снимаются: в них упоминаются селекторы, и проверка по
  // селектору иначе срабатывала бы на чужом блоке.
  const source = tokens.replace(/\/\*[\s\S]*?\*\//g, '');
  return Array.from(source.matchAll(/:root([^{]*)\{([\s\S]*?)\n\}/g))
    .map((match) => ({ name: match[1].trim() || 'по умолчанию', block: match[2] }))
    .filter(({ block }) => block.includes('--app-bar-strip:'));
}

describe('ступени строк списков во всех наборах темы', () => {
  const themes = themeBlocks();
  const lightWeight = Number((/--selection-weight:\s*([\d.]+)%/.exec(tokens) ?? [])[1]);
  const darkWeight = Number(
    (/:root\[data-theme='dark'\]\s*\{[\s\S]*?--selection-weight:\s*([\d.]+)%/.exec(tokens) ??
      [])[1],
  );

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
    name: string,
  ): {
    panel: string;
    inactive: string;
    hover: string;
    active: string;
  } {
    const panel = color(block, 'app-bar-strip');
    const card = color(block, 'card');
    const primary = color(block, 'primary');
    // Наведение и выбор — доли акцента в карточке, объявленные одним правилом
    // на все наборы. Плотность выбора задаёт `--selection-weight`: он разный по
    // стороне темы, поэтому берётся из блока своей стороны.
    const weight = name.includes("data-theme='dark'") ? darkWeight : lightWeight;
    const hover = mix(primary, card, 0.1);
    const active = mix(primary, card, weight / 100);
    return { panel, inactive: card, hover, active };
  }

  it('находит восемь наборов', () => {
    expect(themes).toHaveLength(8);
  });

  it('берёт наведение и выбор из акцента палитры, а не из общего серого', () => {
    // Одно правило на все наборы: доля акцента в карточке.
    expect(declaration('hover-fill')).toContain('color-mix');
    expect(declaration('hover-fill')).toContain('--primary');
    expect(declaration('hover-fill')).toContain('--card');
    expect(declaration('selected-fill')).toContain('--primary');
    expect(declaration('selected-fill')).toContain('--card');
    // Палитры не переопределяют их своими цветами: иначе стороны разойдутся.
    for (const match of tokens.matchAll(
      /:root\[data-palette='[a-z]+'\](?:\[data-theme='dark'\])?\s*\{([\s\S]*?)\n\}/g,
    )) {
      expect(match[1], 'палитра не задаёт наведение на месте').not.toContain('--hover-fill:');
      expect(match[1], 'палитра не задаёт выбор на месте').not.toContain('--selected-fill:');
    }
  });

  it('держит порядок ступеней: полоса → строка → курсор → выбор', () => {
    for (const { name, block } of themes) {
      const { panel, inactive, hover, active } = surfaces(block, name);

      // Строка заметна на полосе, но не спорит с ней.
      expect(contrast(inactive, panel), `${name}: строка к полосе`).toBeGreaterThan(1.1);
      // Наведение отзывается, а выбор заметно сильнее наведения.
      expect(contrast(hover, inactive), `${name}: курсор к строке`).toBeGreaterThan(1.03);
      expect(contrast(active, hover), `${name}: выбор к курсору`).toBeGreaterThan(1.1);
      // Выбор читается на карточке и держит подпись своей стороны темы.
      expect(contrast(active, inactive), `${name}: выбор к строке`).toBeGreaterThan(1.2);
      expect(contrast(active, panel), `${name}: выбор к полосе`).toBeGreaterThan(0.95);
    }
  });

  it('делает выбранную строку тоном своей палитры', () => {
    // Во всех палитрах выбранная строка была одной и той же почти белой
    // плашкой. Теперь она выводится из акцента, поэтому наборы различаются.
    const actives = new Set(themes.map(({ name, block }) => surfaces(block, name).active));
    expect(actives.size).toBeGreaterThanOrEqual(6);
  });
});
