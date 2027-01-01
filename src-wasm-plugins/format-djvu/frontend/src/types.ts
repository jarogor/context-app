
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type NoteType = 'quote' | 'text' | 'shape';

export type ShapeKind = 'line' | 'rectangle' | 'ellipse';

export type ToolKind = 'quote' | 'text' | 'shape';

export interface ViewerTool {
  type: ToolKind;
  shape: ShapeKind;
  color: string;
}

export interface ViewerNote {
  id: string;
  type?: NoteType;
  anchor?: string;
  quote?: string;
  color?: string;
  page?: number;
  text?: string;
  shape?: ShapeKind;
  geometry?: string;
}

export interface NoteAnchor {
  v: number;
  kind: 'page' | 'point';
  chapter: number;
  start: number;
  end: number;
  quote: string;
  percent: number;
  page: number;
  x?: number;
  y?: number;
  rects?: Rect[];
}

export interface ShapeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface PageColors {
  paper: Rgb;
  ink: Rgb;
  paperCss: string;
  inkCss: string;
}

export interface Caret {
  node: Node;
  offset: number;
  layer: Element;
}

export interface ViewerBookmark {
  title: string;
  page: number | null;
  name: string | null;
  children: ViewerBookmark[];
}
