import { bzzDecode } from './bzz';

function ascii(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    out.push(text.charCodeAt(i));
  }
  return out;
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.length) {
    return false;
  }
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

interface Chunk {
  id: string;
  data: Uint8Array;
}

interface Component {
  offset: number;
  type: string;
  chunks: Chunk[];
}

interface DirectoryEntry {
  kind: number;
  id: Uint8Array;
}

function parseChunks(bytes: Uint8Array, start: number, end: number): Chunk[] {
  const chunks: Chunk[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (!/^[A-Za-z0-9]{4}$/.test(id)) {
      break;
    }
    const size = readU32(bytes, pos + 4);
    if (pos + 8 + size > end) {
      break;
    }
    chunks.push({ id, data: bytes.slice(pos + 8, pos + 8 + size) });
    pos += 8 + size;
    if (pos % 2 === 1) {
      pos += 1;
    }
  }
  return chunks;
}

function parseComponent(bytes: Uint8Array, offset: number): Component | null {
  if (!matchesAscii(bytes, offset, 'FORM') || offset + 12 > bytes.length) {
    return null;
  }
  const size = readU32(bytes, offset + 4);
  const end = offset + 8 + size;
  if (end > bytes.length) {
    return null;
  }
  const type = String.fromCharCode(
    bytes[offset + 8],
    bytes[offset + 9],
    bytes[offset + 10],
    bytes[offset + 11],
  );
  return { offset, type, chunks: parseChunks(bytes, offset + 12, end) };
}

function parseDirectory(nfiles: number, meta: Uint8Array): DirectoryEntry[] | null {
  let decoded: Uint8Array;
  try {
    decoded = bzzDecode(meta);
  } catch {
    return null;
  }
  const flagsStart = nfiles * 3;
  if (flagsStart + nfiles > decoded.length) {
    return null;
  }
  const entries: DirectoryEntry[] = [];
  let pos = flagsStart + nfiles;
  for (let index = 0; index < nfiles; index += 1) {
    const kind = decoded[flagsStart + index] & 0x3f;
    const idEnd = decoded.indexOf(0, pos);
    if (idEnd < 0) {
      return null;
    }
    const id = decoded.slice(pos, idEnd);
    pos = idEnd + 1;
    const flag = decoded[flagsStart + index];
    if ((flag & 0x80) !== 0) {
      const nameEnd = decoded.indexOf(0, pos);
      if (nameEnd < 0) {
        return null;
      }
      pos = nameEnd + 1;
    }
    if ((flag & 0x40) !== 0) {
      const titleEnd = decoded.indexOf(0, pos);
      if (titleEnd < 0) {
        return null;
      }
      pos = titleEnd + 1;
    }
    entries.push({ kind, id });
  }
  return entries;
}

function nameKey(name: Uint8Array): string {
  let end = name.length;
  while (end > 0 && (name[end - 1] === 0 || name[end - 1] === 0x20 || name[end - 1] === 0x09)) {
    end -= 1;
  }
  let out = '';
  for (let i = 0; i < end; i += 1) {
    out += name[i].toString(16).padStart(2, '0');
  }
  return out;
}

function decodeUtf8(name: Uint8Array): string | null {
  let end = name.length;
  while (end > 0 && (name[end - 1] === 0 || name[end - 1] === 0x20 || name[end - 1] === 0x09)) {
    end -= 1;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(name.subarray(0, end));
  } catch {
    return null;
  }
}

function buildChunk(id: string, data: Uint8Array): Uint8Array {
  const padded = data.length % 2 === 0;
  const out = new Uint8Array(8 + data.length + (padded ? 0 : 1));
  out.set(ascii(id), 0);
  out[4] = (data.length >>> 24) & 0xff;
  out[5] = (data.length >>> 16) & 0xff;
  out[6] = (data.length >>> 8) & 0xff;
  out[7] = data.length & 0xff;
  out.set(data, 8);
  return out;
}

