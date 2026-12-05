import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri 1420 portunu bekler.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Rust derleme çıktısı (target/) izlenmemeli; aksi halde EBUSY hatası çıkar.
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: { target: 'chrome105' },
});
