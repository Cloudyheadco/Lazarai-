// Project Nero: the shared network.
// Everything here runs on Cloudflare, under lazarai.io/api/nero/...
// It needs one D1 database bound to the Pages project as NERO_DB.
//
//   GET  state?layer=SEED:DEPTH   visitors, the world reading, and what is held and found in that layer
//   POST visit                    a new visitor gets their number
//   POST repair                   the server decides whether the thread holds
//   POST discover                 a part of the network is added to the record
//   POST open                     what someone did is checked against the seals
//
// No IP addresses are stored: rate limits use a one-way hash that changes every day.

const REGIONS = 7;
// used until the world feed has written its first reading
const FALLBACK = [0.62, 0.82, 0.9, 0.55, 0.68, 0.7, 0.3];
// [requests allowed, per this many seconds], per visitor
const LIMITS = {
  state: [120, 60],
  visit: [3, 3600],
  repair: [40, 60],
  discover: [60, 60],
  open: [40, 60]
};
const LAYER = /^\d{1,10}:\d{1,3}$/;
const OBS = /^[a-z]:[\x20-\x7e]{1,110}$/;

const enc = (s) => new TextEncoder().encode(s);
const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => {
  const u = new Uint8Array(s.length / 2);
  for (let i = 0; i < u.length; i++) u[i] = parseInt(s.substr(i * 2, 2), 16);
  return u;
};
const sha = async (u) => new Uint8Array(await crypto.subtle.digest('SHA-256', u));

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
  });
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const db = env.NERO_DB;
  if (!db) return json({ error: 'not set up' }, 503);
  const route = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
  const method = request.method;
  const known = (method === 'GET' && route === 'state') || (method === 'POST' && route in LIMITS && route !== 'state');
  if (!known) return json({ error: 'not found' }, 404);
  try {
    if (!(await allowed(db, request, route))) return json({ error: 'slow down' }, 429);
    if (route === 'state') return await state(db, request);
    let body;
    try { body = await request.json(); } catch (e) { body = null; }
    if (!body || typeof body !== 'object') return json({ error: 'bad request' }, 400);
    if (route === 'visit') return await visit(db);
    if (route === 'repair') return await repair(db, body);
    if (route === 'discover') return await discover(db, body);
    return await open(db, body);
  } catch (e) {
    return json({ error: 'unavailable' }, 500);
  }
}

async function who(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const day = new Date().toISOString().slice(0, 10);
  return hex(await sha(enc('nero|' + day + '|' + ip))).slice(0, 24);
}

