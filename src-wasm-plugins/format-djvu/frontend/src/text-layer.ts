
export interface TextZone {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function parseTextZones(json: string): TextZone[] {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) {
    return [];
  }
  const zones: TextZone[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const record = item as Record<string, unknown>;
    const text = typeof record.t === 'string' ? record.t : '';
    const x = Number(record.x);
    const y = Number(record.y);
    const w = Number(record.w);
    const h = Number(record.h);
    if (!text.trim() || ![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
      continue;
    }
    zones.push({ t: text, x, y, w, h });
  }
  return zones;
}

let contentRatio: number | null = null;

function fontContentRatio(): number {
  if (contentRatio !== null) {
    return contentRatio;
  }
  const probe = document.createElement('span');
  probe.textContent = 'Mgq';
  probe.style.position = 'absolute';
  probe.style.left = '-9999px';
  probe.style.top = '0';
  probe.style.fontSize = '100px';
  probe.style.lineHeight = 'normal';
  probe.style.whiteSpace = 'pre';
  document.body.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  contentRatio = height > 0 ? height / 100 : 1.2;
  return contentRatio;
}

export function buildTextLayer(
  json: string,
  ratio: number,
  page: { width: number; height: number },
): HTMLDivElement {
  const layer = document.createElement('div');
  layer.className = 'textLayer';
  layer.style.width = page.width + 'px';
  layer.style.height = page.height + 'px';
  const scale = ratio > 0 ? ratio : 1;
  const boxRatio = fontContentRatio();
  for (const zone of parseTextZones(json)) {
    const span = document.createElement('span');
    const height = zone.h / scale;
    span.textContent = zone.t + ' ';
    span.style.left = zone.x / scale + 'px';
    span.style.top = zone.y / scale + 'px';
    span.style.width = zone.w / scale + 'px';
    span.style.height = height + 'px';
    span.style.fontSize = Math.max(1, height / boxRatio) + 'px';
    span.style.lineHeight = height + 'px';
    layer.append(span);
  }
  return layer;
}

export function fitTextLayer(layer: HTMLElement): void {
  const spans = Array.from(layer.querySelectorAll<HTMLElement>('span'));
  const targets = spans.map((span) => Number.parseFloat(span.style.width));
  for (const span of spans) {
    span.style.width = 'auto';
  }
  const naturals = spans.map((span) => span.scrollWidth);
  for (let index = 0; index < spans.length; index += 1) {
    const target = targets[index];
    const natural = naturals[index];
    if (!(target > 0) || !(natural > 0)) {
      spans[index].style.width = (target > 0 ? target : natural) + 'px';
      continue;
    }
    spans[index].style.width = natural + 'px';
    spans[index].style.transformOrigin = '0 0';
    spans[index].style.transform = `scaleX(${target / natural})`;
  }
}

export function alignTextLayerToRaster(
  layer: HTMLElement,
  canvas: HTMLCanvasElement,
  dark = false,
): number {
  const width = canvas.width;
  const height = canvas.height;
  if (width <= 0 || height <= 0) {
    return 0;
  }
  const canvasRect = canvas.getBoundingClientRect();
  const layerRect = layer.getBoundingClientRect();
  const ratio = canvasRect.width > 0 ? width / canvasRect.width : 1;
  if (!(ratio > 0) || layerRect.width <= 0) {
    return 0;
  }
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    return 0;
  }
  if (!context) {
    return 0;
  }
  let pixels: Uint8ClampedArray;
  try {
    pixels = context.getImageData(0, 0, width, height).data;
  } catch {
    return 0;
  }
  const isInk = (x: number, y: number): boolean => {
    const index = (y * width + x) * 4;
    if (pixels[index + 3] < 128) {
      return false;
    }
    const luminance = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
    return dark ? luminance > 150 : luminance < 100;
  };
  const spans = Array.from(layer.querySelectorAll<HTMLElement>('span'))
    .map((span) => ({ span, rect: span.getBoundingClientRect() }))
    .filter((item) => item.rect.width >= 2 && item.rect.height >= 2);
  if (spans.length === 0) {
    return 0;
  }
  const boxRatio = fontContentRatio();
  const columns: number[] = [];
  const seenColumn = new Uint8Array(width);
  for (const item of spans) {
    const x0 = Math.max(0, Math.floor((item.rect.left - canvasRect.left) * ratio));
    const x1 = Math.min(width - 1, Math.ceil((item.rect.right - canvasRect.left) * ratio));
    for (let x = x0; x <= x1; x += 1) {
      if (seenColumn[x] === 0) {
        seenColumn[x] = 1;
        columns.push(x);
      }
    }
  }
  columns.sort((a, b) => a - b);
  const counts = new Int32Array(height);
  let peak = 0;
  for (const x of columns) {
    for (let y = 0; y < height; y += 1) {
      if (isInk(x, y)) {
        counts[y] += 1;
      }
    }
  }
  for (let y = 0; y < height; y += 1) {
    if (counts[y] > peak) {
      peak = counts[y];
    }
  }
  if (peak === 0) {
    return 0;
  }
  const floor = Math.max(1, Math.round(peak * 0.12));
  const rawRows: Array<{ top: number; bottom: number }> = [];
  let start = -1;
  for (let y = 0; y <= height; y += 1) {
    const on = y < height && counts[y] >= floor;
    if (on) {
      if (start < 0) {
        start = y;
      }
    } else if (start >= 0) {
      rawRows.push({ top: start, bottom: y - 1 });
      start = -1;
    }
  }
  const rawHeights = rawRows.map((row) => row.bottom - row.top + 1).sort((a, b) => a - b);
  const medianHeight = rawHeights[Math.floor(rawHeights.length / 2)] || 1;
  const rows = rawRows.filter((row) => row.bottom - row.top + 1 >= medianHeight * 0.5);
  if (rows.length === 0) {
    return 0;
  }
  const rowCenters = rows.map((row) => (row.top + row.bottom + 1) / 2);
  const steps: number[] = [];
  for (let index = 1; index < rowCenters.length; index += 1) {
    steps.push(rowCenters[index] - rowCenters[index - 1]);
  }
  steps.sort((a, b) => a - b);
  const pitch = steps.length > 0 ? steps[Math.floor(steps.length / 2)] : medianHeight;
  const centers: number[] = [];
  for (const item of spans) {
    const zoneCenter = (item.rect.top + item.rect.height / 2 - canvasRect.top) * ratio;
    let nearest = rowCenters[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const center of rowCenters) {
      const distance = Math.abs(center - zoneCenter);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = center;
      }
    }
    centers.push(nearest - zoneCenter);
  }
  centers.sort((a, b) => a - b);
  const shift = centers.length > 0 ? centers[Math.floor(centers.length / 2)] : 0;
  const boundedShift = Math.max(-pitch * 0.5, Math.min(pitch * 0.5, shift));
  interface PlacedWord {
    span: HTMLElement;
    rect: DOMRect;
    row: number;
    top: number;
    bottom: number;
    zoneLeft: number;
    zoneRight: number;
  }
  const placed: PlacedWord[] = [];
  for (const item of spans) {
    const rect = item.rect;
    const zoneCenter = (rect.top + rect.height / 2 - canvasRect.top) * ratio + boundedShift;
    let row = -1;
    let nearestDistance = Number.POSITIVE_INFINITY;
    if (rows.length > 0) {
      const candidates: number[] = [];
      let windowTop = Number.POSITIVE_INFINITY;
      let windowBottom = Number.NEGATIVE_INFINITY;
      for (let index = 0; index < rows.length; index += 1) {
        const rowCenter = (rows[index].top + rows[index].bottom + 1) / 2;
        const distance = Math.abs(rowCenter - zoneCenter);
        if (distance > pitch * 1.5) {
          continue;
        }
        candidates.push(index);
        windowTop = Math.min(windowTop, rows[index].top);
        windowBottom = Math.max(windowBottom, rows[index].bottom);
      }
      if (candidates.length > 0) {
        const x0 = Math.max(0, Math.floor((rect.left - canvasRect.left) * ratio));
        const x1 = Math.min(width - 1, Math.ceil((rect.right - canvasRect.left) * ratio));
        const from = Math.max(0, Math.floor(windowTop));
        const to = Math.min(height - 1, Math.ceil(windowBottom));
        const own = new Int32Array(Math.max(1, to - from + 1));
        for (let x = x0; x <= x1; x += 1) {
          for (let y = from; y <= to; y += 1) {
            if (isInk(x, y)) {
              own[y - from] += 1;
            }
          }
        }
        let ownPeak = 0;
        for (let index = 0; index < own.length; index += 1) {
          if (own[index] > ownPeak) {
            ownPeak = own[index];
          }
        }
        for (const index of candidates) {
          const distance = Math.abs((rows[index].top + rows[index].bottom + 1) / 2 - zoneCenter);
          let ink = 0;
          if (ownPeak > 0) {
            const lineFrom = Math.max(from, rows[index].top);
            const lineTo = Math.min(to, rows[index].bottom);
            for (let y = lineFrom; y <= lineTo; y += 1) {
              ink += own[y - from];
            }
          }
          if (ownPeak > 0 && ink < ownPeak * 0.15) {
            continue;
          }
          if (distance < nearestDistance) {
            nearestDistance = distance;
            row = index;
          }
        }
      }
    }
    let top = rect.top - canvasRect.top;
    let bottom = rect.bottom - canvasRect.top;
    const zoneTop = rect.top - canvasRect.top;
    const pitchCss = pitch > 0 ? pitch / ratio : 0;
    const limit = pitchCss > 0 ? pitchCss * 0.5 : (rect.height || 1) * 0.5;
    const rowTop = row >= 0 ? rows[row].top / ratio : Number.NaN;
    if (row >= 0 && nearestDistance <= pitch && Math.abs(rowTop - zoneTop) <= limit) {
      top = rows[row].top / ratio;
      bottom = (rows[row].bottom + 1) / ratio;
    } else {
      row = -1;
    }
    placed.push({
      span: item.span,
      rect,
      row,
      top,
      bottom,
      zoneLeft: (rect.left - canvasRect.left) * ratio,
      zoneRight: (rect.right - canvasRect.left) * ratio,
    });
  }
  const rowWords = new Map<number, PlacedWord[]>();
  for (const word of placed) {
    if (word.row < 0) {
      continue;
    }
    const bucket = rowWords.get(word.row) ?? [];
    bucket.push(word);
    rowWords.set(word.row, bucket);
  }
  for (const bucket of rowWords.values()) {
    bucket.sort((first, second) => first.zoneLeft - second.zoneLeft);
  }
  const segments = new Map<PlacedWord, { left: number; right: number }>();
  for (const bucket of rowWords.values()) {
    const sample = bucket[0];
    const y0 = Math.max(0, Math.floor(sample.top * ratio));
    const y1 = Math.min(height - 1, Math.ceil(sample.bottom * ratio));
    if (y1 <= y0) {
      continue;
    }
    const lineHeightPx = y1 - y0 + 1;
    const slack = Math.round(lineHeightPx * 4);
    let bandFrom = width - 1;
    let bandTo = 0;
    for (const word of bucket) {
      bandFrom = Math.min(bandFrom, Math.floor(word.zoneLeft));
      bandTo = Math.max(bandTo, Math.ceil(word.zoneRight));
    }
    const bandLeft = Math.max(0, bandFrom - slack);
    const bandRight = Math.min(width - 1, bandTo + slack);
    if (bandRight < bandLeft) {
      continue;
    }
    const columnInk = new Uint8Array(bandRight - bandLeft + 1);
    for (let x = bandLeft; x <= bandRight; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        if (isInk(x, y)) {
          columnInk[x - bandLeft] = 1;
          break;
        }
      }
    }
    const runs: Array<{ left: number; right: number }> = [];
    let runStart = -1;
    for (let index = 0; index <= columnInk.length; index += 1) {
      const ink = index < columnInk.length && columnInk[index] === 1;
      if (ink && runStart < 0) {
        runStart = index;
      }
      if (!ink && runStart >= 0) {
        runs.push({ left: runStart + bandLeft, right: index - 1 + bandLeft });
        runStart = -1;
      }
    }
    if (runs.length === 0) {
      continue;
    }
    if (bucket.length === 1) {
      const zone = bucket[0];
      const margin = Math.max(2, Math.round(lineHeightPx * 0.5));
      let firstInZone = -1;
      let lastInZone = -1;
      for (let index = 0; index < runs.length; index += 1) {
        const run = runs[index];
        if (run.right < zone.zoneLeft - margin) {
          continue;
        }
        if (run.left > zone.zoneRight + margin) {
          break;
        }
        if (firstInZone < 0) {
          firstInZone = index;
        }
        lastInZone = index;
      }
      const inkLeft = firstInZone >= 0 ? runs[firstInZone].left : zone.zoneLeft;
      const inkRight = lastInZone >= 0 ? runs[lastInZone].right : zone.zoneRight;
      const zoneWidth = zone.zoneRight - zone.zoneLeft;
      const covers = zoneWidth > 0 ? (inkRight - inkLeft + 1) / zoneWidth : 1;
      const words = (zone.span.textContent ?? '').trim().split(/\s+/).filter(Boolean);
      const stretched = words.length > 1 || covers < 0.6;
      let last = -1;
      if (stretched) {
        const gaps: Array<{ index: number; length: number }> = [];
        for (let index = 1; index < runs.length; index += 1) {
          gaps.push({ index, length: runs[index].left - runs[index - 1].right - 1 });
        }
        const lengths = gaps.map((gap) => gap.length).sort((a, b) => a - b);
        let split = -1;
        for (let index = 1; index < lengths.length; index += 1) {
          if (lengths[index] >= lengths[index - 1] * 1.8) {
            const at = lengths[index];
            const gap = gaps.find((item) => item.length === at);
            split = gap ? gap.index : -1;
          }
        }
        last = split > 0 ? split - 1 : runs.length - 1;
      } else if (lastInZone >= 0) {
        last = lastInZone;
      }
      let first = -1;
      for (let index = 0; index <= last; index += 1) {
        if (runs[index].right >= zone.zoneLeft - lineHeightPx) {
          first = index;
          break;
        }
      }
      if (first >= 0 && last >= first) {
        segments.set(zone, { left: runs[first].left, right: runs[last].right });
      }
      continue;
    }
    const shared = bucket.length > 1 && bucket.every(
      (word) => word.zoneLeft === bucket[0].zoneLeft && word.zoneRight === bucket[0].zoneRight,
    );
    if (shared && runs.length >= bucket.length) {
      const gaps: Array<{ index: number; length: number }> = [];
      for (let index = 1; index < runs.length; index += 1) {
        gaps.push({ index, length: runs[index].left - runs[index - 1].right - 1 });
      }
      const widest = gaps
        .slice()
        .sort((a, b) => b.length - a.length)
        .slice(0, bucket.length - 1)
        .sort((a, b) => a.index - b.index);
      const boundaries = widest.map((gap) => gap.index);
      for (let index = 0; index < bucket.length; index += 1) {
        const from = index === 0 ? 0 : boundaries[index - 1];
        const to = index === bucket.length - 1 ? runs.length - 1 : boundaries[index] - 1;
        if (to >= from) {
          segments.set(bucket[index], { left: runs[from].left, right: runs[to].right });
        }
      }
      continue;
    }
    const startsAt = new Array<number>(bucket.length).fill(-1);
    startsAt[0] = 0;
    let cursor = 0;
    for (let index = 1; index < bucket.length; index += 1) {
      const previous = bucket[index - 1];
      const current = bucket[index];
      const previousCenter = (previous.zoneLeft + previous.zoneRight) / 2;
      const currentCenter = (current.zoneLeft + current.zoneRight) / 2;
      const low = previousCenter + 1;
      const high = currentCenter - 1;
      let best = -1;
      let bestWidth = -1;
      let nearest = -1;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let run = cursor + 1; run < runs.length; run += 1) {
        const gapLeft = runs[run - 1].right;
        const gapRight = runs[run].left;
        if (gapLeft > high) {
          break;
        }
        const middle = (gapLeft + gapRight) / 2;
        if (middle < low) {
          nearest = run;
          nearestDistance = low - middle;
          continue;
        }
        if (middle > high) {
          if (nearest < 0) {
            nearest = run;
          }
          break;
        }
        const width = gapRight - gapLeft - 1;
        if (width > bestWidth) {
          bestWidth = width;
          best = run;
        }
        if (nearestDistance > middle - low) {
          nearest = run;
          nearestDistance = middle - low;
        }
      }
      const chosen = best > 0 ? best : nearest > 0 ? nearest : cursor + 1;
      startsAt[index] = Math.min(Math.max(chosen, cursor + 1), Math.max(0, runs.length - 1));
      cursor = startsAt[index];
    }
    for (let index = 0; index < bucket.length; index += 1) {
      const from = startsAt[index];
      if (from < 0) {
        continue;
      }
      let to: number;
      if (index < bucket.length - 1) {
        to = startsAt[index + 1] - 1;
      } else {
        const extra = Math.max(4, Math.round(lineHeightPx * 1.5));
        to = from;
        for (let run = from; run < runs.length; run += 1) {
          if (runs[run].left > bucket[index].zoneRight + extra) {
            break;
          }
          to = run;
        }
      }
      if (to < from) {
        continue;
      }
      segments.set(bucket[index], {
        left: runs[from].left,
        right: runs[to].right,
      });
    }
  }
  const fallbackRows: PlacedWord[][] = [];
  for (const word of placed) {
    if (segments.has(word)) {
      continue;
    }
    const center = (word.rect.top + word.rect.bottom) / 2;
    const row = fallbackRows.find((candidate) => {
      const first = candidate[0];
      const firstCenter = (first.rect.top + first.rect.bottom) / 2;
      const height = Math.min(first.rect.height, word.rect.height);
      return Math.abs(firstCenter - center) < height * 0.5;
    });
    if (row) {
      row.push(word);
    } else {
      fallbackRows.push([word]);
    }
  }
  const sharedRects = new Map<PlacedWord, { left: number; width: number }>();
  for (const row of fallbackRows) {
    row.sort((first, second) => first.zoneLeft - second.zoneLeft);
    const identical =
      row.length > 1 &&
      row.every(
        (word) =>
          word.zoneLeft === row[0].zoneLeft && word.zoneRight === row[0].zoneRight,
      );
    for (let index = 0; index < row.length; index += 1) {
      const word = row[index];
      if (identical) {
        const left = word.rect.left - canvasRect.left + (word.rect.width * index) / row.length;
        sharedRects.set(word, { left, width: word.rect.width / row.length });
        continue;
      }
      const center = (word.zoneLeft + word.zoneRight) / 2;
      const previous = row[index - 1];
      const next = row[index + 1];
      const previousCenter = previous
        ? (previous.zoneLeft + previous.zoneRight) / 2
        : null;
      const left =
        previousCenter === null
          ? word.rect.left - canvasRect.left
          : (previousCenter + center) / 2;
      const right = next
        ? center + ((next.zoneLeft + next.zoneRight) / 2 - center) / 2
        : word.rect.right - canvasRect.left;
      if (right - left >= 1) {
        sharedRects.set(word, { left, width: right - left });
      }
    }
  }
  const measured: Array<{
    span: HTMLElement;
    left: number;
    top: number;
    width: number;
    height: number;
  }> = [];
  for (const word of placed) {
    const segment = segments.get(word);
    const shared = sharedRects.get(word);
    const left = segment ? segment.left : -1;
    const right = segment ? segment.right : -1;
    measured.push({
      span: word.span,
      left:
        left >= 0 && right - left >= 1
          ? canvasRect.left - layerRect.left + left / ratio
          : shared
            ? shared.left
            : word.rect.left - layerRect.left,
      top: word.rect.top - layerRect.top + word.top - (word.rect.top - canvasRect.top),
      width:
        left >= 0 && right - left >= 1
          ? (right - left + 1) / ratio
          : shared
            ? shared.width
            : word.rect.width,
      height: word.bottom - word.top,
    });
  }
  if (measured.length === 0) {
    return 0;
  }
  for (const item of measured) {
    item.span.style.transform = 'none';
    item.span.style.width = 'auto';
    item.span.style.left = item.left + 'px';
    item.span.style.top = item.top + 'px';
    item.span.style.height = item.height + 'px';
    item.span.style.fontSize = Math.max(1, item.height / boxRatio) + 'px';
    item.span.style.lineHeight = item.height + 'px';
  }
  const naturals = measured.map((item) => item.span.scrollWidth);
  for (let index = 0; index < measured.length; index += 1) {
    const item = measured[index];
    const natural = naturals[index];
    if (natural > 0 && item.width > 0) {
      item.span.style.width = natural + 'px';
      item.span.style.transformOrigin = '0 0';
      item.span.style.transform = `scaleX(${item.width / natural})`;
    }
  }
  layer.dataset.linePitch = String(pitch / ratio);
  return measured.length;
}
