#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index < 0 || index + 1 >= process.argv.length) {
    return fallback;
  }
  return process.argv[index + 1];
}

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

function classify(fileName) {
  if (/\.AppImage$/i.test(fileName)) {
    return { platform: 'linux-x86_64', mode: 'appimage' };
  }
  if (/-setup\.exe$/i.test(fileName)) {
    return { platform: 'windows-x86_64', mode: 'installer' };
  }
  return null;
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function readVersion() {
  const path = join(ROOT, 'src-tauri', 'tauri.conf.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  const version = String(config.version ?? '').trim();
  if (!version) {
    throw new Error(`в ${path} не указана версия приложения`);
  }
  return version;
}

function main() {
  const version = readVersion();
  const artifacts = option('--artifacts');
  const output = option('--output');
  const notes = option('--notes');
  if (!artifacts || !output) {
    throw new Error(
      'использование: node scripts/update-index.mjs --artifacts <каталог> --output <файл>',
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
