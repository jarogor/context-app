/** История открытых библиотек: загрузка, разбор и подписи.
 *
 * Один модуль на два места — страницу библиотек и список внутри каталога книг:
 * обе страницы показывают одни и те же записи с одинаковыми подписями, поэтому
 * разбор ответа ядра и названия не должны существовать в двух копиях.
 */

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

/** Запись истории открытых библиотек. */
export interface LibraryHistoryEntry {
  /** Путь библиотеки. */
  path: string;
  /** Идентификатор провайдера. */
  provider: string;
  /** Человекочитаемое имя провайдера. */
  providerName: string;
  /** Время открытия записи (Unix, мс). */
  addedAtMillis: number;
  /** Доступна ли библиотека на диске. */
  available: boolean;
  /** Число книг в индексе библиотеки; отсутствует, если индекса ещё нет. */
  bookCount?: number;
  /** Пользовательское название библиотеки; отсутствует, если не задано. */
  name?: string;
  /** Пользовательское описание библиотеки; отсутствует, если не задано. */
  description?: string;
  /** Иконка оформления библиотеки; отсутствует, если не задана. */
  icon?: LibraryIcon;
  /** Цвет оформления библиотеки; отсутствует, если не задан. */
  color?: LibraryColor;
}

/** Нормализация записи истории из ответа команды (snake_case → camelCase). */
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
  // Оформление необязательно: неизвестные иконка и цвет отбрасываются, а
  // пустые строки читаются как «не задано».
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

/** Загрузка истории открытых библиотек. */
export async function loadLibraryHistory(): Promise<LibraryHistoryEntry[]> {
  const response = (await invokeCommand('library_history_list', {})) as {
    entries?: unknown[];
  };
  return (response.entries ?? []).map(normalizeLibraryHistoryEntry);
}

/** Имя библиотеки по пути: последний сегмент. */
export function libraryName(path: string): string {
  return lastSegment(path) || path;
}

/** Активная библиотека для шапки: путь и пользовательское оформление.
 *
 * Шапка называет открытую библиотеку тем же именем, иконкой и цветом, что и
 * панель: пользовательское название перекрывает имя каталога, поэтому шапка не
 * расходится со списком.
 */
export interface ActiveLibraryEntry {
  /** Путь библиотеки. */
  path: string;
  /** Отображаемое имя: пользовательское или имя каталога. */
  label: string;
  /** Иконка оформления; отсутствует, если не задана. */
  icon?: LibraryIcon;
  /** Цвет оформления; отсутствует, если не задан. */
  color?: LibraryColor;
}

/** Оформление записи истории для шапки. */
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

/** Отображаемое имя записи: пользовательское название или имя каталога. */
export function libraryLabel(entry: LibraryHistoryEntry): string {
  return entry.name?.trim() || libraryName(entry.path);
}

/**
 * Имя провайдера для показа.
 *
 * Идентификаторы плагинов — служебные (`books-source`, `books-source-calibre`);
 * пользователь видит источник по короткому имени: `context` для общего
 * источника книг и `calibre` для библиотеки Calibre. Неизвестный провайдер
 * показывается как есть — выдумывать ему имя нельзя.
 */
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

/** Число книг словами: «3 книги», «1 книга». */
export function libraryBooksLabel(count: number): string {
  return t('app.library.libraries.booksCount', { count });
}

