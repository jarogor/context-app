import { describe, expect, it } from 'vitest';

import { DEFAULT_PALETTE, PALETTES } from './palettes';
import {
  applyReaderFont,
  applyReaderTheme,
  blendNoteToneOverBackground,
  DEFAULT_READER_FONT,
  DEFAULT_READER_THEME,
  isReaderFontId,
  isReaderThemeId,
  normalizeReaderFontId,
  normalizeReaderThemeId,
  READER_FONTS,
  readerFontFamily,
  READER_NOTE_COLOR_IDS,
  readerPageColors,
  readerThemeNoteTones,
  readerThemeTokens,
  solidNoteTones,
} from './reader-theme';

describe('нормализация темы области чтения', () => {
  it('сохраняет допустимые значения', () => {
    expect(isReaderThemeId('light')).toBe(true);
    expect(isReaderThemeId('dark')).toBe(true);
    expect(normalizeReaderThemeId('light')).toBe('light');
    expect(normalizeReaderThemeId('dark')).toBe('dark');
  });

  it('неизвестное значение приводит к светлой теме', () => {
    expect(DEFAULT_READER_THEME).toBe('light');
    expect(isReaderThemeId('sepia')).toBe(false);
    expect(normalizeReaderThemeId('sepia')).toBe('light');
    expect(normalizeReaderThemeId(undefined)).toBe('light');
  });
});

describe('applyReaderTheme', () => {
  it('выставляет атрибут data-reader-theme', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyReaderTheme('dark', root);

    expect(root.dataset.readerTheme).toBe('dark');
  });

  it('неизвестную тему заменяет светлой', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyReaderTheme('неизвестная', root);

    expect(root.dataset.readerTheme).toBe('light');
  });
});

/** Каналы цвета и прозрачность из `#rrggbb` или `rgba()`. */
const parseColor = (value: string): number[] => {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const number = Number.parseInt(hex[1], 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255, 1];
  }
  const match = value.match(/[\d.]+/g) ?? [];
  return [Number(match[0]), Number(match[1]), Number(match[2]), Number(match[3] ?? 1)];
};

/** Видимый на бумаге цвет: полупрозрачный тон, положенный на фон. */
const overBackground = (tone: string, background: string): number[] => {
  const front = parseColor(tone);
  const back = parseColor(background);
  return [0, 1, 2].map((index) =>
    Math.round(front[3] * front[index] + (1 - front[3]) * back[index]),
  );
};

/** Заметность цвета на фоне: модуль разницы яркостей. */
const visibility = (tone: string, background: string): number => {
  const color = overBackground(tone, background);
  const back = parseColor(background);
  const backLuma = 0.299 * back[0] + 0.587 * back[1] + 0.114 * back[2];
  const luma = 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2];
  return Math.abs(luma - backLuma);
};

