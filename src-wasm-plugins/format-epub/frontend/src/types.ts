
export interface BookChapter {
  title?: string | null;
  html: string;
}

export interface BookContent {
  title: string;
  authors: string[];
  chapters: BookChapter[];
}

export interface Note {
  id: string;
  type: 'quote' | 'text' | 'shape';
  anchor: string;
  quote: string;
  color: string;
  page?: number | null;
  text?: string;
  shape?: string;
  geometry?: string;
}

