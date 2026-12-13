// Project Nero
// whoever wrote this before me left it running.
// world data: The GDELT Project, https://www.gdeltproject.org/

class DCLogic {
  constructor() { this.state = {}; this.props = {}; }
  setState(o) { this.state = Object.assign({}, this.state, o); if (this._onChange) this._onChange(); }
}

class Component extends DCLogic {
  // The world reading. Visitors never see this: it only sets how hard each
  // part of the network is being pulled apart (0 calm, 1 breaking).
  // On the live site these numbers come from the feed. Here it is a snapshot.
  world() {
    if (this._world) return this._world;
    this._world = {
      asOf: '12 Nov 2026',
      regions: [
        { key: 'eastern-europe', score: 0.62 },
        { key: 'middle-east', score: 0.82 },
        { key: 'sudan-horn', score: 0.9 },
        { key: 'western-europe', score: 0.55 },
        { key: 'americas', score: 0.68 },
        { key: 'afghanistan-pakistan', score: 0.7 },
        { key: 'shared-ground', score: 0.3 }
      ]
    };
    return this._world;
  }

  componentDidMount() {
    this._t0 = performance.now();
    this._last = this._t0;
    this._ripples = [];
    this._ptrs = {};
    this._yaw = 0; this._pitch = 0; this._ty = 0; this._tp = 0;
    this._uz = 1; this._tuz = 1;
    this._f = [0, 0, 0];
    this._dsel = 1;
    this._frame = 0;
    this._arriveAt = null;
    this._lastSync = 0;
    this._syncKey = '4417:0';
    this._rep = null;
    this._incoh = 0.5;
    this._hz = 7.83;
    this._tot = { sev: 0, rep: 0, disc: 0 };
    this._nero = null;
    this._myHeld = this.recall('held', 0);
    this._doneAt = 0;
    this._tr = { dir: 'in', phase: 'arrive', t0: this._t0, dur: 2400 };
    const loop = (now) => {
      try { this.draw(now); } catch (e) {}
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    try {
      console.log('%cyou opened the wrong door.', 'color:#9fb0ff;font:12px monospace');
      console.log('%cnode 4417 is not a node.', 'color:#555;font:11px monospace');
      console.log('%cthe black one is not a node either. he is a good boy.', 'color:#555;font:11px monospace');
    } catch (e) {}
    this.boot();
  }

  componentWillUnmount() {
    cancelAnimationFrame(this._raf);
  }

  hash(a) {
    a = (a | 0) + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  hexRgb(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
    if (!m) return [159, 176, 255];
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  bias() {
    const v = (this.state || {}).bias;
    return (v == null ? 0 : v) / 100;
  }

  box() { return 4.4; }

  wrap(v) {
    const B = 4.4;
    return v - B * Math.round(v / B);
  }

  layer(seed, depth, parent) {
    this._layers = this._layers || {};
    const key = seed + ':' + depth;
    if (this._layers[key]) return this._layers[key];
    const W = this.world();
    const nR = W.regions.length;
    const bias = this.bias();
    const r = this.rng(seed);
    const B = this.box();
    const a = 0.075;
    const nc = Math.max(12, 34 - depth * 3);
    const nodes = [];
    const edges = [];
    const clusters = [];

    const addNode = (c, x, y, z) => {
      nodes.push({
        c: c, lx: x, ly: y, lz: z, r: 1 + r() * 1.2, ph: r() * 6.283, sp: 0.2 + r() * 0.4,
        th: 0.45 + r() * 0.75, star: r() < 0.03,
        dead: false, life: 1, scar: false, saved: false
      });
      clusters[c].members.push(nodes.length - 1);
      return nodes.length - 1;
    };
    const addEdge = (p, q, long, ghost) => {
      edges.push({
        a: p, b: q, ca: nodes[p].c, cb: nodes[q].c,
        th: ghost ? (long ? 0.1 + r() * 0.6 : 0.1 + r() * 0.75) : (long ? 0.3 + r() * 0.7 : 0.35 + r() * 0.8),
        wa: 0.03 + r() * 0.06, wf: 0.09 + r() * 0.16, wp: r() * 6.283,
        on: false, g: 0, scar: false, deep: false, saved: false, long: !!long, ghost: !!ghost, born: -99
      });
    };

    for (let c = 0; c < nc; c++) {
      let bx = 0.2, by = -0.1, bz = 0, bd = -1;
      if (c > 0) {
        for (let k = 0; k < 6; k++) {
          const x = (r() - 0.5) * B;
          const y = (r() - 0.5) * B;
          const z = (r() - 0.5) * B;
          let d = 99;
          clusters.forEach((o) => { d = Math.min(d, Math.hypot(this.wrap(x - o.cx), this.wrap(y - o.cy), this.wrap(z - o.cz))); });
          if (d > bd) { bd = d; bx = x; by = y; bz = z; }
        }
      }
      const region = depth === 0 || parent == null ? c % nR : (r() < 0.7 ? parent : Math.floor(r() * nR));
      const found = c === 0 || r() < (depth === 0 ? 0.45 : 0.15);
      const cl = {
        cx: bx, cy: by, cz: bz, ph: r() * 6.283, members: [], region: region, dv: (r() - 0.5) * 0.24,
        T: 0, vis: false, px: bx, py: by, pz: bz, disc: found, dk: found ? 1 : 0, atro: 0, atT: 0
      };
      cl.T = Math.max(0, Math.min(1, W.regions[region].score + cl.dv + bias));
      clusters.push(cl);
      const R = (3.1 + r() * 2.3) * a;
      const p1 = r() * 6.283;
      const p2 = r() * 6.283;
      const k1 = (r() - 0.5) * 4;
      const k2 = (r() - 0.5) * 4;
      const k3 = (r() - 0.5) * 3;
      const ea = r() * 6.283, eb = r() * 6.283, ec = r() * 6.283;
      const ca = Math.cos(ea), sa = Math.sin(ea);
      const cb = Math.cos(eb), sb = Math.sin(eb);
      const cg = Math.cos(ec), sg = Math.sin(ec);
      const rot = (x, y, z) => {
        const y1 = y * ca - z * sa;
        const z1 = y * sa + z * ca;
        const x2 = x * cb + z1 * sb;
        const z2 = -x * sb + z1 * cb;
        return [x2 * cg - y1 * sg, x2 * sg + y1 * cg, z2];
      };
      const holes = [];
      for (let h = 0; h < Math.floor(depth / 2); h++) {
        holes.push({ x: (r() - 0.5) * R * 1.4, y: (r() - 0.5) * R * 1.4, rad: a * (1.3 + r() * 0.8) });
      }
      const idx = {};
      const M = Math.ceil(R / a) + 1;
      for (let j = -M; j <= M; j++) {
        for (let i = -M * 2; i <= M * 2; i++) {
          if ((((i - j) % 3) + 3) % 3 === 0) continue;
          const u = (i + j * 0.5) * a;
          const v = j * a * 0.866;
          const ang = Math.atan2(v, u);
          const rr = R * (0.78 + 0.24 * Math.sin(ang * 3 + p1) + 0.12 * Math.sin(ang * 5 + p2));
          if (Math.hypot(u, v) > rr) continue;
          if (r() < 0.05) continue;
          let inHole = false;
          holes.forEach((h) => { if (Math.hypot(u - h.x, v - h.y) < h.rad) inHole = true; });
          if (inHole) continue;
          const w = k1 * u * u + k2 * v * v + k3 * u * v;
          const q = rot(u + (r() - 0.5) * a * 0.4, v + (r() - 0.5) * a * 0.4, w + (r() - 0.5) * a * 0.5);
          idx[i + ',' + j] = addNode(c, q[0], q[1], q[2]);
        }
      }
      Object.keys(idx).forEach((k) => {
        const parts = k.split(',');
        const i = Number(parts[0]);
        const j = Number(parts[1]);
        [[1, 0], [0, 1], [1, -1]].forEach((d) => {
          const o = idx[(i + d[0]) + ',' + (j + d[1])];
          if (o !== undefined && r() > 0.09) addEdge(idx[k], o, false, false);
        });
        [[1, 1], [2, -1], [-1, 2], [2, 0], [0, 2], [2, -2]].forEach((d, di) => {
          const o = idx[(i + d[0]) + ',' + (j + d[1])];
          if (o !== undefined && r() < (di < 3 ? 0.5 : 0.22)) addEdge(idx[k], o, false, true);
        });
      });
      const baseLen = cl.members.length;
      if (baseLen) {
        const nt = 2 + Math.floor(r() * 3);
        for (let k = 0; k < nt; k++) {
          let cur = cl.members[Math.floor(r() * baseLen)];
          let x = nodes[cur].lx, y = nodes[cur].ly, z = nodes[cur].lz;
          const len0 = Math.hypot(x, y, z) || 1;
          let dx = x / len0, dy = y / len0, dz = z / len0;
          const steps = 2 + Math.floor(r() * 4);
          for (let s = 0; s < steps; s++) {
            dx += (r() - 0.5) * 0.9; dy += (r() - 0.5) * 0.9; dz += (r() - 0.5) * 0.9;
            const dl = Math.hypot(dx, dy, dz) || 1;
            dx /= dl; dy /= dl; dz /= dl;
            const len = a * (0.9 + r() * 0.9);
            x += dx * len; y += dy * len; z += dz * len;
            const nn = addNode(c, x, y, z);
            addEdge(cur, nn, false, false);
            cur = nn;
          }
          if (r() < 0.5) nodes[cur].star = true;
        }
      }
    }

    const pickIn = (c) => {
      const m = clusters[c].members;
      return m.length ? m[Math.floor(r() * m.length)] : -1;
    };
    const linked = {};
    for (let c = 0; c < nc; c++) {
      const near = [];
      for (let o = 0; o < nc; o++) {
        if (o === c) continue;
        near.push({ o: o, d: Math.hypot(this.wrap(clusters[c].cx - clusters[o].cx), this.wrap(clusters[c].cy - clusters[o].cy), this.wrap(clusters[c].cz - clusters[o].cz)) });
      }
      near.sort((p, q) => p.d - q.d);
      for (let k = 0; k < 3 && k < near.length; k++) {
        const o = near[k].o;
        const pk = Math.min(c, o) + '-' + Math.max(c, o);
        if (linked[pk]) continue;
        linked[pk] = 1;
        for (let sidx = 0; sidx < 4; sidx++) {
          const p = pickIn(c);
          const q = pickIn(o);
          if (p >= 0 && q >= 0) addEdge(p, q, true, sidx >= 2);
        }
      }
    }

    let core = 0;
    let cd = 9;
    clusters[0].members.forEach((i) => {
      const d = Math.hypot(nodes[i].lx, nodes[i].ly, nodes[i].lz);
      if (d < cd) { cd = d; core = i; }
    });
    if (nodes[core]) { nodes[core].r = 3.2; nodes[core].th = 9; }

    const sparks = [];
    for (let s = 0; s < 90; s++) {
      sparks.push({ e: Math.floor(r() * edges.length), off: r(), sp: 0.08 + r() * 0.16, rev: r() < 0.5, k: r() });
    }
    const dust = [];
    for (let s = 0; s < 320; s++) {
      dust.push({ x: (r() - 0.5) * B, y: (r() - 0.5) * B, z: (r() - 0.5) * B, s: 0.6 + r() * 1.1, ph: r() * 6.283, sp: 0.2 + r() * 0.8 });
    }

    nodes.forEach((n) => { n.dead = clusters[n.c].T > n.th; n.life = n.dead ? 0 : 1; });
    edges.forEach((e) => {
      const T = (clusters[e.ca].T + clusters[e.cb].T) / 2;
      const ends = nodes[e.a].dead || nodes[e.b].dead;
      e.on = !ends && T < e.th + e.wa * Math.sin(e.wp);
      e.g = e.on ? 1 : 0;
      e.deep = !e.on && (ends || T - e.th > e.wa);
      // a little history: some of what is whole was mended before you came
      if (e.on && !e.ghost && clusters[e.ca].disc && r() < 0.04) e.scar = true;
    });

    const L = { nodes: nodes, edges: edges, clusters: clusters, sparks: sparks, dust: dust, core: core, bandY: 0.22 + r() * 0.2, sevFrac: 0 };
    this._layers[key] = L;
    L.key = key;
    // every earlier visitor left one node behind
    if (depth === 0) {
      const all = this._visitors || 0;
      const upto = this._fresh && this._me != null ? Math.min(this._me, all) : all;
      this.growTo(L, upto, true);
      if (upto < all) this._arriveAt = 3.6;
      if (this._boot) { this.applyShared(L, this._boot, 0, true); this._boot = null; }
    }
    this.stats();
    for (let i = 0; i < clusters.length; i++) clusters[i].atro = clusters[i].atT;
    return L;
  }

  step(L, dt, t) {
    const N = L.nodes;
    const E = L.edges;
    const C = L.clusters;
    const kl = 1 - Math.exp(-dt / 0.8);
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      const cl = C[n.c];
      if (!cl.vis) continue;
      const want = cl.T > n.th && !n.saved;
      if (want !== n.dead) {
        n.dead = want;
        if (!want) n.scar = true;
      }
      n.life += ((n.dead ? 0 : 1) - n.life) * kl;
    }
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      if (!C[e.ca].vis || !C[e.cb].vis) continue;
      const T = (C[e.ca].T + C[e.cb].T) / 2;
      const alive = !N[e.a].dead && !N[e.b].dead;
      const want = e.held || (alive && (e.saved || T < e.th + e.wa * Math.sin(t * e.wf + e.wp)));
      if (want !== e.on) {
        e.on = want;
        if (want) {
          e.born = t;
          // it was truly severed, and it came back: that is a repair
          if (e.deep && !e.ghost) e.scar = true;
          e.deep = false;
        }
      }
      if (!e.on && !e.deep && (!alive || T - e.th > e.wa)) e.deep = true;
      e.g = want ? Math.min(1, e.g + dt / 1.6) : Math.max(0, e.g - dt / 0.7);
    }
  }

  // what visitors are shown: counts only, and only for what has been found
  stats() {
    let sev = 0, rep = 0, disc = 0;
    const layers = this._layers || {};
    const keys = Object.keys(layers);
    for (let li = 0; li < keys.length; li++) {
      const L = layers[keys[li]];
      const C = L.clusters;
      for (let i = 0; i < C.length; i++) { C[i]._tot = 0; C[i]._sev = 0; }
      let tot = 0, sv = 0;
      for (let i = 0; i < L.edges.length; i++) {
        const e = L.edges[i];
        if (e.ghost) continue;
        const cl = C[e.ca];
        const cut = !e.on && e.deep;
        cl._tot++; tot++;
        if (cut) { cl._sev++; sv++; }
        if (cl.disc) {
          disc++;
          if (cut) sev++; else if (e.on && e.scar) rep++;
        }
      }
      for (let i = 0; i < C.length; i++) {
        const cl = C[i];
        let v = cl._tot ? (cl._sev / cl._tot - 0.55) / 0.3 : 0;
        v = Math.max(0, Math.min(1, v));
        cl.atT = v * v * (3 - 2 * v);
      }
      L.sevFrac = tot ? sv / tot : 0;
    }
    this._tot = { sev: sev, rep: rep, disc: disc };
  }

  draw(now) {
    if (!this._ready) return;
    const cv = this._cv || document.querySelector('canvas[data-net]');
    if (!cv) return;
    this._cv = cv;
    const cw = cv.clientWidth;
    const ch = cv.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const s = this.state || {};
    const t = (now - this._t0) / 1000;
    const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    const depth = s.depth || 0;
    const seed = s.seed || 4417;
    const L = this.layer(seed, depth, s.region);
    this._cur = L;
    const W = this.world();
    const bias = this.bias();
    const N = L.nodes;
    const E = L.edges;
    const C = L.clusters;
    const B = this.box();
    const RV = 2.1;

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const smooth = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
    const wrap = (v) => v - B * Math.round(v / B);

    // focus: drifts when idle, eases to the selected cluster otherwise
    const f = this._f;
    const sel = s.sel;
    const selCl = sel && C[sel.c] ? C[sel.c] : null;
    const kf = 1 - Math.exp(-dt * 2.2);
    if (selCl) {
      f[0] += wrap(selCl.cx - f[0]) * kf;
      f[1] += wrap(selCl.cy - f[1]) * kf;
      f[2] += wrap(selCl.cz - f[2]) * kf;
    } else if (!this._tr || this._tr.phase !== 'leave') {
      const dr = this._calm ? 0.3 : 1;
      f[0] += 0.02 * dt * dr; f[1] += 0.007 * dt * dr; f[2] += 0.03 * dt * dr;
    }
    this._dsel += ((selCl ? 0.58 : (s.done ? 1.3 : 1)) - this._dsel) * kf;
    // the moment it is whole: everything strangers left behind lights up
    const dn = s.done ? smooth((now - (this._doneAt || now)) / 4000) : 0;

    // clusters: tension, nearest image, visibility, discovery, atrophy
    const kT = 1 - Math.exp(-dt / 1.2);
    const kd = 1 - Math.exp(-dt / 0.9);
    let Tg = 0, nv = 0;
    for (let i = 0; i < C.length; i++) {
      const cl = C[i];
      const target = W.regions[cl.region].score + cl.dv + bias + 0.05 * Math.sin(t * 0.02 + cl.ph);
      cl.T += (clamp(target, 0, 1) - cl.T) * kT;
      cl.dk += ((cl.disc ? 1 : 0) - cl.dk) * kd;
      cl.atro += (cl.atT - cl.atro) * kT;
      const dx = wrap(cl.cx - f[0]);
      const dy = wrap(cl.cy - f[1]);
      const dz = wrap(cl.cz - f[2]);
      cl.px = f[0] + dx; cl.py = f[1] + dy; cl.pz = f[2] + dz;
      cl.vis = Math.hypot(dx, dy, dz) < RV + 0.5;
      if (cl.vis) { Tg += cl.T; nv++; }
    }
    Tg = nv ? Tg / nv : 0.5;
    this.step(L, dt, t);
    if (!this._tr) {
      if (this._arriveAt != null && t > this._arriveAt) {
        this._arriveAt = null;
        this.arrive();
      }
      if (L.key !== this._syncKey || t - this._lastSync > 20) this.sync(t, L.key);
    }

    // resonance: a whole network breathes together at 7.83. damage detunes it.
    this._incoh += (clamp(L.sevFrac * 2.4, 0.03, 1) - this._incoh) * kT;
    const incoh = this._incoh;
    this._hz = s.done ? 7.83 : 7.83 - 2.2 * L.sevFrac + 0.012 * Math.sin(t * 0.3);
    const base = this.props.breath ?? 7.83;
    const period = base * (1 + 0.5 * L.sevFrac) + depth * 0.5;
    this._phase = (this._phase || 0) + dt * 2 * Math.PI / period;
    const amp = (1 - 0.6 * Tg) * (this._calm ? 0.5 : 1);
    const b = (Math.sin(this._phase) + 1) / 2;
    const fade = Math.max(0.4, 1 - depth * 0.06);
    const accent = this.props.accent ?? '#9fb0ff';
    const ACC = this.hexRgb(accent);

    const mix = (c1, c2, k) => [c1[0] + (c2[0] - c1[0]) * k, c1[1] + (c2[1] - c1[1]) * k, c1[2] + (c2[2] - c1[2]) * k];
    const rgba = (c, al) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(al, 0, 1).toFixed(3) + ')';
    const LINE = mix([233, 226, 210], [176, 186, 236], Tg);
    const RED = [232, 84, 104];
    const SCAR = [214, 170, 98];
    const GRAY = [112, 116, 134];
    const BG = [7, 8, 13];
    const ATRO = mix(LINE, RED, 0.62);

    // world positions
    const pos = this._pos && this._pos.length === N.length ? this._pos : (this._pos = new Array(N.length));
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      const cl = C[n.c];
      const p = pos[i] || (pos[i] = {});
      if (!cl.vis) { p.ok = false; p.st = 0; continue; }
      const sc = 1 + 0.05 * amp * (1 - 0.7 * cl.atro) * Math.sin(this._phase + cl.ph * incoh) * n.life;
      const st = n.dead || n.saved ? 0 : clamp(1 - (n.th - cl.T) / 0.18, 0, 1);
      const tj = cl.T * cl.T * 0.006 * (0.4 + st * 1.6) * n.life;
      p.wx = cl.px + n.lx * sc + 0.012 * Math.sin(t * n.sp + n.ph) * n.life + tj * Math.sin(t * 9 + n.ph * 7);
      p.wy = cl.py + n.ly * sc + 0.012 * Math.cos(t * n.sp * 0.8 + n.ph) * n.life + tj * Math.sin(t * 8 + n.ph * 5);
      p.wz = cl.pz + n.lz * sc + 0.012 * Math.sin(t * n.sp * 0.6 + n.ph * 2) * n.life;
      p.st = st;
      p.ok = true;
    }

    // camera
    let zoom = 1;
    let veil = 0;
    const look = [f[0], f[1], f[2]];
    const tr = this._tr;
    if (tr) {
      const k = clamp((now - tr.t0) / tr.dur, 0, 1);
      if (tr.phase === 'leave') {
        const e = k * k * k;
        if (tr.dir === 'in') {
          const q = pos[tr.node];
          if (q && q.ok) {
            look[0] = f[0] + (q.wx - f[0]) * e;
            look[1] = f[1] + (q.wy - f[1]) * e;
            look[2] = f[2] + (q.wz - f[2]) * e;
          }
          zoom = 1 + (0.05 - 1) * e;
        } else {
          zoom = 1 + 2.4 * e;
        }
        veil = Math.pow(clamp((k - 0.55) / 0.45, 0, 1), 2);
        if (k >= 1) {
          if (tr.commit) tr.commit();
          this._f = [0, 0, 0];
          tr.phase = 'arrive';
          tr.t0 = now;
          tr.dur = 1800;
          veil = 1;
        }
      } else {
        const e = 1 - Math.pow(1 - k, 3);
        zoom = tr.dir === 'in' ? 2.6 + (1 - 2.6) * e : 0.3 + 0.7 * e;
        veil = 1 - smooth(k / 0.45);
        if (k >= 1) this._tr = null;
      }
    }
    const ke = 1 - Math.exp(-dt * 9);
    this._yaw += (this._ty - this._yaw) * ke;
    this._pitch += (this._tp - this._pitch) * ke;
    this._uz += (this._tuz - this._uz) * ke;
    const sway = this._calm ? 0.25 : 1;
    const yaw = this._yaw + 0.45 * sway * Math.sin(t * 0.05);
    const pitch = this._pitch + 0.12 * sway * Math.sin(t * 0.037);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cpt = Math.cos(pitch), spt = Math.sin(pitch);
    const F = 1.45 * Math.min(cw, ch);
    const D0 = 3.0;
    const D = D0 * this._uz * zoom * this._dsel;
    const k0 = F / D0;
    const scx = cw / 2;
    const scy = ch * 0.46;
    const proj = (x, y, z, o) => {
      const fd = clamp(1 - (Math.hypot(x - f[0], y - f[1], z - f[2]) - 1.0) / (RV - 1.0), 0, 1);
      if (fd <= 0.01) { o.ok = false; return; }
      x -= look[0]; y -= look[1]; z -= look[2];
      const x1 = x * cyw + z * syw;
      const z1 = -x * syw + z * cyw;
      const y2 = y * cpt - z1 * spt;
      const z2 = y * spt + z1 * cpt;
      const d = z2 + D;
      if (d < 0.06) { o.ok = false; return; }
      o.ok = true;
      o.k = F / d;
      o.m = Math.min(6, o.k / k0);
      o.x = scx + x1 * o.k;
      o.y = scy + y2 * o.k;
      o.fog = fd * clamp(1 - (d - (D - 1.0)) / 3.2, 0.3, 1);
    };
    for (let i = 0; i < N.length; i++) {
      const p = pos[i];
      if (!p.ok) continue;
      proj(p.wx, p.wy, p.wz, p);
      if (!p.ok) continue;
      const cl = C[N[i].c];
      p.hf = p.fog;
      // what nobody has found yet stays faint; what is wasting away dims
      p.fog *= (0.28 + 0.72 * cl.dk) * (1 - 0.35 * cl.atro * cl.dk);
    }

    // ground
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba(BG, 1);
    ctx.fillRect(0, 0, cw, ch);
    const hz = ctx.createRadialGradient(cw * 0.55, -ch * 0.05, 0, cw * 0.55, -ch * 0.05, Math.max(cw, ch) * 0.75);
    hz.addColorStop(0, rgba([205, 165, 150], 0.18 * (1 - Tg) + 0.03));
    hz.addColorStop(0.5, rgba([70, 80, 130], 0.07 + 0.06 * Tg));
    hz.addColorStop(1, rgba(BG, 0));
    ctx.fillStyle = hz;
    ctx.fillRect(0, 0, cw, ch);

    ctx.globalCompositeOperation = 'lighter';
    const dp = this._dp || (this._dp = {});
    for (let i = 0; i < L.dust.length; i++) {
      const d = L.dust[i];
      proj(f[0] + wrap(d.x - f[0]), f[1] + wrap(d.y - f[1]), f[2] + wrap(d.z - f[2]), dp);
      if (!dp.ok) continue;
      const sz = d.s * dp.m;
      ctx.fillStyle = rgba(LINE, (0.1 + 0.25 * (0.5 + 0.5 * Math.sin(t * d.sp + d.ph))) * dp.fog * fade);
      ctx.fillRect(dp.x, dp.y, sz, sz);
    }

    // atrophy: too much severed, and a region glows a slow, fading red
    for (let i = 0; i < C.length; i++) {
      const cl = C[i];
      if (!cl.vis || cl.atro * cl.dk < 0.04) continue;
      proj(cl.px, cl.py, cl.pz, dp);
      if (!dp.ok) continue;
      const rad = 0.62 * dp.k;
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.45 + cl.ph);
      const g = ctx.createRadialGradient(dp.x, dp.y, 0, dp.x, dp.y, rad);
      g.addColorStop(0, rgba(RED, 0.2 * cl.atro * cl.dk * (0.35 + 0.65 * pulse) * dp.fog));
      g.addColorStop(1, rgba(RED, 0));
      ctx.fillStyle = g;
      ctx.fillRect(dp.x - rad, dp.y - rad, rad * 2, rad * 2);
    }

