#!/usr/bin/env node
// Проверка соответствия установленных npm-зависимостей манифестам проекта.
//
// `npm install` запускается только когда менялись `package.json`, `package-lock.json`
// или манифесты workspace-пакетов, либо когда установка ещё не выполнялась.
// Отметка о последней установке хранится в `node_modules`.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Корень проекта. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Путь к отметке установки внутри `node_modules`. */
const STAMP = join(ROOT, 'node_modules', '.context-deps-stamp');

/** Раскрытие шаблона workspace-пакета (`packages/<имя>`, `.../<имя>/frontend`). */
function expandWorkspace(pattern) {
  const parts = pattern.split('/');
  let paths = [ROOT];
  for (const part of parts) {
    if (part === '*') {
      paths = paths.flatMap((base) => {
        if (!existsSync(base)) {
          return [];
        }
        return readdirSync(base, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => join(base, entry.name));
      });
    } else {
      paths = paths.map((base) => join(base, part));
    }
  }
  return paths
    .map((base) => join(base, 'package.json'))
    .filter((manifest) => existsSync(manifest));
}

/** Список файлов, от которых зависит установка зависимостей. */
function manifestFiles() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const workspaces = (pkg.workspaces ?? []).flatMap(expandWorkspace);
  return [
    join(ROOT, 'package.json'),
    join(ROOT, 'package-lock.json'),
    ...workspaces,
  ].filter((file) => existsSync(file));
}

/** Отпечаток манифестов проекта. */
function manifestsHash() {
  const hash = createHash('sha256');
  for (const file of manifestFiles().sort()) {
    hash.update(file.slice(ROOT.length));
    hash.update('\0');
    hash.update(readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}

/** Проверка, что все объявленные зависимости установлены в `node_modules`. */
function dependenciesInstalled() {
  for (const file of manifestFiles()) {
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    const names = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    for (const name of names) {
      if (!existsSync(join(ROOT, 'node_modules', ...name.split('/')))) {
        return false;
      }
    }
  }
  return true;
}

/** Установка зависимостей, если манифесты изменились. */
function ensureDeps() {
  const before = manifestsHash();
  if (
    existsSync(STAMP) &&
    readFileSync(STAMP, 'utf8').trim() === before &&
    dependenciesInstalled()
  ) {
    return;
  }
  const result = spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  writeFileSync(STAMP, `${manifestsHash()}\n`);
}

ensureDeps();
