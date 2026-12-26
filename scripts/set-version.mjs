#!/usr/bin/env node
// Установка версии приложения из тега релиза.
//
// Тег — единственный источник версии: скрипт разбирает `vX.Y.Z` и проставляет
// версию во все места, откуда её читают сборка и индекс обновлений:
// `src-tauri/tauri.conf.json` (версия бинарника), `src-tauri/Cargo.toml` и
// `src-tauri/Cargo.lock`. Запускается release workflow до сборки.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Корень проекта. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Разбор аргументов командной строки. */
function parseArgs(argv) {
  let root = ROOT;
  let tag = '';
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--root') {
      index += 1;
      if (index >= argv.length) {
        throw new Error('не указан каталог после --root');
      }
      root = resolve(argv[index]);
    } else if (!tag) {
      tag = argv[index];
    }
  }
  if (!tag) {
    throw new Error('использование: node scripts/set-version.mjs <тег vX.Y.Z> [--root <каталог>]');
  }
  return { root, tag };
}

/** Нормализация тега в версию SemVer. */
function normalizeVersion(tag) {
  const match = /^v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(tag.trim());
  if (!match) {
    throw new Error(`тег должен быть версией вида vX.Y.Z: ${tag}`);
  }
  return match[1];
}

/** Запись версии в tauri.conf.json. */
function setTauriVersion(root, version) {
  const path = join(root, 'src-tauri', 'tauri.conf.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  config.version = version;
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
}

/** Запись версии пакета в Cargo.toml приложения. */
function setCargoVersion(root, version) {
  const path = join(root, 'src-tauri', 'Cargo.toml');
  const lines = readFileSync(path, 'utf8').split('\n');
  let inPackage = false;
  let updated = false;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (trimmed === '[package]') {
      inPackage = true;
      continue;
    }
    if (inPackage && trimmed.startsWith('[')) {
      break;
    }
    if (inPackage && /^version\s*=/.test(trimmed)) {
      lines[index] = `version = "${version}"`;
      updated = true;
      break;
    }
  }
  if (!updated) {
    throw new Error(`в ${path} не найден раздел [package] с version`);
  }
  writeFileSync(path, lines.join('\n'));
}

/** Запись версии корневого пакета приложения в Cargo.lock. */
function setCargoLockVersion(root, version) {
  const path = join(root, 'src-tauri', 'Cargo.lock');
  if (!existsSync(path)) {
    return;
  }
  const content = readFileSync(path, 'utf8');
  const pattern = /(\[\[package\]\]\nname = "context_app"\nversion = ")[^"]*(")/;
  if (!pattern.test(content)) {
    throw new Error(`в ${path} не найдена запись пакета context_app`);
  }
  writeFileSync(path, content.replace(pattern, `$1${version}$2`));
}

/** Точка входа. */
function main() {
  const { root, tag } = parseArgs(process.argv.slice(2));
  const version = normalizeVersion(tag);
  setTauriVersion(root, version);
  setCargoVersion(root, version);
  setCargoLockVersion(root, version);
  console.log(`версия приложения из тега ${tag}: ${version}`);
}

try {
  main();
} catch (error) {
  console.error(`Ошибка установки версии: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
