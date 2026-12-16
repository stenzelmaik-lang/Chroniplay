// Lokale Vorschau der Visual-Novel-Engine. Kein Deploy, keine Datenbank.
// Start (im Repo): pnpm run preview:novel  →  http://127.0.0.1:5200
// Inhalt (Skript + Bilder) liegt privat, nicht im Repo:
//   NOVEL_DIR    = Inhaltsordner mit Bildern und Bildmanifesten
//   NOVEL_SCRIPT = Skriptmodul (Standard: <NOVEL_DIR>/20 Spielskript-Code/novel.ts, exportiert NOVEL)
// Ohne beides sucht die Vorschau unter Desktop\ChroniPlay Projekt\11 - Erzähltexte und Roman\*\20 Spielskript-Code\novel.ts.
// Findet sie nichts, läuft die neutrale Testgeschichte aus domain/novel/demo.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import react from '@vitejs/plugin-react';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const SCRIPT_DIR = '20 Spielskript-Code';

function findSource() {
  const explicit = process.env.NOVEL_SCRIPT || (process.env.NOVEL_DIR ? path.join(process.env.NOVEL_DIR, SCRIPT_DIR, 'novel.ts') : '');
  if (explicit) return { script: explicit, dir: process.env.NOVEL_DIR || path.resolve(path.dirname(explicit), '..') };
  const base = path.join(process.env.USERPROFILE || process.env.HOME || '', 'Desktop', 'ChroniPlay Projekt', '11 - Erzähltexte und Roman');
  if (!existsSync(base)) return null;
  for (const d of readdirSync(base)) { const s = path.join(base, d, SCRIPT_DIR, 'novel.ts'); if (existsSync(s)) return { script: s, dir: path.join(base, d) }; }
  return null;
}

const config = {
  root: here, publicDir: path.join(root, 'public'),
  resolve: { alias: { '@': root } },
  plugins: [react(), {
    name: 'novel-preview-server',
    async configureServer(server) {
      const { createPreview } = await server.ssrLoadModule(path.join(here, 'preview-server.ts'));
      const found = findSource();
      let src;
      try {
        if (!found || !existsSync(found.script)) throw new Error(found ? `Skript nicht gefunden: ${found.script}` : 'Kein privates Skript gefunden (NOVEL_DIR/NOVEL_SCRIPT).');
        const mod = await server.ssrLoadModule(found.script);
        if (!mod.NOVEL) throw new Error('Skriptmodul exportiert kein NOVEL.');
        src = { novel: mod.NOVEL, contentDir: found.dir, script: found.script, problem: null };
      } catch (e) {
        const { DEMO_NOVEL } = await server.ssrLoadModule(path.join(root, 'domain/novel/demo/demo-novel.ts'));
        src = { novel: DEMO_NOVEL, contentDir: null, script: null, problem: e.message };
        console.warn('[novel-vorschau] Neutrale Testgeschichte aktiv:', e.message);
      }
      const handle = createPreview(root, src);
      server.middlewares.use((req, res, next) => { void handle(req, res, next); });
    },
  }],
  server: { host: '127.0.0.1', port: Number(process.env.NOVEL_PORT) || 5200, strictPort: true, fs: { allow: [root] } },
};
export default config;
