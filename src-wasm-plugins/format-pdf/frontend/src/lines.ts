import type { Rect } from './types';

export interface LineTiles {
  merged: Rect[];
  raw: Rect[];
}

interface Line {
  top: number;
  bottom: number;
  x: number;
  right: number;
}

export function tileByLine(rects: Rect[] | null | undefined): LineTiles {
  const items = (rects || [])
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2) || a.x - b.x);
  const lines: Line[] = [];
  const lineOf: Line[] = [];
  for (const rect of items) {
    const line = lines[lines.length - 1];
    if (line) {
      const overlap =
        Math.min(line.bottom, rect.y + rect.height) - Math.max(line.top, rect.y);
      const minHeight = Math.min(line.bottom - line.top, rect.height);
      if (overlap > minHeight * 0.5) {
        line.top = Math.min(line.top, rect.y);
        line.bottom = Math.max(line.bottom, rect.y + rect.height);
        line.x = Math.min(line.x, rect.x);
        line.right = Math.max(line.right, rect.x + rect.width);
        lineOf.push(line);
        continue;
      }
    }
    const created: Line = {
      top: rect.y,
      bottom: rect.y + rect.height,
      x: rect.x,
      right: rect.x + rect.width,
    };
    lines.push(created);
    lineOf.push(created);
  }
  const centers = lines.map((line) => (line.top + line.bottom) / 2);
  const joined = new Array<boolean>(Math.max(lines.length - 1, 0)).fill(false);
  for (let index = 1; index < lines.length; index += 1) {
    const previousBox = lines[index - 1].bottom - lines[index - 1].top;
    const box = lines[index].bottom - lines[index].top;
    const gap = lines[index].top - lines[index - 1].bottom;
    joined[index - 1] = gap <= Math.min(previousBox, box);
  }
  const tops = lines.map((line) => line.top);
  const bottoms = lines.map((line) => line.bottom);
  for (let index = 0; index < lines.length; index += 1) {
    const center = centers[index];
    if (index > 0 && joined[index - 1]) {
      tops[index] = (centers[index - 1] + center) / 2;
    } else if (index < lines.length - 1 && joined[index]) {
      tops[index] = Math.max(center - (centers[index + 1] - center) / 2, lines[index].top);
    }
    if (index < lines.length - 1 && joined[index]) {
      bottoms[index] = (center + centers[index + 1]) / 2;
    } else if (index > 0 && joined[index - 1]) {
      bottoms[index] = Math.min(center + (center - centers[index - 1]) / 2, lines[index].bottom);
    }
  }
  const merged: Rect[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const width = line.right - line.x;
    if (width > 0 && bottoms[index] > tops[index]) {
      merged.push({
        x: line.x,
        y: tops[index],
        width,
        height: bottoms[index] - tops[index],
      });
    }
  }
  const raw: Rect[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const rect = items[index];
    const lineIndex = lines.indexOf(lineOf[index]);
    if (rect.width > 0 && bottoms[lineIndex] > tops[lineIndex]) {
      raw.push({
        x: rect.x,
        y: tops[lineIndex],
        width: rect.width,
        height: bottoms[lineIndex] - tops[lineIndex],
      });
    }
  }
  return { merged, raw };
}

export function tileLineRects(rects: Rect[] | null | undefined): Rect[] {
  return tileByLine(rects).merged;
}
