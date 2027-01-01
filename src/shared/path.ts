export function lastSegment(path: string, options: { stripExt?: boolean } = {}): string {
  const segment = path.split(/[\\/]/).filter(Boolean).pop() ?? '';
  const result = options.stripExt ? segment.replace(/\.[^.]+$/, '') : segment;
  return result || path;
}