async function allowed(db, request, route) {
  const [max, win] = LIMITS[route];
  const now = Math.floor(Date.now() / 1000);
  const slot = Math.floor(now / win);
  const k = route + ':' + (await who(request)) + ':' + slot;
  const row = await db
    .prepare('INSERT INTO hits (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(k, (slot + 1) * win)
    .first();
  return !row || row.n <= max;
}

function readWorld(raw) {
  try {
    const w = JSON.parse(raw || 'null');
    if (w && Array.isArray(w.scores) && w.scores.length === REGIONS && w.scores.every((v) => typeof v === 'number')) return w.scores;
  } catch (e) {}
  return FALLBACK;
}

async function state(db, request) {
  const layer = new URL(request.url).searchParams.get('layer') || '4417:0';
  if (!LAYER.test(layer)) return json({ error: 'bad layer' }, 400);
  const [meta, held, found] = await db.batch([
    db.prepare("SELECT k, v FROM meta WHERE k IN ('visitors', 'world')"),
    db.prepare('SELECT edge FROM held WHERE layer = ?1 LIMIT 50000').bind(layer),
    db.prepare('SELECT cluster FROM found WHERE layer = ?1 LIMIT 1000').bind(layer)
  ]);
  const m = {};
  for (const r of meta.results) m[r.k] = r.v;
  return json({
    visitors: Number(m.visitors || 0),
    world: readWorld(m.world),
    held: held.results.map((r) => r.edge),
    found: found.results.map((r) => r.cluster)
  });
}

async function visit(db) {
  const row = await db
    .prepare("UPDATE meta SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT) WHERE k = 'visitors' RETURNING v")
    .first();
  if (!row) return json({ error: 'not set up' }, 503);
  const n = Number(row.v);
  return json({ v: n - 1, visitors: n });
}

async function repair(db, b) {
  const layer = String(b.layer || '');
  const edge = b.edge;
  const region = b.region;
  if (!LAYER.test(layer) || !Number.isInteger(edge) || edge < 0 || edge > 5000000 ||
      !Number.isInteger(region) || region < 0 || region >= REGIONS) {
    return json({ error: 'bad request' }, 400);
  }
  const row = await db.prepare("SELECT v FROM meta WHERE k = 'world'").first();
  const score = readWorld(row && row.v)[region];
  // the harder the world is pulling on that part, the less often a thread holds
  const chance = Math.max(0.15, Math.min(0.9, 1.05 - score));
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  const held = r[0] / 4294967296 < chance;
  if (held) {
    await db
      .prepare('INSERT OR IGNORE INTO held (layer, edge, region, at) VALUES (?1, ?2, ?3, ?4)')
      .bind(layer, edge, region, Date.now())
      .run();
  }
  return json({ held });
}

async function discover(db, b) {
  const layer = String(b.layer || '');
  const cluster = b.cluster;
  if (!LAYER.test(layer) || !Number.isInteger(cluster) || cluster < 0 || cluster > 500) {
    return json({ error: 'bad request' }, 400);
  }
  await db
    .prepare('INSERT OR IGNORE INTO found (layer, cluster, at) VALUES (?1, ?2, ?3)')
    .bind(layer, cluster, Date.now())
    .run();
  return json({ ok: true });
}

// ---- the seals ----
// The sealed messages live in the database, not in this file or in GitHub.
// What a visitor did is stretched into a key; the key is tried against every seal.

let SEALS = null;

async function seals(db) {
  if (SEALS && SEALS.length) return SEALS;
  const res = await db.prepare('SELECT blob FROM seals ORDER BY i').all();
  SEALS = res.results.map((r) => unhex(r.blob));
  return SEALS;
}

async function skey(obs) {
  const base = await sha(enc('nero/' + obs));
  const buf = new Uint8Array(64);
  buf.set(base, 32);
  let k = base;
  for (let i = 0; i < 5000; i++) {
    buf.set(k, 0);
    k = await sha(buf);
  }
  return k;
}

async function smask(k, data) {
  const out = new Uint8Array(data.length);
  const buf = new Uint8Array(34);
  buf.set(k, 0);
  for (let o = 0, j = 0; o < data.length; o += 32, j++) {
    buf[32] = j >> 8;
    buf[33] = j & 255;
    const ks = await sha(buf);
    for (let i = 0; i < 32 && o + i < data.length; i++) out[o + i] = data[o + i] ^ ks[i];
  }
  return out;
}

async function stag(k, ct) {
  const buf = new Uint8Array(33 + ct.length);
  buf.set(k, 0);
  buf[32] = 255;
  buf.set(ct, 33);
  return (await sha(buf)).subarray(0, 8);
}

async function open(db, b) {
  const obs = typeof b.obs === 'string' ? b.obs : '';
  if (!OBS.test(obs)) return json({});
  const box = await seals(db);
  if (!box.length) return json({});
  // remember what has already been tried and opened nothing, so it costs nothing next time
  const h = hex(await sha(enc('nero/tried/' + obs)));
  const seen = await db.prepare('SELECT 1 AS x FROM tried WHERE h = ?1').bind(h).first();
  if (seen) return json({});
  const k = await skey(obs);
  for (const raw of box) {
    const ct = raw.subarray(8);
    const tg = await stag(k, ct);
    let ok = true;
    for (let j = 0; j < 8; j++) if (tg[j] !== raw[j]) { ok = false; break; }
    if (ok) return json({ text: new TextDecoder().decode(await smask(k, ct)) });
  }
  await db.prepare('INSERT OR IGNORE INTO tried (h) VALUES (?1)').bind(h).run();
  return json({});
}
