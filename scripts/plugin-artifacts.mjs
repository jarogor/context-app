#!/usr/bin/env node

import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = join(ROOT, 'src-wasm-plugins');
const PLUGINS_DIR_NAME = 'plugins';
const PLUGINS_DIR = join(ROOT, 'src-tauri', 'resources', PLUGINS_DIR_NAME);
const BASE_PLUGINS_DIR = join(ROOT, 'src-tauri', 'resources', 'base-plugins');
const HASH_FILE = '.bundle.sha256';
const ASSETS_FILE = 'bundle-assets.json';

function targetDir(manifest, name) {
  return join(manifest.level === 'framework' ? BASE_PLUGINS_DIR : PLUGINS_DIR, name);
}

function listPlugins() {
  const entries = readdirSync(PROJECT, { withFileTypes: true });
  const plugins = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const dir = join(PROJECT, entry.name);
    const manifestPath = join(dir, 'plugin-manifest.json');
    if (!existsSync(manifestPath)) {
      continue;
    }
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    plugins.push({ name: entry.name, dir, manifest, manifestPath });
  }
  return plugins;
}

function wasmFileName(plugin) {
  const cargo = readFileSync(join(plugin.dir, 'Cargo.toml'), 'utf8');
  const match = cargo.match(/^name\s*=\s*"([^"]+)"/m);
  if (!match) {
    throw new Error(`${plugin.name}: в Cargo.toml не найдено имя крейта`);
  }
  const module = plugin.manifest.module;
  if (!module) {
    throw new Error(`${plugin.name}: в манифесте не указан module`);
  }
  return module;
}

function assetsOf(plugin) {
  const path = join(plugin.dir, ASSETS_FILE);
  if (!existsSync(path)) {
    return null;
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  return Array.isArray(parsed.assets) ? parsed.assets : [];
}

function excludesOf(plugin) {
  const path = join(plugin.dir, ASSETS_FILE);
  if (!existsSync(path)) {
    return [];
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed.exclude)) {
    return [];
  }
  return parsed.exclude.map((value) => String(value).replaceAll('\\', '/').replace(/\/+$/, ''));
}

function isExcluded(relative, excludes) {
  for (const exclude of excludes) {
    if (relative === exclude || relative.startsWith(`${exclude}/`)) {
      return true;
    }
  }
  return false;
}

function collectFiles(dir, base = dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, base, acc);
    } else if (entry.isFile()) {
      acc.push(full.slice(base.length + 1));
    }
  }
  return acc;
}

function expectedFiles(plugin) {
  const files = new Map();
  const manifest = readFileSync(plugin.manifestPath);
  files.set('plugin-manifest.json', manifest);
  if (plugin.manifest.module) {
    const wasmPath = join(
      PROJECT,
      'target',
      'wasm32-unknown-unknown',
      'release',
      wasmFileName(plugin),
    );
    if (!existsSync(wasmPath)) {
      throw new Error(
        `${plugin.name}: не найден собранный модуль ${wasmPath};` +
          ' сначала выполните сборку WASM-плагинов',
      );
    }
    files.set(plugin.manifest.module, readFileSync(wasmPath));
  } else {
    const excludes = excludesOf(plugin);
    for (const relative of collectFiles(plugin.dir)) {
      const normalized = relative.replaceAll('\\', '/');
      if (normalized === ASSETS_FILE || isExcluded(normalized, excludes)) {
        continue;
      }
      files.set(normalized, readFileSync(join(plugin.dir, relative)));
    }
  }
  if (plugin.manifest.module && plugin.manifest.viewer) {
    const viewerDir = join(plugin.dir, 'viewer');
    if (existsSync(viewerDir)) {
      for (const relative of collectFiles(viewerDir, plugin.dir)) {
        files.set(relative.replaceAll('\\', '/'), readFileSync(join(plugin.dir, relative)));
      }
    }
  }
  const assets = assetsOf(plugin);
  if (assets) {
    for (const asset of assets) {
      const from = join(ROOT, asset.from);
      if (!existsSync(from)) {
        throw new Error(`${plugin.name}: не найден внешний ассет ${asset.from}`);
      }
      files.set(asset.to, readFileSync(from));
    }
  }
  return files;
}

