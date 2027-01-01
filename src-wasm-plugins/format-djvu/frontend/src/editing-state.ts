import type { NoteAnchor, NoteType, ShapeGeometry, ViewerNote } from './types';

export interface MoveDrag {
  note: ViewerNote;
  anchor: NoteAnchor;
  geometry: ShapeGeometry | null;
  startX?: number;
  startY?: number;
  width?: number;
  height?: number;
  pointerId?: number;
  draftAnchor?: NoteAnchor;
  draftGeometry?: string;
}

export interface ResizeDrag {
  note: ViewerNote;
  anchor: NoteAnchor;
  edge: 'start' | 'end';
  pageEl?: HTMLElement;
  startCaret?: import('./types').Caret;
  endCaret?: import('./types').Caret;
  draft?: import('./types').Rect[];
  draftQuote?: string;
  pointerId?: number;
}

export interface ShapeDrag {
  pageEl: HTMLElement;
  start: { x: number; y: number };
  current: { x: number; y: number };
  preview: HTMLElement;
  pointerId: number;
}

export interface EditingMode {
  noteId: string;
  mode: 'move' | 'resize';
}

export interface NoteMenuState {
  noteId: string;
  noteType: NoteType;
}

export interface EditorState {
  moveDrag: MoveDrag | null;
  resizeDrag: ResizeDrag | null;
  shapeDrag: ShapeDrag | null;
  editing: EditingMode | null;
  noteMenu: NoteMenuState | null;
  moveGuide: HTMLElement | null;
  clickSuppress: boolean;
}

export const editor: EditorState = {
  moveDrag: null,
  resizeDrag: null,
  shapeDrag: null,
  editing: null,
  noteMenu: null,
  moveGuide: null,
  clickSuppress: false,
};
