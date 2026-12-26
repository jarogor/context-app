#!/usr/bin/env node
// Сборка демо-плагинов и тестовых store-индексов для проверки обновлений.
//
// Демо-плагины лежат отдельно от `src-wasm-plugins/` и в ресурсы приложения не
// попадают. Скрипт собирает WASM только их workspace, упаковывает пакеты
// версий «установленной» (`--previous`, по умолчанию 0.1.0) и текущей (из
// манифестов) и пишет два стора в `_tmp/demo-plugins`:
//   store-old/ — индекс и пакеты старой версии;
//   store-new/ — индекс и пакеты версии обновления.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

/** Корень проекта. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Каталог исходников демо-плагинов. */
const DEMO_DIR = join(ROOT, 'demo-plugins');
/** Каталог результатов во временной зоне разработки. */
const OUTPUT_DIR = join(ROOT, '_tmp', 'demo-plugins');

/** Значение параметра командной строки. */
function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index < 0 || index + 1 >= process.argv.length) {
    return fallback;
  }
  return process.argv[index + 1];
}

/** Список демо-плагинов по манифестам. */
function listPlugins() {
  const plugins = [];
  for (const entry of readdirSync(DEMO_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'target') {
      continue;
    }
    const directory = join(DEMO_DIR, entry.name);
    const manifestPath = join(directory, 'plugin-manifest.json');
    if (!existsSync(manifestPath)) {
      continue;
    }
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    plugins.push({ name: entry.name, directory, manifest });
  }
  plugins.sort((left, right) => left.name.localeCompare(right.name));
  return plugins;
}

/** Рекурсивный сбор файлов каталога относительно его корня. */
function collectFiles(directory, base = directory, acc = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, base, acc);
    } else if (entry.isFile()) {
      acc.push(full.slice(base.length + 1).replaceAll('\\', '/'));
    }
  }
  return acc;
}

/** Файлы пакета плагина с подменённой версией манифеста. */
function packageFiles(plugin, version) {
  const files = new Map();
  const manifest = { ...plugin.manifest, version };
  files.set('plugin-manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));
  if (plugin.manifest.module) {
    const wasm = join(
      DEMO_DIR,
      'target',
      'wasm32-unknown-unknown',
      'release',
      plugin.manifest.module,
    );
    if (!existsSync(wasm)) {
      throw new Error(`${plugin.name}: не найден собранный модуль ${wasm}`);
    }
    files.set(plugin.manifest.module, readFileSync(wasm));
  }
  if (plugin.manifest.viewer) {
    const viewerDirectory = dirname(plugin.manifest.viewer);
    for (const relative of collectFiles(join(plugin.directory, viewerDirectory))) {
      files.set(
        `${viewerDirectory}/${relative}`,
        readFileSync(join(plugin.directory, viewerDirectory, relative)),
      );
    }
  }
  return files;
}

/** Таблица CRC-32 для формата ZIP. */
const CRC_TABLE = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC_TABLE[index] = value >>> 0;
}

/** Контрольная сумма CRC-32. */
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Минимальный ZIP-архив из файлов пакета. */
function createZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  // Дата 1980-01-01 00:00:00: архив воспроизводим и не зависит от времени сборки.
  const dosTime = 0;
  const dosDate = 0x21;
  for (const [name, raw] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.from(raw);
    const compressed = deflateRawSync(data);
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBytes, compressed);

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(8, 10);
    header.writeUInt16LE(dosTime, 12);
    header.writeUInt16LE(dosDate, 14);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(compressed.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBytes);

    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuffer, end]);
}

/** Запись одного стора с пакетами указанной версии. */
function writeStore(directory, plugins, versionFor) {
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const packages = [];
  for (const plugin of plugins) {
    const version = versionFor(plugin);
    const archive = createZip(packageFiles(plugin, version));
    const location = `${plugin.manifest.name}-${version}.zip`;
    writeFileSync(join(directory, location), archive);
    packages.push({
      id: plugin.manifest.id,
      name: plugin.manifest.name,
      version,
      kind: plugin.manifest.kind,
      description: plugin.manifest.description,
      location,
      sha256: createHash('sha256').update(archive).digest('hex'),
    });
  }
  writeFileSync(join(directory, 'store-index.json'), `${JSON.stringify({ packages }, null, 2)}\n`);
  return packages;
}

/** Точка входа. */
function main() {
  const previous = option('--previous', '0.1.0');
  const plugins = listPlugins();
  if (plugins.length === 0) {
    throw new Error('в demo-plugins нет плагинов с plugin-manifest.json');
  }
  const latestVersion = plugins[0].manifest.version;
  if (!latestVersion || latestVersion === previous) {
    throw new Error('версия демо-обновления должна отличаться от --previous');
  }
  if (plugins.some((plugin) => plugin.manifest.version !== latestVersion)) {
    throw new Error('все демо-плагины одного тестового стора должны иметь одну версию');
  }

  const build = spawnSync(
    'cargo',
    [
      'build',
      '--manifest-path',
      join(DEMO_DIR, 'Cargo.toml'),
      '--release',
      '--target',
      'wasm32-unknown-unknown',
    ],
    { stdio: 'inherit' },
  );
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }

  rmSync(OUTPUT_DIR, { recursive: true, force: true });
  const oldPackages = writeStore(join(OUTPUT_DIR, 'store-old'), plugins, () => previous);
  const newPackages = writeStore(join(OUTPUT_DIR, 'store-new'), plugins, () => latestVersion);
  console.log(
    `демо-сторы собраны: ${OUTPUT_DIR} (${oldPackages.length} пакетов ${previous} → ${newPackages.length} пакетов ${latestVersion})`,
  );
}

try {
  main();
} catch (error) {
  console.error(`Ошибка сборки демо-плагинов: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
