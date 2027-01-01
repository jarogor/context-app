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

export function tileByLine(
  rects: Rect[] | null | undefined,
  linePitch = 0,
): LineTiles {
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
  let pitch = linePitch > 0 ? linePitch : 0;
  if (!(pitch > 0)) {
    const steps: number[] = [];
    for (let index = 1; index < centers.length; index += 1) {
      steps.push(centers[index] - centers[index - 1]);
    }
    steps.sort((a, b) => a - b);
    pitch = steps.length > 0 ? steps[Math.floor(steps.length / 2)] : 0;
  }
  const tops = lines.map((line) => line.top);
  const bottoms = lines.map((line) => line.bottom);
  const neighbour = (index: number, direction: -1 | 1): number | null => {
    const own = centers[index];
    const ownLeft = lines[index].x;
    const ownRight = lines[index].right;
    let best: number | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let other = 0; other < lines.length; other += 1) {
      if (other === index) {
        continue;
      }
      const distance = (centers[other] - own) * direction;
      if (!(distance > 0) || distance >= pitch * 1.5) {
        continue;
      }
      const overlap =
        Math.min(ownRight, lines[other].right) - Math.max(ownLeft, lines[other].x);
      if (overlap <= 0) {
        continue;
      }
      if (distance < bestDistance) {
        bestDistance = distance;
        best = other;
      }
    }
    return best;
  };
  for (let index = 0; index < lines.length; index += 1) {
    const center = centers[index];
    const box = lines[index].bottom - lines[index].top;
    const half = pitch > box ? pitch / 2 : box / 2;
    let top = center - half;
    let bottom = center + half;
    const above = neighbour(index, -1);
    if (above !== null) {
      top = Math.max(top, (centers[above] + center) / 2);
    }
    const below = neighbour(index, 1);
    if (below !== null) {
      bottom = Math.min(bottom, (center + centers[below]) / 2);
    }
    tops[index] = top;
    bottoms[index] = bottom;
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

export function tileLineRects(
  rects: Rect[] | null | undefined,
  linePitch = 0,
): Rect[] {
  return tileByLine(rects, linePitch).merged;
}
