#!/usr/bin/env node
// Сборка индекса обновлений ядра `update-index.json` из пакетов релиза.
//
// Используется release workflow: в ассеты GitHub-релиза кладутся пакеты
// платформ и этот индекс; приложение читает его по адресу
// `/releases/latest/download/update-index.json`. Скрипт не привязан к способу
// сборки пакетов: ему достаточно каталога с готовыми файлами AppImage и NSIS.
//
// Использование:
//   node scripts/update-index.mjs --version v1.2.3 \
//     --artifacts <каталог с пакетами> --output update-index.json [--notes "..."]

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

/** Чтение значения параметра командной строки. */
function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index < 0 || index + 1 >= process.argv.length) {
    return fallback;
  }
  return process.argv[index + 1];
}

/** Рекурсивный сбор файлов каталога. */
function collectFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

/** Вид установки и платформа по имени пакета Tauri. */
function classify(fileName) {
  if (/\.AppImage$/i.test(fileName)) {
    return { platform: 'linux-x86_64', mode: 'appimage' };
  }
  if (/-setup\.exe$/i.test(fileName)) {
    return { platform: 'windows-x86_64', mode: 'installer' };
  }
  return null;
}

/** Хеш SHA-256 файла в hex. */
function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Нормализация версии: тег `v1.2.3` даёт `1.2.3`. */
function normalizeVersion(value) {
  const version = value.trim().replace(/^v/i, '');
  if (!version) {
    throw new Error('не указана версия выпуска (--version)');
  }
  return version;
}

/** Точка входа. */
function main() {
  const version = normalizeVersion(option('--version'));
  const artifacts = option('--artifacts');
  const output = option('--output');
  const notes = option('--notes');
  if (!artifacts || !output) {
    throw new Error(
      'использование: node scripts/update-index.mjs --version <версия> --artifacts <каталог> --output <файл>',
    );
  }
  const artifactsDir = resolve(artifacts);
  if (!statSync(artifactsDir).isDirectory()) {
    throw new Error(`каталог пакетов не является каталогом: ${artifactsDir}`);
  }

  const platforms = {};
  for (const path of collectFiles(artifactsDir)) {
    const name = basename(path);
    const kind = classify(name);
    if (!kind) {
      continue;
    }
    if (platforms[kind.platform]) {
      throw new Error(`для платформы ${kind.platform} найдено несколько пакетов`);
    }
    platforms[kind.platform] = {
      mode: kind.mode,
      location: name,
      sha256: sha256(path),
    };
  }
  if (Object.keys(platforms).length === 0) {
    throw new Error(`в каталоге ${artifactsDir} нет пакетов AppImage или NSIS`);
  }

  const index = {
    contract_version: 1,
    core: {
      version,
      notes,
      platforms,
    },
  };
  writeFileSync(resolve(output), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`индекс обновлений ${version} записан: ${resolve(output)}`);
}

try {
  main();
} catch (error) {
  console.error(`Ошибка индекса обновлений: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
