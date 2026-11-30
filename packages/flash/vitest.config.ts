import { defineConfig } from 'vitest/config';

/** Конфигурация юнит-тестов общего компонента вспышки заметки. */
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