function hashFiles(files) {
  const hash = createHash('sha256');
  for (const [relative, data] of [...files.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    hash.update(relative);
    hash.update('\0');
    hash.update(data);
    hash.update('\0');
  }
  return hash.digest('hex');
}

function deploy(plugin) {
  const files = expectedFiles(plugin);
  const outDir = targetDir(plugin.manifest, plugin.name);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const [relative, data] of files) {
    const path = join(outDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  }
  writeFileSync(join(outDir, HASH_FILE), `${hashFiles(files)}\n`);
  console.log(`собран плагин: ${outDir}`);
}

function deployedFiles(outDir) {
  if (!existsSync(outDir)) {
    return null;
  }
  const files = new Map();
  for (const relative of collectFiles(outDir)) {
    const normalized = relative.replaceAll('\\', '/');
    if (normalized === HASH_FILE) {
      continue;
    }
    files.set(normalized, readFileSync(join(outDir, relative)));
  }
  return files;
}

function check(plugin) {
  const expected = expectedFiles(plugin);
  const outDir = targetDir(plugin.manifest, plugin.name);
  const actual = deployedFiles(outDir);
  if (!actual) {
    return [`${plugin.name}: ресурсы не собраны (${outDir})`];
  }
  const problems = [];
  for (const [relative, data] of expected) {
    const found = actual.get(relative);
    if (!found) {
      problems.push(`${relative}: отсутствует`);
    } else if (!found.equals(data)) {
      problems.push(`${relative}: отличается от исходника`);
    }
  }
  for (const relative of actual.keys()) {
    if (!expected.has(relative)) {
      problems.push(`${relative}: лишний файл`);
    }
  }
  const hashPath = join(outDir, HASH_FILE);
  const expectedHash = `${hashFiles(expected)}\n`;
  if (!existsSync(hashPath)) {
    problems.push(`${HASH_FILE}: отсутствует`);
  } else if (readFileSync(hashPath, 'utf8') !== expectedHash) {
    problems.push(`${HASH_FILE}: устарел`);
  }
  problems.push(...checkMirrors(plugin));
  return problems;
}

function checkMirrors(plugin) {
  const expected = expectedFiles(plugin);
  const problems = [];
  for (const buildDir of buildOutputDirs(plugin.manifest.level)) {
    const destination = join(buildDir, plugin.name);
    const deployed = deployedFiles(destination);
    if (!deployed) {
      problems.push(`${destination}: копия плагина отсутствует`);
      continue;
    }
    for (const [relative, data] of expected) {
      const found = deployed.get(relative);
      if (!found) {
        problems.push(`${destination}/${relative}: отсутствует`);
      } else if (!found.equals(data)) {
        problems.push(`${destination}/${relative}: устарел`);
      }
    }
  }
  return problems;
}

function buildOutputDirs(level) {
  const target = join(ROOT, 'src-tauri', 'target');
  const dirs = [];
  for (const profile of ['debug', 'release']) {
    const dir = join(target, profile, targetDirName(level));
    if (existsSync(join(target, profile))) {
      dirs.push(dir);
    }
  }
  return dirs;
}

function targetDirName(level) {
  return level === 'framework' ? 'base-plugins' : PLUGINS_DIR_NAME;
}

function deploymentDirs() {
  const dirs = [
    { path: PLUGINS_DIR, level: 'application' },
    { path: BASE_PLUGINS_DIR, level: 'framework' },
  ];
  for (const level of ['framework', 'application']) {
    for (const path of buildOutputDirs(level)) {
      dirs.push({ path, level });
    }
  }
  return dirs;
}

function removeStale(plugins) {
  const levels = new Map(plugins.map((plugin) => [plugin.name, plugin.manifest.level]));
  for (const { path: dir, level } of deploymentDirs()) {
    if (!existsSync(dir)) {
      continue;
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const location = join(dir, entry.name);
      if (!existsSync(join(location, 'plugin-manifest.json'))) {
        continue;
      }
      if (levels.get(entry.name) === level) {
        continue;
      }
      rmSync(location, { recursive: true, force: true });
      console.log(`удалён устаревший плагин: ${location}`);
    }
  }
}

function checkStale(plugins) {
  const levels = new Map(plugins.map((plugin) => [plugin.name, plugin.manifest.level]));
  const problems = [];
  for (const { path: dir, level } of deploymentDirs()) {
    if (!existsSync(dir)) {
      continue;
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const location = join(dir, entry.name);
      if (!existsSync(join(location, 'plugin-manifest.json'))) {
        continue;
      }
      const pluginLevel = levels.get(entry.name);
      if (pluginLevel === undefined) {
        problems.push(`${location}: плагин удалён из исходников, но остался развёрнутым`);
      } else if (pluginLevel !== level) {
        problems.push(`${location}: плагин уровня ${pluginLevel} развёрнут в чужом каталоге`);
      }
    }
  }
  return problems;
}

function mirrorToBuild(plugin, outDir) {
  for (const buildDir of buildOutputDirs(plugin.manifest.level)) {
    const destination = join(buildDir, plugin.name);
    rmSync(destination, { recursive: true, force: true });
    mkdirSync(destination, { recursive: true });
    for (const relative of collectFiles(outDir)) {
      if (relative === HASH_FILE) {
        continue;
      }
      const target = join(destination, relative);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(outDir, relative), target);
    }
  }
}

function main() {
  const command = process.argv[2];
  const plugins = listPlugins();
  if (command === 'build') {
    removeStale(plugins);
    for (const plugin of plugins) {
      deploy(plugin);
      mirrorToBuild(plugin, targetDir(plugin.manifest, plugin.name));
    }
    return;
  }
  if (command === 'check') {
    const problems = [];
    for (const plugin of plugins) {
      problems.push(...check(plugin));
    }
    problems.push(...checkStale(plugins));
    if (problems.length > 0) {
      console.error('Артефакты плагинов устарели:');
      for (const problem of problems) {
        console.error(`  - ${problem}`);
      }
      console.error('Выполните `make plugins` и повторите.');
      process.exit(1);
    }
    console.log(`Артефакты плагинов актуальны (${plugins.length} шт.).`);
    return;
  }
  console.error('Использование: node scripts/plugin-artifacts.mjs build|check');
  process.exit(2);
}

main();
