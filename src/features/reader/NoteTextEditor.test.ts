import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import NoteTextEditor from './NoteTextEditor.svelte';
import { DEFAULT_NOTE_COLOR } from '../notes/notes';

describe('редактор текстовой заметки', () => {
  it('пустой текст не подтверждается', async () => {
    const onConfirm = vi.fn();
    render(NoteTextEditor, { props: { onConfirm, onCancel: vi.fn() } });

    await fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('подтверждает непустой текст без внешних пробелов и с цветом', async () => {
    const onConfirm = vi.fn();
    render(NoteTextEditor, { props: { onConfirm, onCancel: vi.fn() } });

    await fireEvent.input(screen.getByLabelText('Текст заметки'), {
      target: { value: '  моя мысль  ' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'фиолетовый' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(onConfirm).toHaveBeenCalledWith('моя мысль', 'purple');
  });

  it('в режиме правки берёт начальные текст и цвет заметки', async () => {
    const onConfirm = vi.fn();
    render(NoteTextEditor, {
      props: {
        initialText: 'старый текст',
        initialColor: 'green',
        onConfirm,
        onCancel: vi.fn(),
      },
    });

    expect((screen.getByLabelText('Текст заметки') as HTMLTextAreaElement).value).toBe(
      'старый текст',
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(onConfirm).toHaveBeenCalledWith('старый текст', 'green');
  });

  it('по умолчанию подтверждает цвет по умолчанию', async () => {
    const onConfirm = vi.fn();
    render(NoteTextEditor, { props: { onConfirm, onCancel: vi.fn() } });

    await fireEvent.input(screen.getByLabelText('Текст заметки'), {
      target: { value: 'мысль' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(onConfirm).toHaveBeenCalledWith('мысль', DEFAULT_NOTE_COLOR);
  });

  it('сообщает об отмене', async () => {
    const onCancel = vi.fn();
    render(NoteTextEditor, { props: { onConfirm: vi.fn(), onCancel } });

    await fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));

    expect(onCancel).toHaveBeenCalled();
  });
  it('ставит форму по центру по горизонтали и ниже точки клика', () => {
    render(NoteTextEditor, {
      props: { point: { x: 120, y: 300 }, onConfirm: vi.fn(), onCancel: vi.fn() },
    });

    const editor = screen.getByTestId('text-card-editor');
    expect(editor.className).toContain('-translate-x-1/2');
    expect(editor.style.left).toBe(`${window.innerWidth / 2}px`);
    expect(editor.style.top).toBe('324px');
    const anchor = screen.getByTestId('text-card-anchor');
    expect(anchor.style.left).toBe('120px');
    expect(anchor.style.top).toBe('300px');
  });

  it('поднимает форму выше точки клика, если ниже не хватает места', () => {
    render(NoteTextEditor, {
      props: { point: { x: 120, y: 740 }, onConfirm: vi.fn(), onCancel: vi.fn() },
    });

    const editor = screen.getByTestId('text-card-editor');
    expect(editor.style.top).toBe('526px');
  });
  it('центрирует форму по области чтения, а не по окну', () => {
    render(NoteTextEditor, {
      props: {
        point: { x: 300, y: 300 },
        area: { left: 200, top: 50, width: 600, height: 600 },
        onConfirm: vi.fn(),
        onCancel: vi.fn(),
      },
    });

    const editor = screen.getByTestId('text-card-editor');
    expect(editor.style.left).toBe('500px');
    expect(editor.style.top).toBe('324px');
    expect(editor.style.maxWidth).toBe('420px');
    const anchor = screen.getByTestId('text-card-anchor');
    expect(anchor.style.left).toBe('300px');
    expect(anchor.style.top).toBe('300px');
  });
});
