export type DismissLayer = () => void;

const layers: DismissLayer[] = [];

export function pushDismissLayer(layer: DismissLayer): () => void {
  layers.push(layer);
  return () => {
    const index = layers.lastIndexOf(layer);
    if (index >= 0) {
      layers.splice(index, 1);
    }
  };
}

export function dismissTopLayer(): boolean {
  const layer = layers.pop();
  if (!layer) {
    return false;
  }
  layer();
  return true;
}

export function resetDismissLayers(): void {
  layers.length = 0;
}
