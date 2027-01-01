export const SEARCH_MIN_LENGTH = 2;

export const SEARCH_DEBOUNCE_MS = 250;

export interface SearchSchedulerOptions {
  delay?: number;
  minLength?: number;
  run: (query: string) => void;
  onReset?: () => void;
}

export interface SearchScheduler {
  change: (query: string) => void;
  flush: () => boolean;
  cancel: () => void;
}

export function createSearchScheduler(options: SearchSchedulerOptions): SearchScheduler {
  const delay = options.delay ?? SEARCH_DEBOUNCE_MS;
  const minLength = options.minLength ?? SEARCH_MIN_LENGTH;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending = '';

  const stop = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const commit = (): void => {
    timer = null;
    const query = pending;
    pending = '';
    if (query.length >= minLength) {
      options.run(query);
    }
  };

  return {
    change(query: string): void {
      const trimmed = query.trim();
      if (trimmed.length < minLength) {
        stop();
        pending = '';
        options.onReset?.();
        return;
      }
      pending = trimmed;
      stop();
      timer = setTimeout(commit, delay);
    },
    flush(): boolean {
      if (timer === null) {
        return false;
      }
      stop();
      commit();
      return true;
    },
    cancel(): void {
      stop();
      pending = '';
    },
  };
}
