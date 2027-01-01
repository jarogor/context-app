#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT/src-wasm-plugins"
cargo build --release --target wasm32-unknown-unknown

cd "$ROOT"
npm run build -w format-pdf-viewer
npm run build -w format-djvu-viewer
npm run build -w format-epub-viewer
npm run build -w format-fb2-viewer

node scripts/plugin-artifacts.mjs build
