import { describe, expect, it } from 'vitest';

import { DEFAULT_OPEN_LAST_PROJECT, normalizeOpenLastProject } from './open-last-project';

describe('настройка «открывать последний проект»', () => {
  it('по умолчанию выключена: проект выбирает пользователь', () => {
    expect(DEFAULT_OPEN_LAST_PROJECT).toBe(false);
  });

  it('флагом считается только явное true', () => {
    expect(normalizeOpenLastProject(true)).toBe(true);
    expect(normalizeOpenLastProject(false)).toBe(false);
    expect(normalizeOpenLastProject('true')).toBe(false);
    expect(normalizeOpenLastProject(null)).toBe(false);
    expect(normalizeOpenLastProject(undefined)).toBe(false);
  });
});
