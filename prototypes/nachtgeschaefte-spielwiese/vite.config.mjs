// Spielwiese für die Nachtgeschäfte: echte Oberfläche + echte Quest-Engine im Browser, ohne Server und Datenbank.
// Start: pnpm exec vite --config prototypes/nachtgeschaefte-spielwiese/vite.config.mjs
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import react from '@vitejs/plugin-react';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const config = {
  root: here, publicDir: path.join(root, 'public'),
  resolve: { alias: { '@': root } },
  plugins: [react(), { name: 'mock-api', enforce: 'pre', resolveId(source, importer) {
    if (/\/api-client(\.ts)?$/.test(source) && importer && importer.includes('/modules/')) return path.join(here, 'mock-api.ts');
  } }],
  server: { host: '127.0.0.1', port: 5199, fs: { allow: [root] } },
};
export default config;
