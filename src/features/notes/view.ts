import { isPageAnchor, isPointAnchor, parseAnchor } from '../reader/reader/anchor';
import { t } from '@context/i18n';
import { shapeKindLabel, type Note } from './model';

export function noteName(note: Note, index: number): string {
  const title = note.title.trim();
  if (title) {
    return title.length > 80 ? `${title.slice(0, 80)}…` : title;
  }
  if (note.type === 'shape') {
    return shapeKindLabel(note.shape);
  }
  const content = (note.type === 'text' ? note.text : note.quote).trim();
  if (!content) {
    return t('app.note.name', { index: index + 1 });
  }
  return content.length > 80 ? `${content.slice(0, 80)}…` : content;
}

export function notePreview(note: Note): string {
  if (note.type === 'shape') {
    return '';
  }
  const content = (note.type === 'text' ? note.text : note.quote).trim();
  return content.length > 120 ? `${content.slice(0, 120)}…` : content;
}

export function notePlace(note: Note): string {
  if (note.page !== null) {
    return t('app.note.page', { page: note.page });
  }
  if (note.percent !== null) {
    return `${note.percent.toFixed(2)} %`;
  }
  return '';
}

export interface NoteListItem {
  note: Note;
  name: string;
  preview: string;
  place: string;
  createdAtMillis: number;
}

function fallbackLocation(note: Note): number {
  if (note.page !== null) {
    return note.page;
  }
  if (note.percent !== null) {
    return note.percent;
  }
  return Number.POSITIVE_INFINITY;
}

function byPosition(left: Note, right: Note): number {
  const a = parseAnchor(left.anchor);
  const b = parseAnchor(right.anchor);
  if (a && b) {
    if (isPageAnchor(a) && isPageAnchor(b)) {
      const leftPage = a.page ?? 0;
      const rightPage = b.page ?? 0;
      if (leftPage !== rightPage) {
        return leftPage - rightPage;
      }
    } else if (isPointAnchor(a) && isPointAnchor(b)) {
      if (a.chapter !== b.chapter) {
        return a.chapter - b.chapter;
      }
      const leftY = a.y ?? 0;
      const rightY = b.y ?? 0;
      if (leftY !== rightY) {
        return leftY - rightY;
      }
    } else if (isPageAnchor(a) || isPageAnchor(b) || isPointAnchor(a) || isPointAnchor(b)) {
      const difference = fallbackLocation(left) - fallbackLocation(right);
      if (difference !== 0) {
        return difference;
      }
    } else {
      if (a.chapter !== b.chapter) {
        return a.chapter - b.chapter;
      }
      if (a.start !== b.start) {
        return a.start - b.start;
      }
    }
  } else if (a || b) {
    return a ? -1 : 1;
  } else {
    const difference = fallbackLocation(left) - fallbackLocation(right);
    if (difference !== 0) {
      return difference;
    }
  }
  return left.createdAtMillis - right.createdAtMillis;
}

export function noteList(notes: Note[]): NoteListItem[] {
  return [...notes].sort(byPosition).map((note, index) => ({
    note,
    name: noteName(note, index),
    preview: notePreview(note),
    place: notePlace(note),
    createdAtMillis: note.createdAtMillis,
  }));
}
