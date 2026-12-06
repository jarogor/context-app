import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import StatusDot from './StatusDot.svelte';

describe('точка состояния', () => {
  it('показывает состояние цветом и доступным именем', () => {
    const { rerender } = render(StatusDot, { props: { tone: 'active', label: 'активна' } });

    const dot = screen.getByRole('img');
    expect(dot.className).toContain('bg-[var(--success)]');
    expect(dot.getAttribute('aria-label')).toBe('активна');
    expect(dot.getAttribute('data-tone')).toBe('active');

    rerender({ tone: 'idle', label: 'не активна' });
    expect(dot.className).toContain('bg-[var(--muted-foreground)]');
    expect(dot.getAttribute('data-tone')).toBe('idle');

    rerender({ tone: 'unavailable', label: 'недоступна' });
    expect(dot.className).toContain('bg-[var(--destructive)]');
    expect(dot.getAttribute('data-tone')).toBe('unavailable');
  });

  it('не рисует ни обводки, ни подписи: только кружок', () => {
    render(StatusDot, { props: { tone: 'active', label: 'активна' } });

    const dot = screen.getByRole('img');
    expect(dot.textContent).toBe('');
    expect(dot.className).toContain('rounded-full');
    expect(dot.className).not.toContain('border');
  });
});
