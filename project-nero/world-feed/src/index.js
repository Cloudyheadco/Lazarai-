// Project Nero: the world feed.
// Every 15 minutes, reads the newest GDELT event file and turns it into
// one tension number per region (0 calm, 1 breaking). Visitors never see this.
// World data: The GDELT Project, https://www.gdeltproject.org/

export const REGION_NAMES = [
  'eastern-europe', 'middle-east', 'sudan-horn-sahel', 'western-europe',
  'americas', 'south-asia', 'shared-ground'
];

// FIPS country codes, as GDELT writes them, by region
const COUNTRIES = {
  0: 'UP RS BO MD GG AM AJ LH LG EN PL RO HU LO EZ BU',
  1: 'IS GZ WE LE SY IZ IR JO SA YM TU KU QA AE MU BA EG LY',
  2: 'SU OD ET ER SO DJ KE UG CG CT CD ML NG UV NI CM MZ RW BY',
  3: 'UK FR GM IT SP PO NL BE SZ AU SW NO DA FI EI GR SI HR BK RI KV MK AL MJ LU IC MT CY',
  4: 'US CA MX GT HO ES NU CS PM CU HA DR JM CO VE EC PE BR BL CI AR PA UY GY NS',
  5: 'AF PK IN BG NP CE BM'
};
const REGION_OF = {};
for (const [r, list] of Object.entries(COUNTRIES)) for (const cc of list.split(' ')) REGION_OF[cc] = Number(r);

// ---- tuning: change these after watching a few days of readings ----
export const TUNE = {
  FAST: 0.08,      // how quickly a region's reading follows the news (about 2 hours to move halfway)
  SLOW: 0.001,     // how quickly its normal adapts (about a week to move halfway)
  ANCHOR: [0.55, 0.55, 0.55, 0.5, 0.52, 0.55, 0.35],
  K_ABS: 1.8,      // weight of a region being harsher than the world's normal
  K_REL: 2.2,      // weight of a region being harsher than its own normal
  MIN_WEIGHT: 25,  // ignore a region in a file with less news than this
  MENTION_CAP: 50, // one widely repeated story counts at most this much
  REBREAK_FROM: 0.72, // above this, the world starts taking repairs back
  REBREAK_RATE: 0.05, // share of repairs taken back per run, per point above REBREAK_FROM
  REBREAK_GRACE_H: 6  // a fresh repair is safe for this many hours
};

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env));
  },
  async fetch() {
    return new Response('not found', { status: 404 });
  }
};

export async function run(env, fetcher = fetch) {
  const db = env.NERO_DB;
  const list = await (await fetcher('http://data.gdeltproject.org/gdeltv2/lastupdate.txt')).text();
  const url = list
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[2])
    .find((u) => u && u.endsWith('.export.CSV.zip'));
  if (!url) return { skipped: 'no file listed' };

  const meta = await readMeta(db, ['world_file', 'world_state']);
  if (meta.world_file === url) return { skipped: 'already read' };

  const res = await fetcher(url);
  if (!res.ok) return { skipped: 'download failed ' + res.status };
  const csv = await unzipFirst(new Uint8Array(await res.arrayBuffer()));
  const tally = count(csv);

  let st = null;
  try { st = JSON.parse(meta.world_state || 'null'); } catch (e) { st = null; }
  const { scores, next } = score(tally, st);

  const now = Date.now();
  const stmts = [
    put(db, 'world', JSON.stringify({ scores, at: now })),
    put(db, 'world_state', JSON.stringify(next)),
    put(db, 'world_file', url),
    db.prepare('DELETE FROM hits WHERE exp < ?1').bind(Math.floor(now / 1000))
  ];
  // the world can take a mended thread back
  scores.forEach((s, r) => {
    if (s <= TUNE.REBREAK_FROM) return;
    const p = Math.min(0.02, (s - TUNE.REBREAK_FROM) * TUNE.REBREAK_RATE);
    stmts.push(db
      .prepare('DELETE FROM held WHERE region = ?1 AND at < ?2 AND (abs(random()) % 1000000) < ?3')
      .bind(r, now - TUNE.REBREAK_GRACE_H * 3600000, Math.round(p * 1000000)));
  });
  await db.batch(stmts);
  return { scores, rows: tally.rows };
}

