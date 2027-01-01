export const ZOOM_LEVELS: readonly number[] = [
  5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 200,
  220, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000,
];

export type ZoomDirection = 1 | -1;

export function nextZoom(
  current: number,
  direction: ZoomDirection,
  min: number,
  max: number,
): number {
  const levels = ZOOM_LEVELS.filter((level) => level >= min && level <= max);
  if (levels.length === 0) {
    return current;
  }
  if (direction > 0) {
    return levels.find((level) => level > current) ?? levels[levels.length - 1];
  }
  const lower = levels.filter((level) => level < current);
  return lower.length > 0 ? lower[lower.length - 1] : levels[0];
}

export const ZOOM_PRESETS: readonly number[] = [50, 75, 100, 125, 150, 200];

export function zoomPresetsIn(min: number, max: number): number[] {
  return ZOOM_PRESETS.filter((level) => level >= min && level <= max);
}

export const ZOOM_IDLE_DELAY = 400;

export const ZOOM_MAX_DELAY = 2500;

export function createZoomCoalescer(apply: (value: number) => void): {
  request: (value: number) => void;
  flush: () => void;
} {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let startedAt = 0;
  let pending: number | null = null;

  const stop = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const commit = (): void => {
    timer = null;
    startedAt = 0;
    const value = pending;
    pending = null;
    if (value !== null) {
      apply(value);
    }
  };

  return {
    request(value: number): void {
      const now = performance.now();
      if (startedAt === 0) {
        startedAt = now;
      }
      pending = value;
      stop();
      const waited = now - startedAt;
      timer = setTimeout(commit, waited >= ZOOM_MAX_DELAY ? 0 : ZOOM_IDLE_DELAY);
    },
    flush(): void {
      stop();
      commit();
    },
  };
}
