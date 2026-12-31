# Единая точка входа для сборки и проверок «Текстуры».
#
# Артефакты плагинов генерируются из исходников в `src-wasm-plugins/` и в git
# не хранятся. Все команды, которым нужны плагины, сами собирают артефакты,
# поэтому «забыл пересобрать» невозможно: и dev-запуск, и проверки идут через
# этот файл.

SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help deps update plugins demo-plugins verify-updates artifacts check-artifacts dev dev-test build release run-release \
        check test test-rust e2e rust-check verify clean

help: ## Показать список команд
	@grep -hE '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

deps: ## Установить зависимости npm и инструменты сборки
	node scripts/ensure-deps.mjs
	rustup target add wasm32-unknown-unknown

update: ## Обновить зависимости npm и Rust до актуальных версий
	npm update --no-audit --no-fund
	cargo update --manifest-path src-tauri/Cargo.toml
	cargo update --manifest-path src-wasm-plugins/Cargo.toml
	cargo update --manifest-path src-wasm-sdk/Cargo.toml
	node scripts/ensure-deps.mjs

plugins: deps ## Собрать WASM-плагины и разложить артефакты в ресурсы
	bash scripts/build-wasm-plugins.sh

demo-plugins: deps ## Собрать демо-плагины для проверки обновлений в _tmp
	node scripts/build-demo-plugins.mjs

verify-updates: deps ## Проверить обновление ядра и демо-плагинов через локальный сервер
	$(MAKE) plugins
	node scripts/build-demo-plugins.mjs
	cargo run --manifest-path src-tauri/Cargo.toml --example verify-updates

artifacts: deps ## Разложить артефакты из уже собранных WASM (без Cargo)
	node scripts/plugin-artifacts.mjs build

check-artifacts: deps ## Проверить, что артефакты плагинов актуальны
	node scripts/plugin-artifacts.mjs check

dev: deps ## Запустить desktop-приложение (сборка плагинов — в beforeDevCommand)
	npm run check:tauri
	npm run tauri dev

dev-test: deps ## Поднять Vite с мок-мостом Tauri (для UI без десктопа)
	npm run dev:test

build: deps ## Полная сборка приложения
	npm run build

release: deps ## Release-сборка desktop-приложения (с плагинами)
	npm run tauri build

run-release: deps ## Собрать release без упаковки и запустить бинарь
	npm run tauri build -- --no-bundle
	./src-tauri/target/release/jarogor-texture

check: deps ## Проверки фронтенда: линтер, типы и форматирование
	npm run lint
	npm run check
	npm run check:ts

test: deps ## Модульные и компонентные тесты (Rust + фронтенд)
	cargo test --manifest-path src-tauri/Cargo.toml
	cargo test --manifest-path src-wasm-plugins/Cargo.toml
	cargo test --manifest-path src-wasm-sdk/Cargo.toml
	npm test

e2e: deps ## Браузерные тесты Playwright
	npm run test:e2e

rust-check: deps ## Clippy без предупреждений и проверка форматирования Rust
	cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
	cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
	cargo clippy --manifest-path src-wasm-plugins/Cargo.toml --target wasm32-unknown-unknown --all-targets -- -D warnings
	cargo fmt --manifest-path src-wasm-plugins/Cargo.toml --all -- --check
	cargo clippy --manifest-path src-wasm-sdk/Cargo.toml --all-targets -- -D warnings
	cargo clippy --manifest-path src-wasm-sdk/Cargo.toml --workspace --exclude sqlite-test-harness --target wasm32-unknown-unknown -- -D warnings
	cargo fmt --manifest-path src-wasm-sdk/Cargo.toml --all -- --check

verify: deps ## Полный набор проверок перед завершением задачи
	npm run check:tauri
	$(MAKE) plugins
	$(MAKE) check-artifacts
	$(MAKE) test
	$(MAKE) rust-check
	$(MAKE) check
	$(MAKE) e2e
	$(MAKE) build

clean: ## Удалить сгенерированные артефакты (ресурсы плагинов)
	rm -rf src-tauri/resources/plugins src-tauri/resources/base-plugins
