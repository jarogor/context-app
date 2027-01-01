import { invokeCommand } from '../../shared/app-bridge';

export const DEFAULT_OPEN_LAST_PROJECT = false;

export function normalizeOpenLastProject(value: unknown): boolean {
  return value === true;
}

export async function loadOpenLastProject(): Promise<boolean> {
  try {
    return normalizeOpenLastProject(await invokeCommand('window_open_last_project', {}));
  } catch {
    return DEFAULT_OPEN_LAST_PROJECT;
  }
}
