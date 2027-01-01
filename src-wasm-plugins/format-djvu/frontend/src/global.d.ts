declare global {
  interface Window {
    contextViewerFile: (path: string) => Uint8Array | null;
    contextViewerFiles: () => { path: string; mime: string }[];
    contextViewerUrl: (path: string) => string | null;
  }

  function contextViewerFile(path: string): Uint8Array | null;
  function contextViewerUrl(path: string): string | null;
}

export {};