function put(db, k, v) {
  return db.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, v);
}

async function readMeta(db, keys) {
  const out = {};
  const res = await db
    .prepare('SELECT k, v FROM meta WHERE k IN (' + keys.map((_, i) => '?' + (i + 1)).join(',') + ')')
    .bind(...keys)
    .all();
  for (const r of res.results) out[r.k] = r.v;
  return out;
}

// GDELT 2.0 event rows have 61 tab-separated columns.
// 29 QuadClass (1 verbal cooperation, 2 material cooperation, 3 verbal conflict, 4 material conflict)
// 31 NumMentions, 53 ActionGeo_CountryCode
export function count(csv) {
  const conflict = new Array(7).fill(0);
  const coop = new Array(7).fill(0);
  let rows = 0;
  let start = 0;
  while (start < csv.length) {
    let end = csv.indexOf('\n', start);
    if (end < 0) end = csv.length;
    const line = csv.slice(start, end);
    start = end + 1;
    const c = line.split('\t');
    if (c.length < 61) continue;
    rows++;
    const quad = c[29] | 0;
    const w = Math.min(TUNE.MENTION_CAP, Math.max(1, Number(c[31]) || 1));
    const bad = quad === 4 ? w : quad === 3 ? 0.4 * w : 0;
    const good = quad === 2 ? w : quad === 1 ? 0.4 * w : 0;
    const r = REGION_OF[(c[53] || '').trim()];
    if (r !== undefined) { conflict[r] += bad; coop[r] += good; }
    conflict[6] += bad; coop[6] += good; // shared ground: the whole world at once
  }
  return { conflict, coop, rows };
}

export function score(tally, st) {
  const fast = st && Array.isArray(st.fast) ? st.fast.slice() : new Array(7).fill(null);
  const slow = st && Array.isArray(st.slow) ? st.slow.slice() : new Array(7).fill(null);
  for (let r = 0; r < 7; r++) {
    const total = tally.conflict[r] + tally.coop[r];
    if (total < TUNE.MIN_WEIGHT) continue;
    const ratio = tally.conflict[r] / total;
    fast[r] = fast[r] == null ? ratio : fast[r] + (ratio - fast[r]) * TUNE.FAST;
    slow[r] = slow[r] == null ? ratio : slow[r] + (ratio - slow[r]) * TUNE.SLOW;
  }
  const worldNormal = slow[6] == null ? 0.45 : slow[6];
  const scores = [];
  for (let r = 0; r < 7; r++) {
    if (fast[r] == null) { scores.push(TUNE.ANCHOR[r]); continue; }
    const abs = r === 6 ? 0 : fast[r] - worldNormal;
    const rel = fast[r] - slow[r];
    const s = TUNE.ANCHOR[r] + TUNE.K_ABS * abs + TUNE.K_REL * rel;
    scores.push(Math.round(Math.max(0.08, Math.min(0.95, s)) * 1000) / 1000);
  }
  return { scores, next: { fast, slow } };
}

// Reads the first file out of a zip (GDELT sends one CSV per zip).
export async function unzipFirst(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip');
  const cd = dv.getUint32(eocd + 16, true);
  if (dv.getUint32(cd, true) !== 0x02014b50) throw new Error('bad zip directory');
  const method = dv.getUint16(cd + 10, true);
  const size = dv.getUint32(cd + 20, true);
  const local = dv.getUint32(cd + 42, true);
  if (dv.getUint32(local, true) !== 0x04034b50) throw new Error('bad zip entry');
  const at = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
  const data = buf.subarray(at, at + size);
  if (method === 0) return new TextDecoder().decode(data);
  if (method !== 8) throw new Error('unsupported zip');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}
