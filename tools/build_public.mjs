// node tools/build_public.mjs  ->  _public/  (static showcase for Cloudflare Pages)
// The hosted arcade is the cabinet itself: catalog, screenshots, scorecards. Games stay on this PC unless their catalog
// entry has a public `url` (then PLAY opens it). Local folder paths, bay ports and machine details never leave the PC.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = path.join(root, '_public');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const copy = (src, dst) => {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (/\.bak-|\.bak$/.test(e.name)) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copy(s, d); } else fs.copyFileSync(s, d);
  }
};
copy(path.join(root, 'web'), out);
const cat = JSON.parse(fs.readFileSync(path.join(root, 'games.json'), 'utf8'));
const list = Array.isArray(cat) ? cat : cat.games || [];
const hosted = fs.existsSync(path.join(root, 'hosting', 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'hosting', 'manifest.json'), 'utf8')) : {};
// headless verification (tools/verify_games.mjs): a deploy that does not actually run is not playable — details only
const verify = {};
if (fs.existsSync(path.join(root, 'hosting', 'verification.json'))) {
  for (const v of JSON.parse(fs.readFileSync(path.join(root, 'hosting', 'verification.json'), 'utf8'))) verify[v.id] = v;
}
// thumbs: the local server reads g.thumb (an absolute path); the public build ships only a flag and a /thumb/<id> rewrite
const rewrites = [];
const clean = list.map(({ path: _p, port: _q, launch: _l, single_file: _s, raw: _r, thumb, ...g }) => {
  let has = false;
  if (thumb) { const base = String(thumb).split(/[\\/]/).pop(); if (fs.existsSync(path.join(out, 'thumbs', base))) { rewrites.push(`/thumb/${g.id} /thumbs/${base} 200`); has = true; } }
  let url = hosted[g.id]?.url || g.url;
  if (url && verify[g.id] && !verify[g.id].pass) url = undefined;   // verified broken: link to project details instead
  return { ...g, url, thumb: has };
});
fs.writeFileSync(path.join(out, '_redirects'), rewrites.join('\n') + '\n');
const body = Array.isArray(cat) ? { games: clean } : { ...cat, games: clean };
fs.writeFileSync(path.join(out, 'games.json'), JSON.stringify(body));
const leaks = JSON.stringify(body).match(/[A-Za-z]:\\\\[^"]*|\/Users\/[^"]*/g) || [];
fs.writeFileSync(path.join(out, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/thumbs/*\n  Cache-Control: public, max-age=86400\n');
let n = 0, bytes = 0; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; bytes += fs.statSync(p).size; } } }; walk(out);
console.log(`_public: ${n} files, ${(bytes / 1048576).toFixed(1)} MB, ${clean.length} games, ${clean.filter((g) => g.url).length} playable online, path leaks: ${leaks.length}`);
if (leaks.length) { console.log(leaks.slice(0, 5)); process.exit(1); }
