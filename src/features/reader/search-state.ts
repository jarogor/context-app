export interface SearchState {
  total: number;
  index: number | null;
  truncated: boolean;
}

export const EMPTY_SEARCH_STATE: SearchState = { total: 0, index: null, truncated: false };

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
}

export const DEFAULT_SEARCH_OPTIONS: SearchOptions = {
  caseSensitive: false,
  wholeWord: false,
};

export type SearchScope = 'book' | 'all';

export interface SearchPreviewPiece {
  text: string;
  match: boolean;
}

export type SearchPreview = SearchPreviewPiece[];

export interface SearchMatch {
  tabId: string;
  title: string;
  preview: SearchPreview;
  place: SearchPlace;
  index: number;
}

export interface SearchPlace {
  page: number | null;
  percent: number | null;
}

export const EMPTY_SEARCH_PLACE: SearchPlace = { page: null, percent: null };

export function stepSearchIndex(state: SearchState, delta: 1 | -1): number | null {
  if (state.total <= 0) {
    return null;
  }
  if (state.index === null) {
    return delta > 0 ? 0 : state.total - 1;
  }
  const next = state.index + delta;
  if (next < 0) {
    return state.total - 1;
  }
  if (next >= state.total) {
    return 0;
  }
  return next;
}

export function withSearchIndex(state: SearchState, index: number | null): SearchState {
  return { ...state, index: index === null ? null : Math.max(0, index) };
}

export function stepMatchIndex(total: number, index: number | null, delta: 1 | -1): number | null {
  if (total <= 0) {
    return null;
  }
  if (index === null) {
    return delta > 0 ? 0 : total - 1;
  }
  return (index + delta + total) % total;
}
