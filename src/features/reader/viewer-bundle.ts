import type { ViewerFileContent } from './reader';
import { PROJECT_CHANNEL } from './project-protocol';

export const VIEWER_FILE_GLOBAL = 'contextViewerFile';
export const VIEWER_FILES_GLOBAL = 'contextViewerFiles';
export const VIEWER_URL_GLOBAL = 'contextViewerUrl';

function escapeInline(value: string): string {
  return value.replace(/<\/(script)/gi, '<\\/$1');
}

function prelude(files: ViewerFileContent[]): string {
  const payload = JSON.stringify(
    files.map((file) => ({ path: file.path, data: file.base64, mime: file.mime })),
  );
  return `(function () {
    var assets = ${payload};
    function decode(value) {
      var binary = atob(value);
      var bytes = new Uint8Array(binary.length);
      for (var index = 0; index < binary.length; index += 1) { bytes[index] = binary.charCodeAt(index); }
      return bytes;
    }
    window.${VIEWER_FILES_GLOBAL} = function () {
      return assets.map(function (asset) { return { path: asset.path, mime: asset.mime }; });
    };
    window.${VIEWER_FILE_GLOBAL} = function (path) {
      var key = String(path).replace(/^\\.\\//, '');
      for (var index = 0; index < assets.length; index += 1) {
        if (assets[index].path === key) { return decode(assets[index].data); }
      }
      return null;
    };
    var urls = Object.create(null);
    window.${VIEWER_URL_GLOBAL} = function (path) {
      var key = String(path).replace(/^\\.\\//, '');
      if (key in urls) { return urls[key]; }
      for (var index = 0; index < assets.length; index += 1) {
        if (assets[index].path !== key) { continue; }
        var type = assets[index].mime || 'application/octet-stream';
        urls[key] = URL.createObjectURL(new Blob([decode(assets[index].data)], { type: type }));
        return urls[key];
      }
      return null;
    };
  })();

  (function () {
    function postPress() {
      try {
        parent.postMessage({ channel: '${PROJECT_CHANNEL}', type: 'press' }, '*');
      } catch (error) {
      }
    }
    document.addEventListener('pointerdown', postPress, true);
  })();`;
}

export function buildViewerDocument(entry: string, files: ViewerFileContent[]): string {
  if (files.length === 0) {
    return entry;
  }
  const script = `<script data-context-viewer="1">${escapeInline(prelude(files))}</script>`;
  const head = /<head(\s[^>]*)?>/i.exec(entry);
  if (head) {
    const at = head.index + head[0].length;
    return `${entry.slice(0, at)}${script}${entry.slice(at)}`;
  }
  const body = /<body(\s[^>]*)?>/i.exec(entry);
  if (body) {
    const at = body.index + body[0].length;
    return `${entry.slice(0, at)}${script}${entry.slice(at)}`;
  }
  return `${script}${entry}`;
}