function buildForm(type: string, chunks: Chunk[]): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array(ascii(type))];
  for (const chunk of chunks) {
    parts.push(buildChunk(chunk.id, chunk.data));
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(8 + total);
  out.set(ascii('FORM'), 0);
  out[4] = (total >>> 24) & 0xff;
  out[5] = (total >>> 16) & 0xff;
  out[6] = (total >>> 8) & 0xff;
  out[7] = total & 0xff;
  let offset = 8;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function dictionaryFor(
  chunks: Chunk[],
  dictionaries: Map<string, Uint8Array>,
  utf8Dictionaries: Map<string, Uint8Array>,
): Uint8Array | null {
  if (chunks.some((chunk) => chunk.id === 'Djbz')) {
    return null;
  }
  const includes = chunks.filter((chunk) => chunk.id === 'INCL');
  for (const chunk of includes) {
    const text = decodeUtf8(chunk.data);
    if (text !== null && utf8Dictionaries.has(text)) {
      return null;
    }
  }
  for (const chunk of includes) {
    const dict = dictionaries.get(nameKey(chunk.data));
    if (dict) {
      return dict;
    }
  }
  return null;
}

const MAX_DICTIONARY_BYTES = 64 * 1024 * 1024;

export function pageComponentNames(bytes: Uint8Array): string[] {
  if (
    !matchesAscii(bytes, 0, 'AT&T') ||
    !matchesAscii(bytes, 4, 'FORM') ||
    !matchesAscii(bytes, 12, 'DJVM') ||
    !matchesAscii(bytes, 16, 'DIRM')
  ) {
    return [];
  }
  const dirSize = readU32(bytes, 20);
  const dirStart = 24;
  const flags = bytes[dirStart];
  if ((flags & 0x80) === 0) {
    return [];
  }
  const nfiles = (bytes[dirStart + 1] << 8) | bytes[dirStart + 2];
  const dirEnd = dirStart + dirSize;
  if (dirEnd > bytes.length || nfiles === 0) {
    return [];
  }
  const entries = parseDirectory(nfiles, bytes.slice(dirStart + 3 + nfiles * 4, dirEnd));
  if (!entries) {
    return [];
  }
  const names: string[] = [];
  for (const entry of entries) {
    if (entry.kind !== 1) {
      continue;
    }
    names.push(entryName(entry.id));
  }
  return names;
}

function entryName(id: Uint8Array): string {
  const text = decodeUtf8(id);
  if (text !== null) {
    return text.trim();
  }
  return Array.from(id)
    .map((byte) => String.fromCharCode(byte))
    .join('')
    .replace(/\0+$/, '')
    .trim();
}

export function normalizeSharedDictionaries(bytes: Uint8Array): Uint8Array {
  if (
    !matchesAscii(bytes, 0, 'AT&T') ||
    !matchesAscii(bytes, 4, 'FORM') ||
    !matchesAscii(bytes, 12, 'DJVM') ||
    !matchesAscii(bytes, 16, 'DIRM')
  ) {
    return bytes;
  }
  const dirSize = readU32(bytes, 20);
  const dirStart = 24;
  const flags = bytes[dirStart];
  if ((flags & 0x80) === 0) {
    return bytes;
  }
  const nfiles = (bytes[dirStart + 1] << 8) | bytes[dirStart + 2];
  const dirEnd = dirStart + dirSize;
  if (dirEnd > bytes.length || nfiles === 0) {
    return bytes;
  }
  const offsets: number[] = [];
  for (let index = 0; index < nfiles; index += 1) {
    offsets.push(readU32(bytes, dirStart + 3 + index * 4));
  }
  const metadata = bytes.slice(dirStart + 3 + nfiles * 4, dirEnd);
  const entries = parseDirectory(nfiles, metadata);
  if (!entries) {
    return bytes;
  }
  const components: Component[] = [];
  for (let index = 0; index < nfiles; index += 1) {
    const component = parseComponent(bytes, offsets[index]);
    if (!component) {
      return bytes;
    }
    components.push(component);
  }
  const dictionaries = new Map<string, Uint8Array>();
  const utf8Dictionaries = new Map<string, Uint8Array>();
  for (let index = 0; index < nfiles; index += 1) {
    const entry = entries[index];
    if (entry.kind === 1 || entry.kind === 2) {
      continue;
    }
    const djbz = components[index].chunks.find((chunk) => chunk.id === 'Djbz');
    if (djbz) {
      dictionaries.set(nameKey(entry.id), djbz.data);
      const text = decodeUtf8(entry.id);
      if (text !== null) {
        utf8Dictionaries.set(text, djbz.data);
      }
    }
  }
  if (dictionaries.size === 0) {
    return bytes;
  }
  const replacements = new Map<number, Uint8Array>();
  let copied = 0;
  for (let index = 0; index < nfiles; index += 1) {
    if (entries[index].kind !== 1 || components[index].type !== 'DJVU') {
      continue;
    }
    const dictionary = dictionaryFor(components[index].chunks, dictionaries, utf8Dictionaries);
    if (!dictionary) {
      continue;
    }
    copied += dictionary.length;
    if (copied > MAX_DICTIONARY_BYTES) {
      return bytes;
    }
    const chunks = [...components[index].chunks, { id: 'Djbz', data: dictionary }];
    replacements.set(components[index].offset, buildForm('DJVU', chunks));
  }
  if (replacements.size === 0) {
    return bytes;
  }
  const formEnd = 12 + readU32(bytes, 8);
  const body: Uint8Array[] = [];
  const newOffsets = new Map<number, number>();
  let pos = dirEnd;
  if (pos % 2 === 1) {
    pos += 1;
  }
  let cursor = 16 + 8 + dirSize;
  if (cursor % 2 === 1) {
    cursor += 1;
  }
  while (pos + 8 <= formEnd) {
    const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (!/^[A-Za-z0-9]{4}$/.test(id)) {
      break;
    }
    const size = readU32(bytes, pos + 4);
    const chunkEnd = pos + 8 + size;
    if (chunkEnd > bytes.length) {
      return bytes;
    }
    const replacement = id === 'FORM' ? replacements.get(pos) : undefined;
    const chunkBytes = replacement ?? bytes.slice(pos, chunkEnd + (chunkEnd % 2));
    if (id === 'FORM') {
      newOffsets.set(pos, cursor);
    }
    body.push(chunkBytes);
    cursor += chunkBytes.length;
    if (cursor % 2 === 1) {
      cursor += 1;
    }
    pos = chunkEnd;
    if (pos % 2 === 1) {
      pos += 1;
    }
  }
  if (newOffsets.size !== nfiles) {
    return bytes;
  }
  const dirData = bytes.slice(dirStart, dirEnd).slice();
  for (let index = 0; index < nfiles; index += 1) {
    const offset = newOffsets.get(offsets[index]);
    if (offset === undefined) {
      return bytes;
    }
    const at = 3 + index * 4;
    dirData[at] = (offset >>> 24) & 0xff;
    dirData[at + 1] = (offset >>> 16) & 0xff;
    dirData[at + 2] = (offset >>> 8) & 0xff;
    dirData[at + 3] = offset & 0xff;
  }
  const dirmChunk = buildChunk('DIRM', dirData);
  const payload = concat([new Uint8Array(ascii('DJVM')), dirmChunk, ...body]);
  const formSize = payload.length;
  const form = new Uint8Array(8 + payload.length);
  form.set(ascii('FORM'), 0);
  form[4] = (formSize >>> 24) & 0xff;
  form[5] = (formSize >>> 16) & 0xff;
  form[6] = (formSize >>> 8) & 0xff;
  form[7] = formSize & 0xff;
  form.set(payload, 8);
  return concat([new Uint8Array(ascii('AT&T')), form]);
}
