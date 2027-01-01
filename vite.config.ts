import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), svelte()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/target/**', '**/dev_data', '**/dev_data/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  optimizeDeps: {
    exclude: ['@context/ui', '@context/ui-schema', '@context/testing'],
  },
  build: {
    target: 'es2021',
  },
});
