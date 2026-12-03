import { describe, expect, it } from 'vitest';

import {
  PROJECT_COLORS,
  PROJECT_COLOR_SWATCHES,
  PROJECT_ICONS,
  normalizeProjectColor,
  normalizeProjectIcon,
  optionalProjectText,
  projectColorMark,
  projectPanelStyle,
} from './project-appearance';
import { ACCENT_COLOR_SWATCHES, accentMark } from '@context/ui';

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
    expect(style).toContain('--row-fill-selected: var(--accent-fill-blue-active');
    expect(style).toContain('--row-ink-selected: var(--accent-ink-blue-active');
  });

  it('даёт знак строки тем же цветом, что и библиотеку', () => {
    expect(projectColorMark(undefined)).toBeUndefined();
    expect(projectColorMark('blue')).toEqual(accentMark('blue'));
  });

  it('предлагает общие с библиотеками образцы иконок и цветов', () => {
    expect(PROJECT_ICONS.length).toBeGreaterThan(0);
    expect(PROJECT_COLORS).toContain('blue');
    expect(PROJECT_COLOR_SWATCHES).toEqual(ACCENT_COLOR_SWATCHES);
  });
});
