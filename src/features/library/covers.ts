import { invokeCommand } from '../../shared/app-bridge';
import { coverDataUri } from './library';

export type CoverMap = Record<string, string | null>;

const covers = new Map<string, string | null>();

interface CoverResponse {
  data?: string | null;
  format?: string;
}

export function cachedCovers(paths: readonly string[]): CoverMap {
  const result: CoverMap = {};
  for (const path of paths) {
    if (covers.has(path)) {
      result[path] = covers.get(path) ?? null;
    }
  }
  return result;
}

export function hasCover(path: string): boolean {
  return covers.has(path);
}

export async function loadCovers(paths: readonly string[]): Promise<void> {
  const missing = paths.filter((path) => path && !covers.has(path));
  if (missing.length === 0) {
    return;
  }
  let response: Record<string, CoverResponse> | null;
  try {
    response = (await invokeCommand('project_covers', {
      paths: missing,
    })) as Record<string, CoverResponse> | null;
  } catch {
    return;
  }
  if (!response) {
    return;
  }
  for (const [path, value] of Object.entries(response)) {
    covers.set(path, coverDataUri(value ?? {}));
  }
}
