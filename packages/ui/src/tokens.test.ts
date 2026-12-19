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

  it('берёт обводку наброска из готового цвета текста, без смешения', () => {
    const line = tokens.match(/--drag-draft-line:\s*([^;]+);/);
    expect(line?.[1]).toContain('var(--muted-foreground)');
    expect(line?.[1]).not.toContain('color-mix');
  });

  it('ставит набросок переноса на готовую ступень наведения', () => {
    const surface = tokens.match(/--drag-draft-surface:\s*([^;]+);/);
    expect(surface?.[1]).toBe('var(--surface-hover)');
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
    // Две публичные палитры: Catppuccin (по умолчанию) и Rosé Pine. У каждой
    // свой фон и свой акцент, поэтому они не дубликаты.
    const blocks = [
      ...tokens.matchAll(
        /:root\[data-palette='([a-z-]+)'\](?:\[data-theme='dark'\])?\s*\{([\s\S]*?)\n\}/g,
      ),
    ];
    expect(blocks.length).toBe(2);
    const first = blocks[0][2];
    const second = blocks[1][2];
    const value = (body: string, name: string) =>
      body.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
    expect(value(first, 'background')).not.toBe(value(second, 'background'));
    expect(value(first, 'primary')).not.toBe(value(second, 'primary'));
  });

  it('задаёт поверхности непрозрачными ступенями палитры, без наложений', () => {
    // Дефект: поле, пункт списка и адрес складывались из прозрачных долей чернил
    // поверх окружения. На светлой бумаге такая доля давала грязный серый, а на
    // карточке и на полосе выглядела по-разному. Поверхность — готовый цвет
    // палитры, поэтому прозрачность в этих токенах недопустима.
    const surfaces = [
      '--control-surface',
      '--control-surface-hover',
      '--surface-hover',
      '--surface-selected',
      '--surface-inset',
      '--code-surface',
      '--path-surface',
      '--list-item-surface',
      '--list-item-hover',
      '--menu-hover',
      '--strip-control-surface',
      '--tab-active-surface',
      '--tab-inactive-surface',
      '--tab-hover-surface',
    ];
    for (const name of surfaces) {
      const value = tokens.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1] ?? '';
      expect(value, `${name}: поверхность объявлена`).not.toBe('');
      expect(value, `${name}: непрозрачная поверхность`).not.toContain('transparent');
    }

    // Разделитель меню — видимая ступень палитры, а не прозрачный слой.
    const separator = tokens.match(/--menu-separator:\s*([^;]+);/)?.[1] ?? '';
    expect(separator).toContain('var(--menu-separator-base)');
    expect(tokens).toContain('--menu-separator-base');

    // Поле и наведение берут готовые ступени палитры, без прозрачности.
    expect(tokens.match(/--field-surface:\s*([^;]+);/)?.[1]).toMatch(/#[0-9a-f]{6}/i);
    expect(tokens.match(/--control-surface:\s*([^;]+);/)?.[1]).toContain('var(--button-surface)');
    expect(tokens.match(/--control-surface-hover:\s*([^;]+);/)?.[1]).toContain('var(--secondary)');
  });

  it('различает выбор и наведение одним правилом на все наборы', () => {
    // Выбор — самая светлая ступень лестницы, наведение — ступень ниже неё.
    expect(tokens.match(/--surface-selected:\s*([^;]+);/)?.[1]?.trim()).toBe('var(--selected-surface)');
    expect(tokens.match(/--surface-hover:\s*([^;]+);/)?.[1]?.trim()).toBe(
      'var(--hover-surface)',
    );
    expect(tokens.match(/--surface-hover:\s*([^;]+);/)?.[1]).not.toContain('color-mix');
  });

  it('задаёт подсветку меню и подложку врезки одним правилом на все наборы', () => {
    const menu = tokens.match(/--menu-hover:\s*([^;]+);/);
    expect(menu?.[1]).toBe('var(--menu-hover-base)');
    const code = tokens.match(/--code-surface:\s*([^;]+);/);
    expect(code?.[1]).toContain('var(--surface-inset)');
    const inset = tokens.match(/--surface-inset:\s*([^;]+);/);
    expect(inset?.[1]).toBe('var(--inset-surface)');
  });
});
