/** Подборки книг: обращения к ядру.
 *
 * Подборка — именованный набор книг, собранный пользователем. Она принадлежит
 * приложению, а не источнику, поэтому книги адресуются абсолютным путём.
 */

import { invokeCommand } from '../../shared/app-bridge';

/** Подборка книг. */
export interface Collection {
  /** Идентификатор подборки. */
  id: string;
  /** Название подборки. */
  name: string;
  /** Когда подборка создана (Unix, мс). */
  createdAtMillis: number;
  /** Абсолютные пути книг в порядке добавления. */
  books: string[];
}

/** Нормализация подборки из ответа ядра (snake_case → camelCase). */
function normalizeCollection(value: unknown): Collection {
  const record = (value ?? {}) as Record<string, unknown>;
  return {
    id: String(record.id ?? ''),
    name: String(record.name ?? ''),
    createdAtMillis: Number(record.created_at_millis ?? 0),
    books: Array.isArray(record.books) ? record.books.map((item) => String(item)) : [],
  };
}

/** Чтение всех подборок. */
export async function listCollections(): Promise<Collection[]> {
  const response = (await invokeCommand('collections_list', {})) as {
    collections?: unknown[];
  };
  return (response.collections ?? []).map(normalizeCollection);
}

/** Создание подборки; возвращает её. */
export async function createCollection(name: string): Promise<Collection> {
  const response = (await invokeCommand('collections_create', { name })) as {
    collection?: unknown;
  };
  return normalizeCollection(response.collection);
}

/** Переименование подборки. */
export async function renameCollection(id: string, name: string): Promise<void> {
  await invokeCommand('collections_rename', { id, name });
}

/** Удаление подборки. */
export async function removeCollection(id: string): Promise<void> {
  await invokeCommand('collections_remove', { id });
}

/** Добавление книги в подборку. */
export async function addBookToCollection(id: string, path: string): Promise<void> {
  await invokeCommand('collections_add_book', { id, path });
}

/** Удаление книги из подборки. */
export async function removeBookFromCollection(id: string, path: string): Promise<void> {
  await invokeCommand('collections_remove_book', { id, path });
}