    // connections: resolve endpoints, including strands that cross the seam
    const lineA = (0.26 + 0.3 * b * amp) * fade;
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      e._ok = false;
      const A = pos[e.a];
      const Bp = pos[e.b];
      if (!A.ok && !Bp.ok) continue;
      let P = A, Q = Bp;
      if (e.long) {
        const ca = C[e.ca];
        const cb = C[e.cb];
        const sx = ca.px + wrap(cb.cx - ca.cx) - cb.px;
        const sy = ca.py + wrap(cb.cy - ca.cy) - cb.py;
        const sz = ca.pz + wrap(cb.cz - ca.cz) - cb.pz;
        if (Math.abs(sx) + Math.abs(sy) + Math.abs(sz) > 0.01) {
          const q = e._q || (e._q = {});
          if (A.ok && cb.vis) {
            proj(Bp.wx + sx, Bp.wy + sy, Bp.wz + sz, q);
            if (!q.ok) continue;
            q.st = Bp.st; Q = q;
          } else if (Bp.ok && ca.vis) {
            proj(A.wx - sx, A.wy - sy, A.wz - sz, q);
            if (!q.ok) continue;
            q.st = A.st; P = q;
          } else continue;
        }
      }
      if (!P.ok || !Q.ok) continue;
      e._ok = true;
      e._ax = P.x; e._ay = P.y; e._bx = Q.x; e._by = Q.y; e._m = P.m;
      const Te = (C[e.ca].T + C[e.cb].T) / 2;
      const own = e.saved || e.held || e.ghost ? 0 : clamp(1 - (e.th - Te) / 0.18, 0, 1);
      e._es = Math.max(own, (P.st + Q.st) / 2);
      e._fog = Math.min(P.fog, Q.fog) * 0.5 + (P.fog + Q.fog) * 0.25;
      e._plain = e.g >= 1 && !e.scar && e._es <= 0.02 && t - e.born > 2.5;
      e._b = Math.min(4, Math.floor(e._fog * 5));
      e._k = (e.long ? 1 : 0) + ((C[e.ca].atro + C[e.cb].atro) * 0.5 > 0.3 ? 2 : 0);
    }
    ctx.lineCap = 'round';
    const atroA = 0.6 + 0.25 * Math.sin(t * 0.45);
    for (let bk = 0; bk < 5; bk++) {
      const fm = (bk + 0.5) / 5;
      for (let kind = 0; kind < 4; kind++) {
        const isLong = kind % 2 === 1;
        const isAtro = kind >= 2;
        ctx.beginPath();
        for (let i = 0; i < E.length; i++) {
          const e = E[i];
          if (!e._ok || !e._plain || e._b !== bk || e._k !== kind) continue;
          ctx.moveTo(e._ax, e._ay);
          ctx.lineTo(e._bx, e._by);
        }
        ctx.strokeStyle = rgba(isAtro ? ATRO : LINE, lineA * fm * (isLong ? 0.55 : 1) * (isAtro ? atroA : 1));
        ctx.lineWidth = (0.5 + 0.9 * fm) * (isLong ? 0.6 : 1);
        ctx.stroke();
      }
    }
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      if (!e._ok || e._plain) continue;
      const ax = e._ax, ay = e._ay, bx = e._bx, by = e._by;
      const fg = e._fog;
      const wl = (0.5 + 0.9 * fg) * (e.long ? 0.6 : 1);
      if (e.g <= 0) {
        if (e.ghost || e.long) continue;
        ctx.strokeStyle = rgba(e._k >= 2 ? mix(GRAY, RED, 0.45) : GRAY, 0.2 * fg * fade);
        ctx.lineWidth = wl;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (bx - ax) * 0.1, ay + (by - ay) * 0.1);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (ax - bx) * 0.1, by + (ay - by) * 0.1);
        ctx.stroke();
        continue;
      }
      const eg = smooth(e.g);
      if (e.on) {
        const nw = clamp(1 - (t - e.born) / 2.5, 0, 1);
        let col = e.scar ? SCAR : (e._es > 0.02 ? mix(LINE, RED, e._es) : LINE);
        if (nw > 0 && !e.scar) col = mix(col, ACC, nw * 0.8);
        ctx.strokeStyle = rgba(col, (lineA * (e.long ? 0.55 : 1) + e._es * 0.22 + nw * 0.4) * fg);
        ctx.lineWidth = wl + nw * 0.5;
        const tx = ax + (bx - ax) * eg;
        const ty = ay + (by - ay) * eg;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        if (eg < 1) {
          ctx.fillStyle = rgba(e.scar ? SCAR : ACC, 0.95 * fg);
          ctx.beginPath();
          ctx.arc(tx, ty, 1.7 * Math.min(2.2, e._m), 0, 6.283);
          ctx.fill();
        }
      } else {
        const h = eg / 2;
        ctx.strokeStyle = rgba(mix(LINE, RED, 0.7), (lineA + 0.35 * (1 - eg)) * fg);
        ctx.lineWidth = wl;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (bx - ax) * h, ay + (by - ay) * h);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (ax - bx) * h, by + (ay - by) * h);
        ctx.stroke();
      }
    }

    // signals. their light carries a faint 7.83 Hz shimmer, kept small on purpose
    const shim = this._calm ? 1 : 0.88 + 0.12 * Math.sin(t * 2 * Math.PI * 7.83);
    for (let i = 0; i < L.sparks.length; i++) {
      const sp = L.sparks[i];
      const e = E[sp.e];
      if (!e || !e._ok || e.g < 1 || e._k >= 2 || C[e.ca].dk < 0.5) continue;
      let fr = (t * sp.sp * (1 + Tg) + sp.off) % 1;
      if (fr > 1 - Tg * sp.k) continue;
      const o = Math.sin(fr * Math.PI) * 0.9 * fade * e._fog * shim;
      let f0 = Math.max(0, fr - 0.12);
      if (sp.rev) { fr = 1 - fr; f0 = 1 - f0; }
      const hx = e._ax + (e._bx - e._ax) * fr;
      const hy = e._ay + (e._by - e._ay) * fr;
      ctx.strokeStyle = rgba(ACC, o * 0.7);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(e._ax + (e._bx - e._ax) * f0, e._ay + (e._by - e._ay) * f0);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = rgba(ACC, o);
      ctx.beginPath();
      ctx.arc(hx, hy, 1.4 * Math.min(2.2, e._m), 0, 6.283);
      ctx.fill();
    }

    // nodes
    const cp = pos[L.core];
    if (cp && cp.ok) {
      ctx.fillStyle = rgba(ACC, (0.07 + 0.11 * b) * cp.fog);
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, (12 + 9 * b) * Math.min(3, cp.m), 0, 6.283);
      ctx.fill();
    }
    for (let i = 0; i < N.length; i++) {
      const p = pos[i];
      if (!p.ok) continue;
      const n = N[i];
      const cl = C[n.c];
      const near = p.m > 2.2 ? 2.2 / p.m : 1;
      if (n.life < 0.5) {
        ctx.strokeStyle = rgba(cl.atro > 0.3 ? mix(GRAY, RED, 0.45) : GRAY, 0.5 * p.fog * fade * near);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (n.r + 1.4) * p.m, 0, 6.283);
        ctx.stroke();
        continue;
      }
      const rr = n.r * p.m * (0.85 + 0.3 * b * amp);
      const al = (0.55 + 0.45 * b * amp) * p.fog * fade * n.life * near;
      let col = i === L.core ? ACC : (n.scar ? SCAR : (p.st > 0.02 ? mix(LINE, RED, p.st) : LINE));
      if (i !== L.core && !n.scar && cl.atro > 0.05) col = mix(col, RED, 0.6 * cl.atro);
      if (dn > 0 && n.grown) {
        const wv = 0.5 + 0.5 * Math.sin(t * 1.4 - Math.hypot(p.wx - f[0], p.wy - f[1], p.wz - f[2]) * 3);
        ctx.fillStyle = rgba(ACC, 0.3 * dn * wv * p.fog);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, rr * 3.2), 0, 6.283);
        ctx.fill();
      }
      ctx.fillStyle = rgba(col, i === L.core ? 1 : al * (1 + 0.6 * dn));
      if (rr < 1.1) {
        ctx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, 6.283);
        ctx.fill();
      }
      if (n.star) {
        const len = (5 + 3 * b) * p.m;
        ctx.strokeStyle = rgba(LINE, 0.75 * p.fog * fade * near);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x - len, p.y);
        ctx.lineTo(p.x + len, p.y);
        ctx.moveTo(p.x, p.y - len);
        ctx.lineTo(p.x, p.y + len);
        ctx.stroke();
      }
    }

    // the node this visitor left
    if (L.mine) {
      for (let i = 0; i < L.mine.length; i++) {
        const q = pos[L.mine[i]];
        if (!q || !q.ok) continue;
        ctx.strokeStyle = rgba(ACC, 0.7 * q.fog);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 5 * Math.min(2.2, q.m) + 1.5 * b + 9 * dn, 0, 6.283);
        ctx.stroke();
      }
    }

    // a repair attempt: a thread reaches for the severed node, then holds or snaps
    const rp = this._rep;
    if (rp) {
      const k = clamp((now - rp.t0) / rp.dur, 0, 1);
      const e = rp.e >= 0 ? E[rp.e] : null;
      if (e && e._ok) {
        const toA = e.a === rp.n;
        const x0 = toA ? e._bx : e._ax;
        const y0 = toA ? e._by : e._ay;
        const x1 = toA ? e._ax : e._bx;
        const y1 = toA ? e._ay : e._by;
        const pr = rp.phase === 'reach' ? smooth(k) * 0.94 : 0.94 * (1 - smooth(k));
        const col = rp.phase === 'reach' ? SCAR : RED;
        const tx = x0 + (x1 - x0) * pr;
        const ty = y0 + (y1 - y0) * pr;
        ctx.strokeStyle = rgba(col, 0.95);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = rgba(col, 1);
        ctx.beginPath();
        ctx.arc(tx, ty, 2.4, 0, 6.283);
        ctx.fill();
      }
      if (k >= 1) {
        if (rp.phase === 'reach') { if (rp.done) this.resolveRepair(L, rp, t); }
        else this._rep = null;
      }
    }

    // selection ring
    if (sel && sel.n != null && pos[sel.n] && pos[sel.n].ok) {
      const q = pos[sel.n];
      ctx.strokeStyle = rgba(ACC, 0.55 + 0.3 * b);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 9 + 2 * b, 0, 6.283);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';

    // nero. he is not part of the network. he lives here.
    const ne = this._nero || (this._nero = {});
    if (ne.L !== L) { ne.L = L; ne.here = this.neroLives(seed, depth); ne.at = L.core; ne.to = -1; ne.prev = -1; ne.k = 0; ne.sit = 2; ne.lick = -9; ne.lost = 0; ne.dx = 1; ne.dy = 0; ne.ok = false; }
    if (!L.adj || L.adjN !== E.length) {
      const adj = [];
      for (let i = 0; i < N.length; i++) adj.push([]);
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        if (e.ghost || e.long) continue;
        adj[e.a].push(e.b);
        adj[e.b].push(e.a);
      }
      L.adj = adj;
      L.adjN = E.length;
    }
    const pa = ne.here ? pos[ne.at] : null;
    if (!pa || !pa.ok) {
      ne.ok = false;
      if (ne.here) ne.lost += dt;
      if (ne.lost > 2.5) {
        // he follows whoever is looking
        let bc = -1, bdist = 99;
        for (let i = 0; i < C.length; i++) {
          const d = Math.hypot(C[i].px - f[0], C[i].py - f[1], C[i].pz - f[2]);
          if (d < bdist && C[i].members.length) { bdist = d; bc = i; }
        }
        if (bc >= 0) {
          const m = C[bc].members;
          ne.at = m[Math.floor(Math.random() * m.length)];
          ne.to = -1; ne.k = 0; ne.sit = 1; ne.lost = 0;
        }
      }
    } else {
      ne.lost = 0;
      if (ne.sit > 0) {
        ne.sit -= dt;
      } else if (ne.to < 0) {
        const nb = L.adj[ne.at] || [];
        if (nb.length) {
          const goal = sel && sel.n != null && pos[sel.n] && pos[sel.n].ok ? pos[sel.n] : null;
          let pick = nb[Math.floor(Math.random() * nb.length)];
          if (goal && Math.random() < 0.85) {
            let gd = 1e9;
            for (let i = 0; i < nb.length; i++) {
              const q = pos[nb[i]];
              if (!q || !q.ok) continue;
              const d = Math.hypot(q.wx - goal.wx, q.wy - goal.wy, q.wz - goal.wz);
              if (d < gd) { gd = d; pick = nb[i]; }
            }
          } else if (nb.length > 1 && pick === ne.prev) {
            pick = nb[(nb.indexOf(pick) + 1) % nb.length];
          }
          ne.to = pick;
          ne.k = 0;
        } else {
          ne.sit = 2;
        }
      } else {
        ne.k += dt * 1.6;
        if (ne.k >= 1) {
          ne.prev = ne.at; ne.at = ne.to; ne.to = -1; ne.k = 0;
          // he sits with the broken ones, and with whatever you are looking at
          if (N[ne.at].dead || (sel && sel.n === ne.at)) ne.sit = 4 + Math.random() * 4;
          else if (Math.random() < 0.15) ne.sit = 1 + Math.random() * 2;
        }
      }
      const pa2 = pos[ne.at];
      const pb = ne.to >= 0 && pos[ne.to] && pos[ne.to].ok ? pos[ne.to] : pa2;
      const kk = smooth(ne.k);
      const hop = ne.to >= 0 ? Math.abs(Math.sin(ne.k * Math.PI * 2)) * 0.012 : 0;
      if (pa2 && pa2.ok) {
        proj(pa2.wx + (pb.wx - pa2.wx) * kk, pa2.wy + (pb.wy - pa2.wy) * kk - hop, pa2.wz + (pb.wz - pa2.wz) * kk, dp);
        ne.ok = dp.ok;
      } else {
        ne.ok = false;
      }
      if (ne.ok) {
        ne.sx = dp.x; ne.sy = dp.y;
        if (pb !== pa2) {
          const ddx = pb.x - pa2.x;
          const ddy = pb.y - pa2.y;
          const dl = Math.hypot(ddx, ddy) || 1;
          ne.dx = ddx / dl; ne.dy = ddy / dl;
        }
        const nr = Math.max(3.6, 4.4 * Math.min(2.4, dp.m));
        const na = clamp(dp.fog * 1.6, 0, 1);
        const bxn = -ne.dx;
        const byn = -ne.dy;
        // tail: a wavy line, like his coat. it wags.
        const wag = Math.sin(t * (ne.sit > 0 ? 9 : 5)) * 0.7;
        ctx.strokeStyle = rgba([233, 226, 210], 0.8 * na);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ne.sx + bxn * nr, ne.sy + byn * nr);
        for (let j = 1; j <= 6; j++) {
          const u = j / 6;
          const off = Math.sin(u * 5 + t * 6) * nr * 0.28 + wag * nr * u * 0.9;
          ctx.lineTo(ne.sx + bxn * nr * (1 + u * 1.5) - byn * off, ne.sy + byn * nr * (1 + u * 1.5) + bxn * off);
        }
        ctx.stroke();
        // body: black, because that is what his name means
        ctx.fillStyle = rgba([4, 4, 6], na);
        ctx.beginPath();
        ctx.arc(ne.sx, ne.sy, nr, 0, 6.283);
        ctx.fill();
        ctx.strokeStyle = rgba([233, 226, 210], 0.85 * na);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // tongue, spotted
        const lk = t - ne.lick;
        if (lk >= 0 && lk < 1.4) {
          const ext = Math.sin((lk / 1.4) * Math.PI);
          const tx = ne.sx + ne.dx * nr * (1 + 0.55 * ext);
          const ty = ne.sy + ne.dy * nr * (1 + 0.55 * ext);
          ctx.fillStyle = rgba([229, 138, 160], na);
          ctx.beginPath();
          ctx.arc(tx, ty, nr * 0.42, 0, 6.283);
          ctx.fill();
          ctx.fillStyle = rgba([40, 30, 40], na);
          ctx.fillRect(tx - nr * 0.2, ty - nr * 0.1, nr * 0.16, nr * 0.16);
          ctx.fillRect(tx + nr * 0.06, ty + nr * 0.05, nr * 0.14, nr * 0.14);
        }
      }
    }

    const bandA = 0.05 + 0.16 * Tg;
    const bandY = L.bandY * ch + Math.sin(t * 0.2) * 6;
    const bandH = 5 + Tg * 9;
    ctx.fillStyle = rgba([72, 84, 255], bandA);
    ctx.fillRect(0, bandY, cw, bandH);
    ctx.fillStyle = rgba([150, 160, 255], bandA * 1.3);
    ctx.fillRect(0, bandY + bandH / 2, cw, 1);

    this._ripples = (this._ripples || []).filter((rpl) => now - rpl.t0 < 900);
    for (let i = 0; i < this._ripples.length; i++) {
      const rpl = this._ripples[i];
      const age = (now - rpl.t0) / 900;
      ctx.strokeStyle = rgba(rpl.c, (1 - age) * 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rpl.x, rpl.y, 6 + (1 - Math.pow(1 - age, 3)) * 46, 0, 6.283);
      ctx.stroke();
    }

    if (veil > 0) {
      ctx.fillStyle = rgba(BG, veil);
      ctx.fillRect(0, 0, cw, ch);
    }

    // keep the counts current
    this._frame++;
    if (this._frame % 40 === 0) {
      if (!this._idled && now - (this._touchAt || this._t0) > 469800) { this._idled = true; this.observe('i:783'); }
      this.stats();
      if (!s.done && this._tot.disc > 0 && this._tot.sev === 0) {
        this._doneAt = now;
        this.setState({ done: true, doneOpen: true, sel: null, rep: null, tick: this._frame });
        if (!this._forced) this.observe('w:7.83');
      } else {
        this.setState({ tick: this._frame });
      }
    }
  }

  fragment(seed, depth) {
    const pool = [
      'it remembers the shape of whoever looked last',
      'signal received from a node that was never built',
      'we stopped labeling them after the fourth layer',
      'the breathing started before we switched it on',
      'every path here has been walked once already',
      'subject zero did not come back up',
      'there is no bottom. there is only further',
      'coordinates 0.000, 0.000. again.',
      'it was quieter before you touched it',
      'the archive is not lost. it is listening'
    ];
    const r = this.rng(seed ^ 0x9e37);
    const pad = (v) => (v < 10 ? '0' : '') + v;
    if (depth === 7 && seed % 5 === 0) {
      return { text: 'you have been here before.', code: 'N-0000', time: '—' };
    }
    let text = pool[Math.floor(r() * pool.length)];
    let code = 'N-' + (1000 + (seed % 9000));
    let time = (2031 + Math.floor(r() * 40)) + '.' + pad(1 + Math.floor(r() * 12)) + '.' + pad(1 + Math.floor(r() * 28)) + ' ' + pad(Math.floor(r() * 24)) + ':' + pad(Math.floor(r() * 60));
    if (depth >= 9) {
      const dots = [];
      const c = 3 + Math.floor(r() * 6);
      for (let i = 0; i < c; i++) dots.push('·');
      text = dots.join('  ');
      code = 'N-????';
      time = '----.--.-- --:--';
    } else if (depth >= 6) {
      const words = text.split(' ').filter((w) => w.length > 3);
      const w = words[Math.floor(r() * words.length)] || 'further';
      const reps = [];
      const c = 3 + Math.floor(r() * 3);
      for (let i = 0; i < c; i++) reps.push(w);
      text = reps.join('\n');
      code = 'N-????';
      time = '----.--.-- --:--';
    } else if (depth >= 3) {
      const p = (depth - 2) * 0.14;
      text = text.split('').map((ch) => (ch !== ' ' && r() < p ? '_' : ch)).join('');
    }
    return { text: text, code: code, time: time };
  }

  // exploring is how the record grows: touching a part nobody has found adds it
  discover(L, c) {
    const cl = L.clusters[c];
    if (!cl || cl.disc) return 0;
    cl.disc = true;
    if (L.key) this.api('discover', { layer: L.key, cluster: c });
    let n = 0;
    for (let i = 0; i < L.edges.length; i++) {
      if (!L.edges[i].ghost && L.edges[i].ca === c) n++;
    }
    return n;
  }

  select(c, n) {
    const L = this._cur;
    if (!L) return;
    const found = this.discover(L, c);
    this.stats();
    this.setState({ sel: { c: c, n: n, found: found }, rep: null, neroOpen: false });
    if (found > 0) { this._myFound = (this._myFound || 0) + 1; this.observe('f:' + this._myFound); }
    const nd = n != null ? L.nodes[n] : null;
    if (nd) { const what = 'g:' + ((this.state || {}).seed || 4417) + ':' + n; setTimeout(() => this.observe(what), 80); }
    if (nd && nd.mine) {
      const marks = [1, 3, 7, 12, 20, 50];
      for (let k = 0; k < marks.length; k++) if ((this._myHeld || 0) >= marks[k]) this.observe('m:' + marks[k]);
    }
  }

  // one visitor, one new node, joined to what is already there
  grow(L, idx, cIdx, instant, mine) {
    const r = this.rng(this.hash(idx * 7919 + 13));
    const C = L.clusters;
    const N = L.nodes;
    const c = cIdx != null ? cIdx : Math.floor(r() * C.length);
    const cl = C[c];
    const mem = cl.members;
    if (!mem.length) return -1;
    const p = mem[Math.floor(r() * mem.length)];
    const P = N[p];
    const a = 0.075;
    const dx = r() - 0.5, dy = r() - 0.5, dz = r() - 0.5;
    const dl = Math.hypot(dx, dy, dz) || 1;
    const len = a * (0.9 + r() * 0.7);
    const n = {
      c: c, lx: P.lx + dx / dl * len, ly: P.ly + dy / dl * len, lz: P.lz + dz / dl * len,
      r: 1 + r() * 1.2, ph: r() * 6.283, sp: 0.2 + r() * 0.4,
      th: 9, star: false,
      dead: false, life: 0, scar: false, saved: false, grown: true, mine: !!mine
    };
    n.dead = !!instant && cl.T > n.th;
    n.life = instant && !n.dead ? 1 : 0;
    N.push(n);
    const ni = N.length - 1;
    const mk = (q, ghost, keep) => {
      const e = {
        a: q, b: ni, ca: N[q].c, cb: c,
        th: ghost ? 0.1 + r() * 0.75 : 0.35 + r() * 0.8,
        wa: 0.03 + r() * 0.06, wf: 0.09 + r() * 0.16, wp: r() * 6.283,
        on: false, g: 0, scar: false, deep: false, saved: !!keep, long: false, ghost: !!ghost, born: -99
      };
      if (instant) {
        const ends = N[q].dead || n.dead;
        e.on = !ends && cl.T < e.th;
        e.g = e.on ? 1 : 0;
        e.deep = !e.on && (ends || cl.T - e.th > e.wa);
      }
      L.edges.push(e);
    };
    mk(p, false, !instant);
    let b1 = -1, d1 = 9, b2 = -1, d2 = 9;
    for (let k = 0; k < mem.length; k++) {
      const i = mem[k];
      if (i === p) continue;
      const o = N[i];
      const d = Math.hypot(o.lx - n.lx, o.ly - n.ly, o.lz - n.lz);
      if (d < d1) { b2 = b1; d2 = d1; b1 = i; d1 = d; } else if (d < d2) { b2 = i; d2 = d; }
    }
    if (b1 >= 0 && d1 < a * 2.4 && r() < 0.7) mk(b1, false, false);
    if (b2 >= 0 && d2 < a * 3 && r() < 0.6) mk(b2, true, false);
    mem.push(ni);
    if (mine) (L.mine = L.mine || []).push(ni);
    return ni;
  }

  // ---- the shared network ----
  api(path, body) {
    const opt = body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' };
    return fetch('/api/nero/' + path, opt).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  }

  recall(k, d) {
    try { const v = localStorage.getItem('nero.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }

  remember(k, v) {
    try { localStorage.setItem('nero.' + k, JSON.stringify(v)); } catch (e) {}
  }

  async boot() {
    let me = this.recall('v', null);
    if (typeof me !== 'number') {
      const d = await this.api('visit', {});
      if (d && typeof d.v === 'number') { me = d.v; this._fresh = true; this.remember('v', me); } else me = null;
    }
    this._me = me;
    const wait = new Promise((res) => setTimeout(() => res(null), 4000));
    const d = await Promise.race([this.api('state?layer=4417%3A0'), wait]);
    this.applyWorld(d);
    if (this._visitors == null) this._visitors = me != null ? me + 1 : 0;
    this._boot = d;
    const now = performance.now();
    this._t0 = now; this._last = now;
    if (this._tr) this._tr.t0 = now;
    this._ready = true;
    this.observe('h:' + new Date().getHours());
  }

  // everyone who has ever come here, in the order they came
  growTo(L, n, instant) {
    L.grownTo = L.grownTo || 0;
    L.vnode = L.vnode || {};
    while (L.grownTo < n) {
      const v = L.grownTo;
      L.vnode[v] = this.grow(L, v, null, instant, v === this._me);
      L.grownTo++;
    }
  }

  arrive() {
    const L0 = this._layers && this._layers['4417:0'];
    if (!L0) return;
    this.growTo(L0, this._visitors || 0, false);
    const ni = this._me != null && L0.vnode ? L0.vnode[this._me] : undefined;
    if (this._fresh && ni != null && ni >= 0) {
      this.discover(L0, L0.nodes[ni].c); // arriving is not the same as finding
      this.setState({ arrived: true });
      this.select(L0.nodes[ni].c, ni); // the camera finds the node you left
    }
  }

  applyWorld(d) {
    if (!d) return;
    if (Array.isArray(d.world)) {
      const W = this.world();
      d.world.forEach((v, i) => {
        if (W.regions[i] && typeof v === 'number' && isFinite(v)) W.regions[i].score = Math.max(0, Math.min(1, v));
      });
    }
    if (typeof d.visitors === 'number') this._visitors = d.visitors;
  }

  applyShared(L, d, t, instant) {
    if (!d || !L) return;
    if (Array.isArray(d.found)) d.found.forEach((c) => { const cl = L.clusters[c]; if (cl) cl.disc = true; });
    if (!Array.isArray(d.held)) return;
    const now = performance.now();
    const keep = {};
    d.held.forEach((i) => { keep[i] = true; });
    for (let i = 0; i < L.edges.length; i++) {
      const e = L.edges[i];
      if (e.ghost) continue;
      if (keep[i]) {
        if (!e.held) { this.hold(L, i, t, instant); this.reviveCheck(L, e.a); this.reviveCheck(L, e.b); }
      } else if (e.held && !this._forced && !(e.mineAt && now - e.mineAt < 90000)) {
        e.held = false; // the world took it back
      }
    }
  }

  sync(t, key) {
    if (this._syncing) return;
    this._syncing = true;
    this._syncKey = key;
    this._lastSync = t;
    this.api('state?layer=' + encodeURIComponent(key)).then((d) => {
      this._syncing = false;
      if (!d) return;
      this.applyWorld(d);
      const L0 = this._layers && this._layers['4417:0'];
      if (L0 && this._arriveAt == null) this.growTo(L0, this._visitors || 0, false);
      const L = this._layers && this._layers[key];
      if (L) this.applyShared(L, d, (performance.now() - this._t0) / 1000, false);
      this.stats();
      this.setState({ tick: -2 });
    });
  }

  repairChance(T) {
    return Math.max(0.15, Math.min(0.9, 1.05 - T));
  }

  hold(L, ei, tsec, instant) {
    const e = L.edges[ei];
    if (!e) return;
    e.held = true;
    e.scar = true;
    e.deep = false;
    if (instant) { e.on = true; e.g = 1; e.born = tsec; }
  }

  reviveCheck(L, ni) {
    const n = L.nodes[ni];
    if (!n || !n.dead) return false;
    for (let i = 0; i < L.edges.length; i++) {
      const e = L.edges[i];
      if (!e.ghost && (e.a === ni || e.b === ni) && !e.held) return false;
    }
    n.saved = true;
    n.dead = false;
    n.scar = true;
    return true;
  }

  attemptRepair() {
    const L = this._cur;
    const s = this.state || {};
    const sel = s.sel;
    if (!L || !sel || sel.n == null || this._rep) return;
    const n = L.nodes[sel.n];
    if (!n || !n.dead) return;
    let ei = -1;
    for (let i = 0; i < L.edges.length; i++) {
      const e = L.edges[i];
      if (!e.ghost && !e.held && (e.a === sel.n || e.b === sel.n)) { ei = i; break; }
    }
    const rp = { n: sel.n, e: ei, phase: 'reach', t0: performance.now(), dur: 1600, done: false, result: false };
    this._rep = rp;
    if (ei >= 0) {
      const region = L.clusters[L.edges[ei].ca].region;
      this.api('repair', { layer: L.key, edge: ei, region: region }).then((d) => { rp.result = !!(d && d.held); rp.done = true; });
    } else {
      rp.done = true;
    }
    this.setState({ rep: { n: sel.n, status: 'run' } });
  }

  resolveRepair(L, rp, tsec) {
    if (!rp.result) {
      this._rep = { n: rp.n, e: rp.e, phase: 'snap', t0: performance.now(), dur: 500 };
      this.setState({ rep: { n: rp.n, status: 'failed' } });
      return;
    }
    this._rep = null;
    if (rp.e >= 0) { this.hold(L, rp.e, tsec, true); L.edges[rp.e].mineAt = performance.now(); }
    this._myHeld = (this._myHeld || 0) + 1;
    this.remember('held', this._myHeld);
    const healed = this.reviveCheck(L, rp.n);
    this.stats();
    this.setState({ rep: { n: rp.n, status: healed ? 'healed' : 'held' } });
  }

  // the number a node answers to
  code(seed, depth, n) {
    const L = this._cur;
    if (depth === 0 && L && n === L.core) return 4417;
    return 1000 + (this.hash(seed + n) % 9000);
  }

  // he is in very few places
  neroLives(seed, depth) {
    if (this._neroForce) return true;
    return depth >= 1 && this.hash((seed ^ 0x4e45524f) >>> 0) % 89 === 0;
  }

  // nothing calls this.
  keepers() {
    return [4417, 4909, 3660];
  }

  observe(obs) {
    this._tried = this._tried || {};
    if (this._tried[obs]) return false;
    this._tried[obs] = true;
    this.api('open', { obs: obs }).then((d) => {
      if (d && typeof d.text === 'string' && d.text) {
        (this._q = this._q || []).push(d.text);
        this.setState({ secretTick: Date.now() });
      }
    });
    return true;
  }

  petNero() {
    const ne = this._nero;
    if (!ne) return;
    ne.lick = (performance.now() - this._t0) / 1000;
    ne.sit = Math.max(ne.sit || 0, 3);
    const pets = ((this.state || {}).nero || 0) + 1;
    this.setState({ nero: pets, neroOpen: true, sel: null, rep: null });
    if (!this._neroForce) this.observe('n:' + pets);
  }

  // test only: mend every connection at once, to see the ending
  healAll() {
    this._forced = true;
    const layers = this._layers || {};
    Object.keys(layers).forEach((k) => {
      const L = layers[k];
      L.nodes.forEach((n) => {
        if (n.dead) { n.dead = false; n.scar = true; }
        n.saved = true;
      });
      L.edges.forEach((e) => {
        if (e.ghost) return;
        if (!e.on || e.deep) { e.held = true; e.scar = true; e.deep = false; } else { e.saved = true; }
      });
    });
    this.stats();
    this.setState({ tick: -1 });
  }

  dive(i) {
    if (this._tr) return;
    const L = this._cur;
    const s = this.state || {};
    const seed = s.seed || 4417;
    const depth = s.depth || 0;
    const region = L && L.nodes[i] ? L.clusters[L.nodes[i].c].region : null;
    const ns = this.hash(seed * 31 + i + 7);
    const path = (s.path || []).concat([{ seed: seed, depth: depth, region: s.region == null ? null : s.region, code: this.code(seed, depth, i) }]);
    this._tr = {
      dir: 'in', phase: 'leave', t0: performance.now(), dur: 1200, node: i,
      commit: () => {
        this.setState({ seed: ns, depth: depth + 1, region: region, path: path, frag: this.fragment(ns, depth + 1), sel: null, rep: null });
      }
    };
  }

  ascend() {
    if (this._tr) return;
    const s = this.state || {};
    const path = (s.path || []).slice();
    const prev = path.pop();
    if (!prev) return;
    this._tr = {
      dir: 'out', phase: 'leave', t0: performance.now(), dur: 1000,
      commit: () => this.setState({ seed: prev.seed, depth: prev.depth, region: prev.region, path: path, frag: prev.depth ? this.fragment(prev.seed, prev.depth) : null, sel: null, rep: null })
    };
  }

  surface() {
    if (this._tr) return;
    this._tr = {
      dir: 'out', phase: 'leave', t0: performance.now(), dur: 1000,
      commit: () => this.setState({ seed: 4417, depth: 0, region: null, path: [], frag: null, sel: null, rep: null })
    };
  }

  point(e) {
    const cv = this._cv;
    if (!cv) return null;
    const rect = cv.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (cv.clientWidth / (rect.width || 1)),
      y: (e.clientY - rect.top) * (cv.clientHeight / (rect.height || 1))
    };
  }

  down(e) {
    this._touchAt = performance.now();
    const p = this.point(e);
    if (!p) return;
    this._ptrs = this._ptrs || {};
    const first = Object.keys(this._ptrs).length === 0;
    this._ptrs[e.pointerId] = p;
    if (first) { this._moved = false; this._travel = 0; } else { this._moved = true; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {}
  }

  move(e) {
    const ps = this._ptrs || {};
    const old = ps[e.pointerId];
    if (!old) return;
    const p = this.point(e);
    if (!p) return;
    const ids = Object.keys(ps);
    if (ids.length === 1) {
      const dx = p.x - old.x;
      const dy = p.y - old.y;
      this._travel += Math.abs(dx) + Math.abs(dy);
      if (this._travel > 8) {
        this._moved = true;
        this._ty += dx * 0.006;
        this._tp = Math.max(-1.1, Math.min(1.1, this._tp + dy * 0.006));
      }
    } else if (ids.length === 2) {
      const oid = ids[0] === String(e.pointerId) ? ids[1] : ids[0];
      const o = ps[oid];
      const d0 = Math.hypot(old.x - o.x, old.y - o.y);
      const d1 = Math.hypot(p.x - o.x, p.y - o.y);
      if (d0 > 0 && d1 > 0) this._tuz = Math.max(0.45, Math.min(1.25, this._tuz * d0 / d1));
    }
    ps[e.pointerId] = p;
  }

  up(e) {
    const ps = this._ptrs || {};
    const had = ps[e.pointerId];
    delete ps[e.pointerId];
    if (had && !this._moved && Object.keys(ps).length === 0) this.tap(e);
  }

  cancel(e) {
    const ps = this._ptrs || {};
    delete ps[e.pointerId];
  }

  wheel(e) {
    this._tuz = Math.max(0.45, Math.min(1.25, this._tuz * Math.exp(e.deltaY * 0.0012)));
  }

  tap(e) {
    if (this._tr) return;
    const p = this.point(e);
    const L = this._cur;
    if (!p || !L || !this._pos) return;
    const ne = this._nero;
    if (ne && ne.ok && Math.hypot(ne.sx - p.x, ne.sy - p.y) < 24) {
      this.petNero();
      return;
    }
    let best = -1;
    let bd = 30 * 30;
    for (let i = 0; i < this._pos.length; i++) {
      const q = this._pos[i];
      if (!q || !q.ok || q.hf < 0.2) continue;
      const d = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y);
      if (d < bd) { bd = d; best = i; }
    }
    const dead = best >= 0 && L.nodes[best].dead;
    this._ripples.push({ x: p.x, y: p.y, t0: performance.now(), c: dead ? [214, 170, 98] : [200, 206, 240] });
    if (best < 0) {
      if ((this.state || {}).sel) this.setState({ sel: null, rep: null });
      return;
    }
    this.select(L.nodes[best].c, best);
  }

  renderVals() {
    const s = this.state || {};
    const L = this._cur;
    const depth = s.depth || 0;
    const frag = s.frag;
    const bias = s.bias == null ? 0 : s.bias;
    const sel = s.sel || null;
    const fmt = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    this._ref = this._ref || ((el) => { if (el) this._cv = el; });

    let hasNode = false, nodeCode = '', nodeStatus = '', nodeDead = false, nodeNote = '', nodeThreads = '';
    let canRepair = false, canDive = false;
    let diveTarget = -1;
    if (sel && L && sel.n != null && L.nodes[sel.n]) {
      const n = L.nodes[sel.n];
      const rst = s.rep && s.rep.n === sel.n ? s.rep.status : '';
      hasNode = true;
      nodeCode = 'NODE N-' + this.code(s.seed || 4417, depth, sel.n);
      nodeDead = !!n.dead;
      nodeStatus = n.dead ? 'severed' : (n.mine ? 'yours' : (n.scar ? 'repaired' : (n.grown ? 'left by a visitor' : 'alive')));
      if (sel.found) nodeNote = 'nobody had found this part. ' + fmt(sel.found) + ' connections added to the record.';
      if (nodeDead) {
        const own = L.edges.filter((e) => !e.ghost && (e.a === sel.n || e.b === sel.n));
        const held = own.filter((e) => e.held).length;
        nodeThreads = 'threads holding: ' + held + ' of ' + own.length;
        if (rst === 'run') nodeNote = 'reaching.';
        else if (rst === 'failed') nodeNote = 'it did not hold.';
        else if (rst === 'held') nodeNote = 'it held.';
        canRepair = rst !== 'run';
      } else {
        if (rst === 'healed') nodeNote = 'the last thread held. it is back, and the mark stays.';
        diveTarget = sel.n;
      }
      canDive = diveTarget >= 0;
    }
    const tot = this._tot || { sev: 0, rep: 0, disc: 0 };

    return {
      cvRef: this._ref,
      accent: this.props.accent ?? '#9fb0ff',
      down: (e) => this.down(e),
      move: (e) => this.move(e),
      up: (e) => this.up(e),
      cancel: (e) => this.cancel(e),
      wheel: (e) => this.wheel(e),
      depthLabel: (depth < 10 ? '0' : '') + depth,
      hz: (this._hz == null ? 7.83 : this._hz).toFixed(2),
      showTest: !!s.showTest && !!this._preview,
      toggleTest: () => this.setState({ showTest: !s.showTest }),
      biasVal: bias,
      biasLabel: (bias > 0 ? '+' : '') + (bias / 100).toFixed(2),
      setBias: (e) => this.setState({ bias: Number(e.target.value) }),
      visitors: this._visitors || 0,
      showHint: depth === 0 && !frag && !hasNode,
      hintText: s.arrived ? 'you arrived, and the network grew by one. your node is ringed. touch a node. drag to turn it.' : 'touch a node. drag to turn it.',
      cntSev: fmt(tot.sev),
      cntRep: fmt(tot.rep),
      cntDisc: fmt(tot.disc),
      hasNode: hasNode,
      nodeCode: nodeCode,
      nodeStatus: nodeStatus,
      nodeDead: nodeDead,
      nodeThreads: nodeThreads,
      hasNote: !!nodeNote,
      nodeNote: nodeNote,
      canRepair: canRepair,
      attempt: () => this.attemptRepair(),
      canDive: canDive,
      goDeeper: () => { if (diveTarget >= 0) this.dive(diveTarget); },
      closeNode: () => this.setState({ sel: null, rep: null }),
      healAll: () => this.healAll(),
      callNero: () => { this._neroForce = true; this._nero = null; },
      showSecret: !!(this._q && this._q.length),
      secretText: this._q && this._q.length ? this._q[0] : '',
      closeSecret: () => { if (this._q) this._q.shift(); this.setState({ secretTick: Date.now() }); },
      showDone: !!s.done && !!s.doneOpen,
      closeDone: () => this.setState({ doneOpen: false }),
      doneLine2: fmt(this._visitors || 0) + ' strangers. ' + fmt(tot.rep) + ' repairs. none of them knew each other.',
      doneLine3: (this._myHeld || 0) > 0
        ? 'one of them was you. ' + this._myHeld + (this._myHeld === 1 ? ' of those threads is yours.' : ' of those threads are yours.')
        : 'one of them was you. you were here when it happened.',
      showNero: !!s.neroOpen && !hasNode,
      closeNero: () => this.setState({ neroOpen: false }),
      neroText: (s.nero || 0) >= 4 ? 'black coat. spotted tongue. good boy.' : ((s.nero || 0) >= 2 ? 'he sits with the broken ones.' : 'he is not part of the network. he lives here.'),
      canAscend: depth > 0,
      ascend: () => this.ascend(),
      surface: () => this.surface()
    };
  }
}

(function () {
  const $ = (id) => document.getElementById(id);
  const comp = new Component();
  comp.props = { accent: '#9fb0ff', breath: 7.83 };
  const host = location.hostname;
  // the test panel exists only on branch previews (name.project.pages.dev) and on your own machine
  comp._preview = /^[^.]+\.[^.]+\.pages\.dev$/.test(host) || host === 'localhost' || host === '127.0.0.1';
  comp._calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cv = $('net');
  comp._cv = cv;

  let vals = {};
  let queued = false;
  const show = (id, on) => { const el = $(id); if (el && el.hidden === !!on) el.hidden = !on; };
  const text = (id, v) => { const el = $(id); const s = v == null ? '' : String(v); if (el && el.textContent !== s) el.textContent = s; };
  function render() {
    queued = false;
    vals = comp.renderVals();
    text('depth', vals.depthLabel);
    text('hz', vals.hz);
    show('test', vals.showTest);
    if (vals.showTest) {
      const b = $('bias');
      if (document.activeElement !== b) b.value = vals.biasVal;
      text('bias-label', vals.biasLabel);
      text('visitors', vals.visitors);
    }
    show('done', vals.showDone);
    text('done-2', vals.doneLine2);
    text('done-3', vals.doneLine3);
    show('nero', vals.showNero);
    text('nero-text', vals.neroText);
    show('secret', vals.showSecret);
    text('secret-text', vals.secretText);
    show('node', vals.hasNode);
    text('node-head', vals.nodeCode + ' · ' + vals.nodeStatus);
    show('node-threads', vals.nodeDead);
    text('node-threads', vals.nodeThreads);
    show('node-note', vals.hasNote);
    text('node-note', vals.nodeNote);
    show('repair', vals.canRepair);
    show('deeper', vals.canDive);
    show('hint', vals.showHint);
    text('hint', vals.hintText);
    text('cnt-sev', vals.cntSev);
    text('cnt-rep', vals.cntRep);
    text('cnt-disc', vals.cntDisc);
    show('nav', vals.canAscend);
  }
  comp._onChange = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };

  const click = (id, name) => { const el = $(id); if (el) el.addEventListener('click', (e) => { const f = vals[name]; if (typeof f === 'function') f(e); }); };
  click('close-done', 'closeDone');
  click('close-nero', 'closeNero');
  click('close-secret', 'closeSecret');
  click('close-node', 'closeNode');
  click('repair', 'attempt');
  click('deeper', 'goDeeper');
  click('ascend', 'ascend');
  click('surface', 'surface');
  click('heal', 'healAll');
  click('call', 'callNero');
  $('bias').addEventListener('input', (e) => { if (vals.setBias) vals.setBias(e); });
  $('mark').addEventListener('click', (e) => {
    if (!comp._preview) return; // on lazarai.io the mark leads home
    e.preventDefault();
    if (vals.toggleTest) vals.toggleTest();
  });

  cv.addEventListener('pointerdown', (e) => comp.down(e));
  cv.addEventListener('pointermove', (e) => comp.move(e));
  cv.addEventListener('pointerup', (e) => comp.up(e));
  cv.addEventListener('pointercancel', (e) => comp.cancel(e));
  cv.addEventListener('wheel', (e) => comp.wheel(e), { passive: true });

  comp.componentDidMount();
  render();
  window.addEventListener('pagehide', () => comp.componentWillUnmount());
})();
