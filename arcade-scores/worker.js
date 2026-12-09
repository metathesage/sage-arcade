// Sage Arcade live score boards. One Durable Object per game id (SQLite storage) keeps that game's top 10.
// GET  /api/scores/<game>  -> { game, top: [{ name, score, at }] }
// POST /api/scores/<game>  -> body { name, score }  -> { rank (1-10, or null if off the board), top }
// Everything else is served from the static arcade build (ASSETS, _public/).
import { DurableObject } from 'cloudflare:workers';

const TOP = 10;
const MAX_SCORE = 1_000_000_000;
const MAX_BODY = 1024;
const GAME_RE = /^\/api\/scores\/([a-z0-9-]{1,64})$/;
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

export class ScoreBoard extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        score INTEGER NOT NULL,
        at INTEGER NOT NULL
      )`);
    });
  }

  top() {
    return this.ctx.storage.sql
      .exec(`SELECT name, score, at FROM scores ORDER BY score DESC, at ASC LIMIT ${TOP}`)
      .toArray();
  }

  async fetch(req) {
    const sql = this.ctx.storage.sql;
    if (req.method === 'GET') return json({ top: this.top() });
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: 'body too large' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }

    const score = body?.score;
    if (!Number.isSafeInteger(score) || score < 0 || score > MAX_SCORE) return json({ error: 'score must be an integer 0..1000000000' }, 400);
    const name = String(body?.name ?? '').replace(/[^A-Za-z0-9 _.!-]/g, '').trim().slice(0, 12) || 'PLAYER';

    // Count the entries at or above this score before inserting: a tie ranks after the existing equal scores,
    // matching the ORDER BY (score DESC, at ASC) used for the board.
    const above = sql.exec('SELECT COUNT(*) AS n FROM scores WHERE score >= ?', score).one().n;
    sql.exec('INSERT INTO scores (name, score, at) VALUES (?, ?, ?)', name, score, Date.now());
    // Keep only the top board; everything else is pruned.
    sql.exec(`DELETE FROM scores WHERE id NOT IN (SELECT id FROM scores ORDER BY score DESC, at ASC LIMIT ${TOP})`);
    const rank = above + 1 <= TOP ? above + 1 : null;
    return json({ rank, top: this.top() });
  }
}

// Catalog ids from the public build's games.json, so only real games can get a board.
let catalogIds = null;
async function knownGame(env, id, origin) {
  if (!catalogIds) {
    const res = await env.ASSETS.fetch(new Request(origin + '/games.json'));
    if (!res.ok) return false;
    const data = await res.json();
    const list = Array.isArray(data) ? data : data.games || [];
    catalogIds = new Set(list.map((g) => g.id));
  }
  return catalogIds.has(id);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(GAME_RE);
    if (m) {
      if (!['GET', 'POST'].includes(req.method)) return json({ error: 'method not allowed' }, 405);
      if (!(await knownGame(env, m[1], url.origin))) return json({ error: 'unknown game' }, 404);
      const stub = env.SCOREBOARD.getByName(m[1]);
      return stub.fetch(new Request(url.origin + '/', { method: req.method, body: req.method === 'POST' ? await req.text() : undefined }));
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    // the public build's _redirects maps /thumb/<id> to /thumbs/<id>.jpg; a Worker has no _redirects, so map it here
    const t = url.pathname.match(/^\/thumb\/([a-z0-9-]{1,64})$/);
    if (t) return env.ASSETS.fetch(new Request(url.origin + '/thumbs/' + t[1] + '.jpg', req));
    return env.ASSETS.fetch(req);
  },
};
