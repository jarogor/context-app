import { describe, expect, it } from 'vitest';

import { isWordBoundary, normalizeQuery, searchBook, searchChapterText } from './search';

/** Раздел главы с текстом: поиск собран из разделов документа книги. */
function chapter(html: string): Element {
  const section = document.createElement('section');
  section.innerHTML = html;
  return section;
}

/** Текст раздела: как у настоящего документа, без разметки. */
function textOf(section: Element): string {
  return section.textContent ?? '';
}

/** Вхождения запроса по всем главам книги. */
function searchAll(query: string, options: { caseSensitive?: boolean; wholeWord?: boolean } = {}) {
  return searchBook([chapter('<p>Кот спит. кот ест. который тут.</p>')], query, textOf, 500, options);
}

describe('поиск в книге текучего формата', () => {
  it('нестрогий поиск не зависит от регистра и находит слово внутри другого', () => {
    // Обычное поведение: регистр не важен, «кот» находится и в «который».
    expect(searchAll('кот').hits).toHaveLength(3);
  });

  it('граница слова отсекает вхождение внутри другого слова', () => {
    expect(searchAll('кот', { wholeWord: true }).hits).toHaveLength(2);
    // Граница проверяется по буквам и цифрам: подчёркивание — часть слова.
    expect(isWordBoundary('кот_', 0, 3)).toBe(false);
    expect(isWordBoundary(' кот ', 1, 4)).toBe(true);
  });

  it('точный регистр сравнивает буквы как есть', () => {
    expect(searchAll('кот', { caseSensitive: true }).hits).toHaveLength(2);
    expect(searchAll('кот', { caseSensitive: true, wholeWord: true }).hits).toHaveLength(1);
    // Запрос с заглавной буквы находит только «Кот».
    expect(searchAll('Кот', { caseSensitive: true, wholeWord: true }).hits).toHaveLength(1);
    expect(normalizeQuery('  Искомое  Слово ', true)).toBe('Искомое Слово');
  });

  it('фрагмент вхождения показывает место в тексте главы', () => {
    const result = searchChapterText('Первый абзац книги. Второй абзац книги.', 'абзац', 0);
    expect(result.hits).toHaveLength(2);
    expect(result.hits[0].preview).toContain('Первый абзац книги');
    expect(result.hits[1].preview).toContain('Второй абзац книги');
  });
});
