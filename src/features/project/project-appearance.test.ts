import { describe, expect, it } from 'vitest';

import {
  PROJECT_COLORS,
  PROJECT_COLOR_SWATCHES,
  PROJECT_ICONS,
  normalizeProjectColor,
  normalizeProjectIcon,
  optionalProjectText,
  projectPanelStyle,
} from './project-appearance';
import { ACCENT_COLOR_SWATCHES } from '@context/ui';

describe('оформление проекта', () => {
  it('отбрасывает неизвестные иконку и цвет', () => {
    expect(normalizeProjectIcon('star')).toBe('star');
    expect(normalizeProjectIcon('not-an-icon')).toBeUndefined();
    expect(normalizeProjectColor('blue')).toBe('blue');
    expect(normalizeProjectColor('black')).toBeUndefined();
  });

  it('читает пустой текст как «не задано»', () => {
    expect(optionalProjectText('  Исследование ')).toBe('Исследование');
    expect(optionalProjectText('   ')).toBeUndefined();
    expect(optionalProjectText(null)).toBeUndefined();
  });

  it('даёт стиль шапки панели только для известного цвета', () => {
    expect(projectPanelStyle(undefined)).toBe('');
    const style = projectPanelStyle('blue');
    // Панель заливается цветом проекта и берёт свою пару чернил, как вкладка.
    expect(style).toContain('--row-fill-selected: var(--color-secondary-500)');
    expect(style).toContain('--row-ink-selected: var(--color-surface-950-50)');
    // Наведение — своя ступень заливки, и подпись берётся для неё, а не для
    // выбранной: иначе при наведении текст сливался с фоном.
    expect(style).toContain('--row-ink-hover: var(--color-secondary-200-800)');
  });

  it('предлагает общие с библиотеками образцы иконок и цветов', () => {
    expect(PROJECT_ICONS.length).toBeGreaterThan(0);
    expect(PROJECT_COLORS).toContain('blue');
    expect(PROJECT_COLOR_SWATCHES).toEqual(ACCENT_COLOR_SWATCHES);
  });
});
