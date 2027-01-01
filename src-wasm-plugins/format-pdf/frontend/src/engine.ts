import type { TextLayer as TextLayerClass } from 'pdfjs-dist';

export type PdfJsModule = typeof import('pdfjs-dist');

export type PdfDocument = import('pdfjs-dist').PDFDocumentProxy;

export type PdfPage = import('pdfjs-dist').PDFPageProxy;

export type PdfViewport = import('pdfjs-dist').PageViewport;

export type PdfTextLayer = TextLayerClass;

export type PdfTextContent = Awaited<ReturnType<PdfPage['getTextContent']>>;

let pdfjsLib: PdfJsModule | null = null;

export function engine(): PdfJsModule | null {
  return pdfjsLib;
}

export async function loadEngine(): Promise<PdfJsModule> {
  if (pdfjsLib) {
    return pdfjsLib;
  }
  const lib = (await import(/* @vite-ignore */ window.__contextPdfEngine)) as PdfJsModule;
  lib.GlobalWorkerOptions.workerSrc = window.__contextPdfWorker;
  pdfjsLib = lib;
  return lib;
}