describe('readerThemeTokens', () => {
  it('для каждой палитры и стороны различает фон и текст', () => {
    for (const palette of PALETTES) {
      const light = readerThemeTokens(palette.id, 'light');
      const dark = readerThemeTokens(palette.id, 'dark');
      expect(light.background).not.toBe(dark.background);
      expect(light.text).not.toBe(dark.text);
      for (const tokens of [light, dark]) {
        expect(tokens.background).toBeTruthy();
        expect(tokens.text).toBeTruthy();
        expect(tokens.muted).toBeTruthy();
        expect(tokens.link).toBeTruthy();
        expect(tokens.selection).toBeTruthy();
      }
    }
  });

  it('работает для палитры по умолчанию', () => {
    expect(readerThemeTokens(DEFAULT_PALETTE, 'light').text).toBeTruthy();
  });

  it('выделение различимо на обеих сторонах и различается между ними', () => {
    for (const palette of PALETTES) {
      const lightTokens = readerThemeTokens(palette.id, 'light');
      const darkTokens = readerThemeTokens(palette.id, 'dark');
      // Выделение в тон палитры видно на бумаге своей стороны: у «Янтаря» оно
      // тёплое, у «Инея» — синее, у «Тумана» — серое; общее у них только то,
      // что заливка заметна на фоне.
      for (const tokens of [lightTokens, darkTokens]) {
        expect(visibility(tokens.selection, tokens.background)).toBeGreaterThan(10);
      }
      // Тёмная сторона задана отдельно: на тёмной бумаге нужен иной оттенок.
      expect(darkTokens.selection).not.toBe(lightTokens.selection);
    }
  });

  it('метки выделения заданы на обеих сторонах и плотнее заливки', () => {
    for (const palette of PALETTES) {
      const light = readerThemeTokens(palette.id, 'light');
      const dark = readerThemeTokens(palette.id, 'dark');
      for (const tokens of [light, dark]) {
        expect(tokens.selectionEdge).toBeTruthy();
        expect(tokens.selectionEdgeWidth).toBeGreaterThan(0);
      }
      // Тёмная сторона задана отдельным цветом для читаемости.
      expect(dark.selectionEdge).not.toBe(light.selectionEdge);
    }
  });

  it('подсветка найденного различима на обеих сторонах и отличается оттенком', () => {
    /** Каналы цвета в порядке красный, зелёный, синий. */
    const channels = (value: string): number[] =>
      (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);

    for (const palette of PALETTES) {
      const light = readerThemeTokens(palette.id, 'light');
      const dark = readerThemeTokens(palette.id, 'dark');
      // В светлой теме подсветка жёлтая (красный и зелёный выше синего).
      const lightChannels = channels(light.search);
      expect(lightChannels[0]).toBeGreaterThan(lightChannels[2]);
      // В тёмной — синяя: жёлтая сливалась по светлоте с цветом текста, поэтому
      // отличается не яркостью, а оттенком.
      const darkChannels = channels(dark.search);
      expect(darkChannels[2]).toBeGreaterThan(darkChannels[0]);

      // Найденное видно на бумаге, но заливка остаётся светлой: под ней
      // читается текст. Размечается только выбранное место, и плотный тон
      // сделал бы строку нечитаемой.
      for (const tokens of [light, dark]) {
        expect(visibility(tokens.search, tokens.background)).toBeGreaterThan(20);
        expect(overBackground(tokens.search, tokens.background)).not.toEqual(
          parseColor(tokens.background).slice(0, 3),
        );
        // Подсветка не спорит с цветом текста: контраст заливки и текста
        // остаётся достаточным, иначе буквы пропадают на выделении.
        const fill = overBackground(tokens.searchActive, tokens.background);
        const ink = parseColor(tokens.text);
        const distance = Math.sqrt(
          (fill[0] - ink[0]) ** 2 + (fill[1] - ink[1]) ** 2 + (fill[2] - ink[2]) ** 2,
        );
        expect(distance).toBeGreaterThan(90);
      }
    }
  });
});

