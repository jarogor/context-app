export const ACCENT_COLORS = ['yellow', 'green', 'blue', 'red', 'purple'] as const;

export type AccentColor = (typeof ACCENT_COLORS)[number];

export const ACCENT_COLOR_SWATCHES: Record<AccentColor, string> = {
  yellow: '#f8c506',
  green: '#56bf00',
  blue: '#007ce4',
  red: '#df4729',
  purple: '#6938cc',
};

export type AccentStrength = 'tint' | 'soft' | 'active';

export const ACCENT_FILL_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = {
  light: {
    yellow: { tint: '#ffecba', soft: '#fed047', active: '#f2c10d' },
    green: { tint: '#c5ffaa', soft: '#91f259', active: '#79e134' },
    blue: { tint: '#bddafc', soft: '#9ac8fe', active: '#76b5fe' },
    red: { tint: '#fdd3ca', soft: '#f9bbad', active: '#ff9a84' },
    purple: { tint: '#e0daff', soft: '#cdc3ff', active: '#b7a7fe' },
  },
  dark: {
    yellow: { tint: '#c4a651', soft: '#e1b942', active: '#face4e' },
    green: { tint: '#2d5118', soft: '#356a0e', active: '#3b7d01' },
    blue: { tint: '#194779', soft: '#1b5c9f', active: '#106dc5' },
    red: { tint: '#782819', soft: '#9d301b', active: '#be351a' },
    purple: { tint: '#4a3387', soft: '#6040af', active: '#744cd4' },
  },
};

export const ACCENT_INK_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = {
  light: {
    yellow: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
    green: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
    blue: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
    red: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
    purple: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
  },
  dark: {
    yellow: { tint: '#23180a', soft: '#23180a', active: '#23180a' },
    green: { tint: '#f7f3ec', soft: '#f7f3ec', active: '#f7f3ec' },
    blue: { tint: '#f7f3ec', soft: '#f7f3ec', active: '#f7f3ec' },
    red: { tint: '#f7f3ec', soft: '#f7f3ec', active: '#f7f3ec' },
    purple: { tint: '#f7f3ec', soft: '#f7f3ec', active: '#f7f3ec' },
  },
};

const ACCENT_LINE_PERCENT = 28;

const ACCENT_LINE_WEAK_PERCENT = 14;

export function accentFill(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'tint';
  return `var(--accent-fill-${color}-${strength}, ${ACCENT_FILL_COLORS.light[color][strength]})`;
}

export function accentText(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'tint';
  return `var(--accent-ink-${color}-${strength}, ${ACCENT_INK_COLORS.light[color][strength]})`;
}

export interface AccentMarkStyle {
  fill: string;
  ink: string;
}

export function accentMark(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): AccentMarkStyle | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'soft';
  return {
    fill: `var(--accent-fill-${color}-${strength}, ${ACCENT_FILL_COLORS.light[color][strength]})`,
    ink: `var(--accent-ink-${color}-${strength}, ${ACCENT_INK_COLORS.light[color][strength]})`,
  };
}

export function accentLine(
  color: AccentColor | undefined,
  options: { base?: string; strong?: boolean } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const base = options.base ?? 'var(--color-base-300)';
  const percent = options.strong === false ? ACCENT_LINE_WEAK_PERCENT : ACCENT_LINE_PERCENT;
  return `color-mix(in oklab, ${ACCENT_COLOR_SWATCHES[color]} ${percent}%, ${base})`;
}
