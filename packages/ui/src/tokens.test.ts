import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Содержимое файла токенов дизайн-системы. */
const tokens = readFileSync(resolve(process.cwd(), 'src/tokens.css'), 'utf8');

describe('токены оформления', () => {
  it('объявляет три уровня фона: область, панель и карточка', () => {
    expect(tokens).toContain('--background:');
    expect(tokens).toContain('--panel:');
    expect(tokens).toContain('--card:');
  });

  it('берёт фон панели из ступени палитры, а не смеси с фоном', () => {
    // Панель и полоса вкладок стоят рядом и несут одинаковые элементы, поэтому
    // у них один фон: иначе наведение и выделение выглядят в двух местах
    // по-разному.
    const panel = tokens.match(/--panel:\s*([^;]+);/);
    expect(panel).toBeTruthy();
    expect(panel?.[1]).toContain('var(--app-bar-strip)');
    expect(panel?.[1]).not.toContain('color-mix');
  });

  it('выводит обводку наброска из цвета текста, а не из постоянного белого', () => {
    // Дефект: обводка была белой в обеих сторонах темы. На светлой поверхности
    // наброска белый пунктир почти не виден, а на светлом фоне читается как
    // случайная линия. Доля цвета текста даёт тёмную обводку на светлой стороне
    // и светлую на тёмной — одна роль, разная сторона темы.
    const line = tokens.match(/--drag-draft-line:\s*([^;]+);/);
    expect(line?.[1]).toContain('color-mix');
    expect(line?.[1]).toContain('var(--foreground) 26%');

    // Переопределения в блоке тёмной темы нет: значение одно, сторона темы
    // подставляется цветом текста.
    const dark = tokens.match(
      /:root\[data-theme='dark'\]\s*\{[\s\S]*?--drag-draft-line:/,
    );
    expect(dark).toBeNull();
  });

  it('ставит набросок переноса между активной и неактивной строкой', () => {
    // Дефект: набросок брал фон панели. В светлой стороне темы он темнее обеих
    // ступеней строки, и перетаскиваемая вкладка выглядела грязным тёмным
    // пятном, а в тёмной — наоборот, светлее. Середина между ступенями даёт
    // одинаковую роль в обеих сторонах.
    const surface = tokens.match(/--drag-draft-surface:\s*([^;]+);/);
    expect(surface).toBeTruthy();
    expect(surface?.[1]).toContain('var(--tab-active-surface)');
    expect(surface?.[1]).toContain('var(--tab-inactive-surface)');
    expect(surface?.[1]).not.toContain('var(--panel)');
  });

  it('объявляет единый набор теней и выводит его в утилиты', () => {
    expect(tokens).toContain('--elevation-raised:');
    expect(tokens).toContain('--elevation-overlay:');
    expect(tokens).toContain('--shadow-raised:');
    expect(tokens).toContain('--shadow-overlay:');
  });

  it('объявляет роли размера текста с размером, интервалом и насыщенностью', () => {
    for (const role of [
      'role-display',
      'role-title',
      'role-subtitle',
      'role-body',
      'role-label',
      'role-caption',
      'role-mono',
    ]) {
      expect(tokens, role).toContain(`@utility ${role}`);
    }
    // Размер и междустрочный интервал входят в каждую роль.
    expect(tokens).toMatch(/@utility role-body\s*\{[^}]*font-size:[^}]*line-height:/s);
  });

  it('не опускает размер ролей ниже 0.75rem', () => {
    // Каждая роль задана базовым размером в `rem`, умноженным на масштаб
    // интерфейса: сам размер от ширины окна не зависит.
    const sizes = [
      ...tokens.matchAll(
        /--role-(?:display|heading|title|subtitle|body|small)-size:\s*calc\(([\d.]+)rem/g,
      ),
    ];
    expect(sizes.length).toBeGreaterThan(0);
    for (const [, size] of sizes) {
      expect(Number(size)).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('масштаб задаётся множителем, а не шириной окна', () => {
    // Шкала одна: от ширины монитора она не растёт, зато умножается на
    // `--ui-scale`, который выставляет настройка пользователя.
    expect(tokens).toContain('--ui-scale: 1;');
    for (const token of ['--spacing', '--role-body-size', '--radius']) {
      const declaration = tokens.split('\n').find((line) => line.trim().startsWith(`${token}:`));
      expect(declaration, token).toContain('var(--ui-scale)');
    }
    // Ступеней от ширины окна больше нет: масштаб не зависит от монитора.
    expect(tokens).not.toMatch(/@media \(min-width: (?:90|120)rem\)/);
  });

  it('различает палитры фоном и акцентом', () => {
    // Каждая палитра обязана иметь свой характер: если у двух палитр совпадают
    // фон и акцент, они дубликаты, и подсветка в них неразличима.
    const blocks = [
      ...tokens.matchAll(
        /:root\[data-palette='([a-z]+)'\](?:\[data-theme='dark'\])?\s*\{([\s\S]*?)\n\}/g,
      ),
    ];
    const seen = new Map<string, string>();
    for (const [, id, body] of blocks) {
      const value = (name: string) => body.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
      const key = `${value('background')}|${value('primary')}`;
      const previous = seen.get(key);
      expect(
        previous,
        `палитры «${previous}» и «${id}» совпадают фоном и акцентом`,
      ).toBeUndefined();
      seen.set(key, id);
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('задаёт подсветку меню и подложку кода одним правилом на все наборы', () => {
    // Дефект: цвет подсветки и подложки подбирался в каждой палитре отдельно, и
    // стороны темы разъезжались — в светлой теме подсветка меню была втрое
    // контрастнее тёмной, а подложка кода в тёмной выступала сильнее текста.
    // Одно правило (доля текста в поверхности) не даёт им разойтись.
    const menu = tokens.match(/--menu-hover:\s*([^;]+);/);
    expect(menu?.[1]).toContain('color-mix');
    expect(menu?.[1]).toContain('var(--foreground)');
    expect(menu?.[1]).toContain('var(--overlay-surface)');

    const code = tokens.match(/--code-surface:\s*([^;]+);/);
    expect(code?.[1]).toContain('color-mix');
    expect(code?.[1]).toContain('var(--foreground)');
    expect(code?.[1]).toContain('var(--card)');

    // В блоках палитр этих значений быть не должно: иначе сторона темы снова
    // получит собственный цвет и разойдётся с остальными.
    for (const match of tokens.matchAll(
      /:root\[data-palette='[a-z]+'\](?:\[data-theme='dark'\])?\s*\{([\s\S]*?)\n\}/g,
    )) {
      expect(match[1], 'палитра не переопределяет подсветку меню').not.toContain('--menu-hover:');
      expect(match[1], 'палитра не переопределяет подложку кода').not.toContain('--code-surface:');
    }
  });
});
