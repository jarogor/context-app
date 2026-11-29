#!/usr/bin/env node
// Сверка версий Tauri: npm-пакеты и Rust-крейты обязаны совпадать по minor.
//
// Tauri CLI отказывается запускать приложение при расхождении: `tauri dev`
// падает с «Found version mismatched Tauri packages», и запуск не происходит.
// Проверка здесь ловит это до сборки и говорит, что именно расходится, а не
// оставляет пользователя с непонятной ошибкой посреди запуска.
//
// Сверяются пары одного назначения: CLI, библиотека, плагины.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Корень проекта. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Minor-версия строки вида `2.12.7` или `^2.12`. */
function minorOf(version) {
  const match = /(\d+)\.(\d+)/.exec(String(version));
  return match ? `${match[1]}.${match[2]}` : null;
}

/** Версии npm-пакетов `@tauri-apps/*` из `package.json`. */
function npmVersions() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const versions = {};
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, value] of Object.entries(pkg[field] ?? {})) {
      if (name.startsWith('@tauri-apps/')) {
        versions[name] = { declared: value, minor: minorOf(value) };
      }
    }
  }
  return versions;
}

/** Версии Rust-крейтов Tauri из `Cargo.lock`. */
function crateVersions() {
  const lockPath = join(ROOT, 'src-tauri', 'Cargo.lock');
  if (!existsSync(lockPath)) {
    return {};
  }
  const versions = {};
  const text = readFileSync(lockPath, 'utf8');
  for (const block of text.split('[[package]]')) {
    const name = /^name = "(.+)"$/m.exec(block)?.[1];
    const version = /^version = "(.+)"$/m.exec(block)?.[1];
    if (name && version && (name === 'tauri' || name.startsWith('tauri-'))) {
      versions[name] = { resolved: version, minor: minorOf(version) };
    }
  }
  return versions;
}

/** Пары «npm-пакет ↔ Rust-крейт», которые обязаны совпадать по minor. */
const PAIRS = [
  { npm: '@tauri-apps/cli', crate: null, note: 'CLI (версия Rust-крейта tauri)' },
  { npm: '@tauri-apps/api', crate: 'tauri', note: 'библиотека' },
  { npm: '@tauri-apps/plugin-dialog', crate: 'tauri-plugin-dialog', note: 'диалоги' },
  { npm: '@tauri-apps/plugin-fs', crate: 'tauri-plugin-fs', note: 'файлы' },
];

/** Найденные расхождения. */
function problems() {
  const npm = npmVersions();
  const crates = crateVersions();
  const found = [];
  // CLI сверяется с Rust-крейтом `tauri`: CLI задаёт проверку при запуске.
  const cliMinor = npm['@tauri-apps/cli']?.minor;
  const tauriMinor = crates['tauri']?.minor;
  if (cliMinor && tauriMinor && cliMinor !== tauriMinor) {
    found.push(
      `@tauri-apps/cli ${cliMinor} не совпадает с крейтом tauri ${tauriMinor}: ` +
        '`tauri dev` не запустится',
    );
  }
  for (const pair of PAIRS) {
    if (!pair.crate) {
      continue;
    }
    const npmMinor = npm[pair.npm]?.minor;
    const crateMinor = crates[pair.crate]?.minor;
    if (npmMinor && crateMinor && npmMinor !== crateMinor) {
      found.push(
        `${pair.npm} ${npmMinor} не совпадает с ${pair.crate} ${crateMinor} (${pair.note})`,
      );
    }
  }
  return found;
}

const found = problems();
if (found.length > 0) {
  console.error('Версии Tauri расходятся:');
  for (const problem of found) {
    console.error(`  - ${problem}`);
  }
  console.error('Приведите package.json и src-tauri/Cargo.toml к одной minor-версии.');
  process.exit(1);
}
console.log('Версии Tauri согласованы.');
