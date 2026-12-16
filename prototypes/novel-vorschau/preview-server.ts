/**
 * Lokaler Vorschau-Server der Visual Novel (läuft als Vite-Middleware, nur 127.0.0.1).
 * Er spielt die Rolle des späteren Servers: Skript, Würfel und Spielstände bleiben hier, der Browser erhält nur die
 * Spieleransicht (project). Skript und Bilder liegen im privaten Inhaltsordner auf dem PC, nicht im (öffentlichen) Repository.
 * Bilder werden vorher gegen die SHA256-Prüfsummen der Bildmanifeste des Inhaltsordners geprüft (novel.manifests, novel.extraAssets).
 * Spielstände: .local-test/novel-vorschau/<novel-id>/*.json (gitignoriert), getrennt von allen ChroniPlay-Daten.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { rollD10Pool } from '../../domain/w10.ts';
import { act, assetAllowed, heroCard, newSave, NovelError, project, reconcile, type NovelAction, type NovelSave } from '../../domain/novel/engine.ts';
import type { NovelDef } from '../../domain/novel/types.ts';

type AssetRow = { id: string; file: string; sha: string; status: 'ok' | 'fehlt' | 'abweichend' };
export type PreviewSource = { novel: NovelDef; contentDir: string | null; script: string | null; problem: string | null };

export function createPreview(root: string, src: PreviewSource) {
  const NOVEL = src.novel, assetDir = src.contentDir ?? '';
  const saveDir = path.join(root, '.local-test', 'novel-vorschau', NOVEL.id);
  mkdirSync(saveDir, { recursive: true });

  // Manifest lesen und jede Datei einmal prüfen. Abweichende oder fehlende Dateien werden nie ausgeliefert.
  const assets = new Map<string, AssetRow>();
  const manifests = assetDir ? (NOVEL.manifests ?? []).map(m => [m.file, m.base]) : [];
  for (const [file, base] of manifests) {
    const manifestFile = path.join(assetDir, file);
    if (!existsSync(manifestFile)) continue;
    const rows = readFileSync(manifestFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.split('\t').map(c => c.replace(/^"|"$/g, '')));
    const head = rows.shift() ?? [], iId = head.indexOf('ID'), iFile = head.indexOf('Datei'), iSha = head.indexOf('SHA256');
    for (const r of rows) {
      const f = path.join(assetDir, base, ...r[iFile].split('/')), sha = r[iSha].toLowerCase();
      let status: AssetRow['status'] = 'fehlt';
      if (existsSync(f)) status = createHash('sha256').update(readFileSync(f)).digest('hex') === sha ? 'ok' : 'abweichend';
      if (!assets.has(r[iId])) assets.set(r[iId], { id: r[iId], file: f, sha, status });
    }
  }
  for (const x of assetDir ? NOVEL.extraAssets ?? [] : []) { // Zusatzbilder außerhalb der Manifeste, ebenfalls nur mit Prüfsumme
    const f = path.resolve(assetDir, ...x.file.split('/'));
    const status: AssetRow['status'] = !existsSync(f) ? 'fehlt' : createHash('sha256').update(readFileSync(f)).digest('hex') === x.sha256.toLowerCase() ? 'ok' : 'abweichend';
    if (!assets.has(x.id)) assets.set(x.id, { id: x.id, file: f, sha: x.sha256, status });
  }
  const assetReport = { dir: assetDir || null, script: src.script, problem: src.problem, demo: NOVEL.id === 'demo', total: assets.size, ok: [...assets.values()].filter(a => a.status === 'ok').length,
    problems: [...assets.values()].filter(a => a.status !== 'ok').map(a => `${a.id}: ${a.status}`) };

  // Nur für Prüfläufe der Vorschau: feste Würfelaugen (z. B. NOVEL_TESTWUERFEL=1,2,3), sonst echter Zufall aus domain/w10.ts.
  const fixed = (process.env.NOVEL_TESTWUERFEL ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 10);
  const dice = fixed.length ? (n: number) => Array.from({ length: n }, (_, i) => fixed[i % fixed.length]) : rollD10Pool;
  if (fixed.length) console.warn('[novel-vorschau] PRÜFMODUS: feste Würfel', fixed.join(','));
  const savePath = (id: string) => { if (!/^[a-z0-9-]{8,64}$/.test(id)) throw new NovelError(400, 'Ungültiger Spielstand.'); return path.join(saveDir, id + '.json'); };
  const load = (id: string): NovelSave => { const p = savePath(id); if (!existsSync(p)) throw new NovelError(404, 'Spielstand nicht gefunden.'); return reconcile(NOVEL, JSON.parse(readFileSync(p, 'utf8')) as NovelSave).save; };
  const store = (s: NovelSave) => { const p = savePath(s.saveId), tmp = p + '.tmp'; writeFileSync(tmp, JSON.stringify(s, null, 1)); renameSync(tmp, p); };
  const list = () => readdirSync(saveDir).filter(f => f.endsWith('.json')).map(f => { try { return JSON.parse(readFileSync(path.join(saveDir, f), 'utf8')) as NovelSave; } catch { return null; } })
    .filter((s): s is NovelSave => !!s).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(s => { let scene: string; try { scene = project(NOVEL, s).scene; } catch { scene = 'Älterer Skriptstand, bitte neu beginnen'; } // Skript geändert: Adresse fehlt
      return { saveId: s.saveId, hero: NOVEL.heroes.find(h => h.id === s.heroId)?.name ?? 'Noch keine Heldin', scene, status: s.status, updatedAt: s.updatedAt, xp: s.xp }; });

  const json = (res: ServerResponse, status: number, body: unknown) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
  const readBody = (req: IncomingMessage) => new Promise<Record<string, unknown>>((resolve, reject) => {
    let raw = ''; req.on('data', c => { raw += c; if (raw.length > 20_000) reject(new NovelError(413, 'Zu groß.')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new NovelError(400, 'Ungültiges JSON.')); } });
  });

  return async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const url = new URL(req.url ?? '/', 'http://local');
    try {
      if (url.pathname === '/novel-api/state' && req.method === 'GET')
        return json(res, 200, { title: NOVEL.title, subtitle: NOVEL.subtitle ?? '', keyArt: NOVEL.keyArt ?? null, saves: list(), heroes: NOVEL.heroes.map(h => heroCard(NOVEL, h.id)), assets: assetReport });
      if (url.pathname === '/novel-api/new' && req.method === 'POST') { const s = newSave(NOVEL, randomUUID(), new Date().toISOString()); store(s); return json(res, 200, project(NOVEL, s)); }
      const m = url.pathname.match(/^\/novel-api\/save\/([a-z0-9-]+)(\/act)?$/);
      if (m && req.method === 'GET' && !m[2]) return json(res, 200, project(NOVEL, load(m[1])));
      if (m && req.method === 'POST' && m[2]) {
        const body = await readBody(req), action = body.action as NovelAction;
        if (!action || typeof action !== 'object' || typeof action.at !== 'string') throw new NovelError(400, 'Aktion fehlt.');
        const prev = load(m[1]), { save, changed } = act(NOVEL, prev, action, dice, new Date().toISOString());
        if (changed) store(save);
        return json(res, 200, { ...project(NOVEL, save), stale: !changed });
      }
      const a = url.pathname.match(/^\/novel-asset\/([a-z0-9-]+)$/);
      if (a && req.method === 'GET') {
        const row = assets.get(a[1]), saveId = url.searchParams.get('save');
        // Reveal-Bilder nur für einen Spielstand, der den Reveal-Schritt erreicht hat.
        const s = saveId && /^[a-z0-9-]{8,64}$/.test(saveId) && existsSync(savePath(saveId)) ? load(saveId) : null;
        if (!row || !assetAllowed(NOVEL, s, a[1])) { res.statusCode = 404; return res.end('Nicht verfügbar.'); }
        if (row.status !== 'ok') { res.statusCode = 409; return res.end(`Bild ${row.id}: ${row.status} (Prüfsumme).`); }
        res.setHeader('content-type', row.file.endsWith('.webp') ? 'image/webp' : row.file.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
        res.setHeader('cache-control', NOVEL.gatedAssets.includes(NOVEL.gateAlias?.[row.id] ?? row.id) ? 'no-store' : 'private, max-age=3600');
        return res.end(readFileSync(row.file));
      }
    } catch (e) {
      const err = e instanceof NovelError ? e : null;
      if (!err) console.error('[novel-vorschau]', e);
      return json(res, err?.status ?? 500, { error: err?.message ?? 'Interner Fehler in der Vorschau.' });
    }
    next();
  };
}
