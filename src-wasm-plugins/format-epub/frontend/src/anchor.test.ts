import { describe, expect, it } from 'vitest';

import { rangeFromOffsets } from './anchor';

function chapterRoot(html: string): HTMLElement {
  const root = document.createElement('section');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

describe('rangeFromOffsets', () => {
  it('начало на стыке узлов попадает в следующий узел, а не в конец прежнего', () => {
    const root = chapterRoot('<p>Привет</p><p>мир</p>');
    const range = rangeFromOffsets(root, 6, 9);

    expect(range).not.toBeNull();
    expect(range!.toString()).toBe('мир');
    expect(range!.startContainer).toBe(root.querySelectorAll('p')[1].firstChild);
    expect(range!.startOffset).toBe(0);
  });

  it('конец на стыке остаётся в предыдущем узле и берёт его текст', () => {
    const root = chapterRoot('<p>Привет</p><p>мир</p>');
    const range = rangeFromOffsets(root, 3, 6);

    expect(range?.toString()).toBe('вет');
    expect(range?.endContainer).toBe(root.querySelector('p')?.firstChild);
    expect(range?.endOffset).toBe(6);
  });
});
