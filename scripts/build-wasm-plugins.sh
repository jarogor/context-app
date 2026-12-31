#!/usr/bin/env bash
# Сборка всех WASM-плагинов из project src-wasm-plugins/.
#
# Скрипт только собирает WASM-модули. Раскладку артефактов по ресурсам
# выполняет `scripts/plugin-artifacts.mjs` (единый источник — манифесты в
# исходниках плагинов), поэтому список плагинов здесь не дублируется.
#
# Плагины зависят от SDK каркаса (`src-wasm-sdk/`) путями: SDK — отдельный
# project, который Cargo собирает как path-зависимости плагинов, поэтому
# отдельная сборка SDK здесь не нужна.
#
# Требования: Rust с целью wasm32-unknown-unknown. Цель ставится автоматически,
# если её ещё нет в установленном toolchain.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! rustup target list --installed | grep -qx 'wasm32-unknown-unknown'; then
  rustup target add wasm32-unknown-unknown
fi

cd "$ROOT/src-wasm-plugins"
cargo build --release --target wasm32-unknown-unknown

cd "$ROOT"
# Модуль рисования плагина формата чтения — самостоятельный фронтенд-проект
# внутри каталога плагина: собирается в статические файлы `viewer/` до раскладки
# артефактов (они в git не хранятся).
npm run build -w format-pdf-viewer
npm run build -w format-djvu-viewer
npm run build -w format-epub-viewer
npm run build -w format-fb2-viewer

node scripts/plugin-artifacts.mjs build
