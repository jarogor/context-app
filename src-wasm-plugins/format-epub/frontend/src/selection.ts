
import {
  clearSelectionLayer,
  mergeLineBands,
  renderSelectionLayer,
  type SelectionBand,
  type SelectionStyle,
} from '@context/selection';

export { clearSelectionLayer, mergeLineBands };
export type { SelectionBand };

export function selectionStyleOf(tokens: {
  selection?: string;
  selectionEdge?: string;
  selectionEdgeWidth?: number;
}): SelectionStyle {
  return {
    fill: tokens.selection ?? 'rgba(96, 140, 180, 0.32)',
    edge: tokens.selectionEdge ?? 'rgba(60, 100, 145, 0.9)',
    edgeWidth: tokens.selectionEdgeWidth ?? 1,
  };
}

export function renderSelection(
  doc: Document | null,
  range: Range | null,
  style: SelectionStyle,
): void {
  renderSelectionLayer(doc, range, style);
}
