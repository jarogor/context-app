import { render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import SectionNav from './SectionNav.svelte';

function props(overrides: Record<string, unknown> = {}) {
  return {
    projectActive: false,
    libraryActive: false,
    settingsOpen: false,
    theme: 'light' as const,
    mobile: false,
    onProject: vi.fn(),
    onLibrary: vi.fn(),
    onSettings: vi.fn(),
    onTheme: vi.fn(),
    ...overrides,
  };
}

describe('SectionNav', () => {
  it('показывает разделы с доступными именами во вкладках верхней панели', () => {
    render(SectionNav, { props: props() });

    expect(screen.getByLabelText('Проекты')).toBeTruthy();
    expect(screen.getByLabelText('Библиотеки')).toBeTruthy();
    expect(screen.queryByLabelText('Заметки')).toBeNull();
    expect(screen.getByTestId('section-nav').getAttribute('data-mobile')).toBe('false');
  });

  it('выделяет активный раздел', () => {
    render(SectionNav, { props: props({ libraryActive: true }) });

    expect(screen.getByTestId('nav-library').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('nav-project').getAttribute('aria-pressed')).toBe('false');
  });

  it('сообщает о выборе раздела', async () => {
    const onLibrary = vi.fn();
    render(SectionNav, { props: props({ onLibrary }) });

    screen.getByTestId('nav-library').click();
    expect(onLibrary).toHaveBeenCalledTimes(1);
  });

  it('на широком окне показывается вкладками без служебных пунктов', () => {
    render(SectionNav, { props: props({ mobile: false }) });

    expect(screen.getByTestId('nav-project')).toBeTruthy();
    expect(screen.queryByTestId('nav-notifications')).toBeNull();
    expect(screen.queryByTestId('nav-settings')).toBeNull();
  });

  it('выделяет активный раздел рамкой и фоном', () => {
    render(SectionNav, { props: props({ projectActive: true }) });

    const project = screen.getByTestId('nav-project');
    const library = screen.getByTestId('nav-library');

    expect(library.className).toContain('border-transparent');
    expect(project.className).toContain('border-primary');
    expect(project.className).toContain('bg-base-200');
    expect(library.className).not.toContain('border-primary');
  });

  it('на телефоне показывает нижнюю навигацию с разделами и служебными действиями', () => {
    render(SectionNav, { props: props({ mobile: true, libraryActive: true }) });

    const nav = screen.getByTestId('section-nav');
    expect(nav.getAttribute('data-mobile')).toBe('true');

    for (const label of ['Проекты', 'Библиотеки', 'Настройки']) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    expect(screen.queryByLabelText('Заметки')).toBeNull();
    expect(screen.getByTestId('nav-theme')).toBeTruthy();
    expect(screen.getByTestId('nav-library').getAttribute('aria-pressed')).toBe('true');
  });

  it('на телефоне пункт навигации — вертикальный: иконка над подписью', () => {
    render(SectionNav, { props: props({ mobile: true }) });

    const project = screen.getByTestId('nav-project');
    expect(project.className).toContain('flex-col');
    expect(project.className).toContain('flex-1');
    expect(project.textContent?.trim()).toBe('Проекты');
  });

  it('на телефоне сообщает о выборе служебных действий', () => {
    const onTheme = vi.fn();
    const onSettings = vi.fn();
    render(SectionNav, { props: props({ mobile: true, onTheme, onSettings }) });

    screen.getByTestId('nav-theme').click();
    screen.getByTestId('nav-settings').click();

    expect(onTheme).toHaveBeenCalledTimes(1);
    expect(onSettings).toHaveBeenCalledTimes(1);
  });

  it('на телефоне точка на настройках говорит о важном', () => {
    render(SectionNav, { props: props({ mobile: true, settingsAlert: true }) });

    expect(screen.getByTestId('settings-alert-dot')).toBeTruthy();
    expect(screen.getByTestId('nav-settings').getAttribute('title')).toBe('Настройки: есть важное');
  });

  it('без важного в настройках точки нет', () => {
    render(SectionNav, { props: props({ mobile: true, settingsAlert: false }) });

    expect(screen.queryByTestId('settings-alert-dot')).toBeNull();
  });

  it('на телефоне нет индикатора замечаний', () => {
    render(SectionNav, { props: props({ mobile: true }) });

    expect(screen.queryByTestId('header-alerts')).toBeNull();
  });
});
