import { defineConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const from = resolve(src, name);
    const to = resolve(dest, name);
    if (fs.statSync(from).isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup.html'),
        service_worker: resolve(__dirname, 'src/service_worker.js'),
        content_script: resolve(__dirname, 'src/content_script.js')
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'service_worker') return 'service_worker.js';
          if (chunkInfo.name === 'content_script') return 'content_script.js';
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  },
  plugins: [
    {
      name: 'focus-extension-bundle',
      closeBundle() {
        const dist = resolve(__dirname, 'dist');
        const popupSrc = resolve(dist, 'src/popup.html');
        const popupDest = resolve(dist, 'popup.html');
        if (fs.existsSync(popupSrc)) {
          let html = fs.readFileSync(popupSrc, 'utf8');
          html = html
            .replace(/src="\/assets\//g, 'src="assets/')
            .replace(/\.\.\/assets\//g, 'assets/')
            .replace(/\.\/assets\//g, 'assets/');
          fs.writeFileSync(popupDest, html);
          fs.rmSync(resolve(dist, 'src'), { recursive: true, force: true });
        }
        copyDir(resolve(__dirname, 'public'), dist);
        if (!fs.existsSync(resolve(dist, 'icons/icon48.png'))) {
          console.warn('[focus] Run: node scripts/generate-icons.js');
        }
      }
    }
  ]
});
