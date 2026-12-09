// Lokale Vorschau der Visual Novel „Die Jagd nach Lukas Weber“ (Intro + Kapitel 1). Kein Deploy, keine Datenbank.
// Start (im Repo): pnpm run preview:lukas-weber  →  http://127.0.0.1:5200
// Bilder: aus dem Übergabeordner auf dem PC (Umgebungsvariable LUKAS_NOVEL_ASSETS überschreibt den Pfad).
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import react from '@vitejs/plugin-react';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const config = {
  root: here, publicDir: path.join(root, 'public'),
  resolve: { alias: { '@': root } },
  plugins: [react(), {
    name: 'lukas-weber-preview-server',
    async configureServer(server) {
      const { createPreview } = await server.ssrLoadModule(path.join(here, 'preview-server.ts'));
      const handle = createPreview(root);
      server.middlewares.use((req, res, next) => { void handle(req, res, next); });
    },
  }],
  server: { host: '127.0.0.1', port: Number(process.env.LUKAS_NOVEL_PORT) || 5200, strictPort: true, fs: { allow: [root] } },
};
export default config;