describe('readerPageColors', () => {
  it('задаёт бумагу и текст для каждой палитры', () => {
    for (const palette of PALETTES) {
      const colors = readerPageColors(palette.id);
      expect(colors.paper).toMatch(/^#[0-9a-f]{6}$/i);
      expect(colors.ink).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('бумага темнее текста и палитры различаются', () => {
    const catppuccin = readerPageColors('catppuccin');
    const rosePine = readerPageColors('rose-pine');
    expect(catppuccin.paper).not.toBe(rosePine.paper);
    // Бумага темнее текста, теплее/холоднее нейтрального и не «почти чёрная».
    for (const colors of [catppuccin, rosePine]) {
      const paper = Number.parseInt(colors.paper.slice(1), 16);
      const ink = Number.parseInt(colors.ink.slice(1), 16);
      const paperLum =
        ((paper >> 16) & 255) * 0.299 + ((paper >> 8) & 255) * 0.587 + (paper & 255) * 0.114;
      const inkLum = ((ink >> 16) & 255) * 0.299 + ((ink >> 8) & 255) * 0.587 + (ink & 255) * 0.114;
      // Тёмная бумага палитры (Catppuccin Mocha, Rosé Pine Main).
      expect(paperLum).toBeGreaterThan(15);
      expect(paperLum).toBeLessThan(45);
      expect(inkLum).toBeGreaterThan(paperLum);
    }
  });
});

describe('readerThemeNoteTones', () => {
  it('светлая сторона общая для палитр и задана для всех цветов', () => {
    const tones = readerThemeNoteTones('catppuccin', 'light');
    expect(tones.yellow).toBe('#f9e2af');
    expect(tones.green).toBe('#a6e3a1');
    expect(tones.blue).toBe('#89b4fa');
    expect(tones.red).toBe('#f38ba8');
    expect(tones.purple).toBe('#cba6f7');
    expect(readerThemeNoteTones('rose-pine', 'light')).toEqual(tones);
  });

  it('тёмная сторона отличается и задана для всех цветов', () => {
    for (const palette of PALETTES) {
      const light = readerThemeNoteTones(palette.id, 'light');
      const dark = readerThemeNoteTones(palette.id, 'dark');
      for (const color of READER_NOTE_COLOR_IDS) {
        expect(dark[color]).toBeTruthy();
        expect(dark[color]).not.toBe(light[color]);
      }
    }
  });

  it('тёмные тона заметок различимы между собой', () => {
    const dark = readerThemeNoteTones('catppuccin', 'dark');
    const values = READER_NOTE_COLOR_IDS.map((color) => dark[color]);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('blendNoteToneOverBackground', () => {
  it('смешивает полупрозрачный тон с фоном в непрозрачный цвет', () => {
    // 0.5 прозрачности между белым фоном и чёрным тоном даёт серый.
    expect(blendNoteToneOverBackground('rgba(0, 0, 0, 0.5)', '#ffffff')).toBe('rgb(128, 128, 128)');
  });

  it('непрозрачный тон оставляет как есть', () => {
    expect(blendNoteToneOverBackground('#f9e2af', '#ffffff')).toBe('rgb(249, 226, 175)');
  });

  it('неизвестный формат возвращает исходное значение', () => {
    expect(blendNoteToneOverBackground('var(--x)', '#ffffff')).toBe('var(--x)');
  });
});

describe('solidNoteTones', () => {
  it('для каждого цвета даёт непрозрачный цвет, отличный от фона', () => {
    for (const palette of PALETTES) {
      const tones = readerThemeNoteTones(palette.id, 'dark');
      const background = readerThemeTokens(palette.id, 'dark').background;
      const solid = solidNoteTones(tones, background);
      for (const color of READER_NOTE_COLOR_IDS) {
        expect(solid[color]).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
        expect(solid[color]).not.toBe(background);
      }
    }
  });

  it('сохраняет различие цветов тёмной стороны', () => {
    const tones = readerThemeNoteTones('catppuccin', 'dark');
    const solid = solidNoteTones(tones, readerThemeTokens('catppuccin', 'dark').background);
    const values = READER_NOTE_COLOR_IDS.map((color) => solid[color]);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('гарнитура книги', () => {
  it('сохраняет допустимые значения', () => {
    expect(isReaderFontId('serif')).toBe(true);
    expect(isReaderFontId('sans')).toBe(true);
    expect(normalizeReaderFontId('sans')).toBe('sans');
  });

  it('неизвестное значение приводит к шрифту с засечками', () => {
    expect(DEFAULT_READER_FONT).toBe('serif');
    expect(isReaderFontId('mono')).toBe(false);
    expect(normalizeReaderFontId('mono')).toBe('serif');
    expect(normalizeReaderFontId(undefined)).toBe('serif');
  });

  it('семейство шрифта отличается у обеих гарнитур', () => {
    const serif = readerFontFamily('serif');
    const sans = readerFontFamily('sans');
    expect(serif).toContain('serif');
    expect(sans).toContain('system-ui');
    expect(serif).not.toBe(sans);
    for (const font of READER_FONTS) {
      expect(readerFontFamily(font).length).toBeGreaterThan(0);
    }
  });
});

describe('applyReaderFont', () => {
  it('выставляет атрибут data-reader-font', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyReaderFont('sans', root);

    expect(root.dataset.readerFont).toBe('sans');
  });

  it('неизвестную гарнитуру заменяет шрифтом с засечками', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyReaderFont('неизвестная', root);

    expect(root.dataset.readerFont).toBe('serif');
  });
});
