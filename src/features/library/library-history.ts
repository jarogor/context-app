import { invokeCommand } from '../../shared/app-bridge';
import { t } from '@context/i18n';
import { lastSegment } from '../../shared/path';
import {
  normalizeLibraryColor,
  normalizeLibraryIcon,
  optionalLibraryText,
  type LibraryColor,
  type LibraryIcon,
} from './library-appearance';

export interface LibraryHistoryEntry {
  path: string;
  provider: string;
  providerName: string;
  addedAtMillis: number;
  available: boolean;
  bookCount?: number;
  name?: string;
  description?: string;
  icon?: LibraryIcon;
  color?: LibraryColor;
}

export function normalizeLibraryHistoryEntry(value: unknown): LibraryHistoryEntry {
  const record = (value ?? {}) as Record<string, unknown>;
  const entry: LibraryHistoryEntry = {
    path: String(record.path ?? ''),
    provider: String(record.provider ?? ''),
    providerName: String(record.provider_name ?? ''),
    addedAtMillis: Number(record.added_at_millis ?? 0),
    available: Boolean(record.available),
  };
  const bookCount = Number(record.book_count);
  if (Number.isFinite(bookCount) && bookCount >= 0) {
    entry.bookCount = bookCount;
  }
  const name = optionalLibraryText(record.name);
  const description = optionalLibraryText(record.description);
  const icon = normalizeLibraryIcon(record.icon);
  const color = normalizeLibraryColor(record.color);
  if (name !== undefined) {
    entry.name = name;
  }
  if (description !== undefined) {
    entry.description = description;
  }
  if (icon !== undefined) {
    entry.icon = icon;
  }
  if (color !== undefined) {
    entry.color = color;
  }
  return entry;
}

export async function loadLibraryHistory(): Promise<LibraryHistoryEntry[]> {
  const response = (await invokeCommand('library_history_list', {})) as {
    entries?: unknown[];
  };
  return (response.entries ?? []).map(normalizeLibraryHistoryEntry);
}

export function libraryName(path: string): string {
  return lastSegment(path) || path;
}

export interface ActiveLibraryEntry {
  path: string;
  label: string;
  icon?: LibraryIcon;
  color?: LibraryColor;
}

export function activeLibraryEntry(entry: LibraryHistoryEntry): ActiveLibraryEntry {
  const result: ActiveLibraryEntry = { path: entry.path, label: libraryLabel(entry) };
  if (entry.icon !== undefined) {
    result.icon = entry.icon;
  }
  if (entry.color !== undefined) {
    result.color = entry.color;
  }
  return result;
}

export function libraryLabel(entry: LibraryHistoryEntry): string {
  return entry.name?.trim() || libraryName(entry.path);
}

export function providerLabel(provider: string): string {
  const id = provider.trim().toLowerCase();
  if (id === 'books-source') {
    return 'context';
  }
  if (id === 'books-source-calibre') {
    return 'calibre';
  }
  return provider;
}

export function libraryBooksLabel(count: number): string {
  return t('app.library.libraries.booksCount', { count });
}
