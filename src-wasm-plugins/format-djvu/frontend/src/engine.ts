import * as djvu from 'djvu-rs';
import type { WasmDocument, WasmPage, WasmPixmap, WasmRenderRequest } from 'djvu-rs';

import { normalizeSharedDictionaries } from './djvm';

export type DjVuDocument = WasmDocument;

export type DjVuPage = WasmPage;

export type DjVuPixmap = WasmPixmap;

export type DjVuRenderRequest = WasmRenderRequest;

export type DjVuModule = typeof djvu;

let engine: Promise<DjVuModule> | null = null;

export function loadEngine(): Promise<DjVuModule> {
  if (!engine) {
    engine = (async () => {
      const fileName = djvu.wasmSimd128Supported() ? 'djvu_simd128.wasm' : 'djvu_scalar.wasm';
      const bytes = contextViewerFile(fileName);
      if (!bytes) {
        throw new Error('не найден модуль движка DjVu: ' + fileName);
      }
      await djvu.default(bytes);
      return djvu;
    })().catch((error) => {
      engine = null;
      throw error;
    });
  }
  return engine;
}

export function openDocument(module: DjVuModule, bytes: Uint8Array): DjVuDocument {
  return module.WasmDocument.from_bytes(normalizeSharedDictionaries(bytes));
}

export function renderRequest(module: DjVuModule, dpi: number): DjVuRenderRequest {
  return new module.WasmRenderRequest(dpi);
}

export function newPixmap(module: DjVuModule): DjVuPixmap {
  return new module.WasmPixmap();
}
