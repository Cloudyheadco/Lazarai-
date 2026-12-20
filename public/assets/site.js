/* Lazarai site script: shared by every page. Each block checks for its own elements, so pages only run what they contain. */
(function(){
  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = v => Math.min(Math.max(v, 0), 1);
  let velocity = 0;

  /* ---------- matrix rain ---------- */
  const cv = document.getElementById('rain');
  if (cv){
    const cx = cv.getContext('2d');
    const glyphs = 'ラザロアイウエオカキクケコサシスセソ0123456789ABCDEF<>/{}#$'.split('');
    let W, H, cols, drops, fs, lastStep = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr,0,0,dpr,0,0);
      fs = W < 600 ? 13 : 15;
      cols = Math.ceil(W / fs);
      drops = Array.from({length: cols}, () => Math.random() * -H / fs);
      cx.fillStyle = '#FAFCFF'; cx.fillRect(0,0,W,H);
    };
    const frame = t => {
      if (!reduce){ requestAnimationFrame(frame); if (t - lastStep < 70) return; lastStep = t; }
      cx.fillStyle = 'rgba(250,252,255,0.14)';
      cx.fillRect(0,0,W,H);
      cx.font = fs + 'px "JetBrains Mono", monospace';
      const speed = 0.5 + Math.min(Math.abs(velocity) * 0.01, 0.6);
      for (let i = 0; i < cols; i++){
        if (i % 2) continue;
        const y = drops[i] * fs;
        cx.fillStyle = 'rgba(31,111,235,0.55)';
        cx.fillText(glyphs[(Math.random() * glyphs.length) | 0], i * fs, y);
        if (y > H && Math.random() > 0.985) drops[i] = Math.random() * -30;
        drops[i] += speed * (0.6 + (i % 5) * 0.1);
      }
      velocity *= 0.92;
    };
    size(); addEventListener('resize', size);
    if (reduce){ for (let k = 0; k < 80; k++) frame(0); } else requestAnimationFrame(frame);
  }

  /* ---------- mobile menu ---------- */
  const menuBtn = document.getElementById('menu-btn'), menu = document.getElementById('menu');
  if (menuBtn && menu){
    const setOpen = open => { menu.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    menuBtn.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
    menu.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
  }

  /* ---------- definition words (home) ---------- */
  const rv = document.getElementById('reveal'), defineSec = document.getElementById('define');
  let words = [];
  if (rv){
    const hot = (rv.dataset.hot || '').split('|');
    rv.innerHTML = rv.textContent.trim().split(/\s+/).map(w =>
      '<span class="w' + (hot.includes(w) ? ' hot-candidate' : '') + '">' + w + '</span>').join(' ');
    words = [...rv.querySelectorAll('.w')];
  }

  /* ---------- stacked cards, ticker ---------- */
  const layers = [...document.querySelectorAll('.layer')];
  const tk = document.getElementById('ticker');
  let tx = 0;
  if (tk){
    const names = ['OpenAI','Anthropic','Google Gemini','Microsoft Copilot','Perplexity'];
    tk.innerHTML = names.concat(names, names, names).map(b => '<span>' + b + '</span>').join('');
    const tick = () => {
      tx -= 0.5 + Math.min(Math.abs(velocity) * 0.05, 6);
      const half = tk.scrollWidth / 2;
      if (-tx > half) tx += half;
      tk.style.transform = 'translateX(' + tx + 'px)';
      requestAnimationFrame(tick);
    };
    if (!reduce) requestAnimationFrame(tick);
  }

  /* ---------- reveals ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.12});
  document.querySelectorAll('.rv').forEach(el => io.observe(el));

  /* ---------- scroll-driven state ---------- */
  const bar = document.getElementById('bar'), header = document.getElementById('top');
  const root = document.documentElement, heroEl = document.getElementById('hero');
  const lerpRGB = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
  let lastY = scrollY;

  function update(y){
    const max = root.scrollHeight - innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
    if (header) header.classList.toggle('scrolled', y > 8);
    if (heroEl) heroEl.style.setProperty('--hs', clamp01(y / (heroEl.offsetHeight * 0.9)).toFixed(3));

    if (defineSec){
      // words light up across the pinned scroll, and the page fades to night and back
      const r = defineSec.getBoundingClientRect(), vh = innerHeight;
      const p = clamp01(-r.top / (r.height - vh));
      const lit = Math.min(p * 1.45, 1) * (words.length + 2);
      words.forEach((w, i) => {
        const o = clamp01(lit - i);
        w.style.setProperty('--o', (0.22 + o * 0.78).toFixed(3));
        if (w.classList.contains('hot-candidate')) w.classList.toggle('hot', o > 0.9);
      });
      const k = Math.min(clamp01((vh * 0.7 - r.top) / (vh * 0.7)), clamp01((r.bottom - vh * 0.95) / (vh * 0.55)));
      const dk = k * k * (3 - 2 * k);
      root.style.setProperty('--dk', dk.toFixed(3));
      document.body.classList.toggle('cinema', dk > 0.08);
      defineSec.style.setProperty('--def-ink', lerpRGB([10,26,47], [234,242,253], dk));
      defineSec.style.setProperty('--def-soft', lerpRGB([74,91,115], [150,172,204], dk));
      defineSec.style.setProperty('--def-hot', lerpRGB([31,111,235], [125,196,255], dk));
    }

    // earlier cards shrink as later ones slide over them
    layers.forEach((l, i) => {
      const next = layers[i + 1];
      if (!next) return;
      const nr = next.getBoundingClientRect(), lr = l.getBoundingClientRect();
      const cover = clamp01((lr.bottom - nr.top) / lr.height);
      l.style.transform = 'scale(' + (1 - cover * 0.06).toFixed(4) + ')';
      l.style.filter = 'brightness(' + (1 - cover * 0.08).toFixed(3) + ')';
    });

    velocity += (y - lastY); lastY = y;
  }

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!reduce && window.Lenis){
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
    lenis.on('scroll', e => update(e.scroll));
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  } else {
    addEventListener('scroll', () => update(scrollY), {passive:true});
  }
  const goTo = t => lenis ? lenis.scrollTo(t, {offset:-64, duration:1.4}) : t.scrollIntoView({behavior: reduce ? 'auto' : 'smooth'});
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const t = document.querySelector(a.getAttribute('href'));
    if (!t) return; e.preventDefault(); goTo(t);
  }));
  update(scrollY);
  addEventListener('resize', () => update(scrollY));

  /* ---------- light that follows the pointer ---------- */
  layers.forEach(l => l.addEventListener('pointermove', e => {
    const b = l.getBoundingClientRect();
    l.style.setProperty('--mx', (e.clientX - b.left) + 'px');
    l.style.setProperty('--my', (e.clientY - b.top) + 'px');
  }));
  const glowEl = document.getElementById('glow');
  if (glowEl && !reduce && matchMedia('(hover: hover)').matches){
    let gx = innerWidth / 2, gy = innerHeight / 3, px = gx, py = gy, seen = false;
    addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; if (!seen){ seen = true; glowEl.style.opacity = 1; } }, {passive:true});
    (function follow(){ gx += (px - gx) * 0.08; gy += (py - gy) * 0.08; glowEl.style.transform = 'translate3d(' + (gx - 260) + 'px,' + (gy - 260) + 'px,0)'; requestAnimationFrame(follow); })();
  }

  /* ---------- Syracuse clock ---------- */
  const clock = document.getElementById('clock');
  if (clock){
    let fmt; try { fmt = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false}); } catch (e) {}
    const tickClock = () => { if (fmt) clock.textContent = fmt.format(new Date()); };
    tickClock(); setInterval(tickClock, 1000);
  }

  /* ---------- living network: connections form, hold, and sever ---------- */
  document.querySelectorAll('canvas[data-net]').forEach(net => {
    const cx = net.getContext('2d');
    const C = net.dataset.net === 'dark'
      ? {link:'92,200,255', node:'191,233,255', cut:'255,112,112', spark:'255,255,255'}
      : {link:'31,111,235', node:'31,111,235', cut:'214,84,84', spark:'31,111,235'};
    let W = 0, H = 0, R = 120, nodes = [], links = [], visible = false, running = false, last = 0, acc = 0, mx = -999, my = -999;
    const rnd = Math.random;
    const linked = (a, b) => links.some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    function form(instant, from){
      const a = from || nodes[(rnd() * nodes.length) | 0];
      const near = nodes.filter(b => b !== a && dist(a, b) < R && !linked(a, b));
      if (!near.length) return;
      links.push({a, b: near[(rnd() * near.length) | 0], p: instant ? 1 : 0, s: 0, ph: rnd()});
    }
    function sever(){
      const live = links.filter(l => l.p >= 1 && !l.s);
      if (live.length) live[(rnd() * live.length) | 0].s = 0.001;
    }
    function size(){
      const r = net.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      if (!r.width || (Math.abs(r.width - W) < 2 && Math.abs(r.height - H) < 2)) return;
      W = r.width; H = r.height;
      net.width = W * d; net.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
      R = Math.min(170, Math.max(84, Math.min(W, H) * 0.3));
      const n = Math.round(Math.min(110, Math.max(26, W * H / 7200)));
      nodes = Array.from({length: n}, () => ({x: rnd() * W, y: rnd() * H, vx: (rnd() - .5) * 9, vy: (rnd() - .5) * 9, ph: rnd() * 6.28, r: 1.4 + rnd() * 2.1, heat: 0}));
      links = [];
      for (let i = 0; i < n * 1.5; i++) form(true);
    }
    function seg(x1, y1, x2, y2, col, alpha, w){
      cx.strokeStyle = 'rgba(' + col + ',' + alpha.toFixed(3) + ')'; cx.lineWidth = w;
      cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke();
    }
    function draw(now){
      const t = now / 1000, dt = Math.min((now - last) / 1000 || 0.016, 0.05); last = now;
      cx.clearRect(0, 0, W, H);
      nodes.forEach(n => {
        n.x += n.vx * dt; n.y += n.vy * dt;
        if (n.x < 0 || n.x > W) n.vx *= -1;
        if (n.y < 0 || n.y > H) n.vy *= -1;
        const near = Math.hypot(n.x - mx, n.y - my) < 110;
        n.heat += ((near ? 1 : 0) - n.heat) * 0.08;
        if (near && rnd() < 0.02) form(false, n);
      });
      acc += dt;
      if (acc > 0.45){ acc = 0; if (rnd() < 0.7) form(false); if (rnd() < 0.5 && links.length > nodes.length) sever(); }

      links = links.filter(l => l.s < 1);
      links.forEach(l => {
        const {a, b} = l, far = dist(a, b) > R * 1.45;
        if (far && !l.s) l.s = 0.001;
        if (l.s){
          l.s += dt / 1.7;
          const g = 0.5 * l.s, al = (1 - l.s) * 0.8;
          seg(a.x, a.y, a.x + (b.x - a.x) * (0.5 - g), a.y + (b.y - a.y) * (0.5 - g), C.cut, al, 1.1);
          seg(b.x, b.y, b.x + (a.x - b.x) * (0.5 - g), b.y + (a.y - b.y) * (0.5 - g), C.cut, al, 1.1);
          return;
        }
        if (l.p < 1) l.p = Math.min(1, l.p + dt / 1.1);
        const hx = a.x + (b.x - a.x) * l.p, hy = a.y + (b.y - a.y) * l.p;
        const al = 0.2 + 0.16 * Math.sin(t * 1.3 + l.ph * 6.28) + Math.max(a.heat, b.heat) * 0.35;
        seg(a.x, a.y, hx, hy, C.link, Math.max(al, 0.08), 1);
        const k = l.p < 1 ? l.p : (t * 0.22 + l.ph) % 1;
        cx.fillStyle = 'rgba(' + C.spark + ',' + (l.p < 1 ? 0.95 : 0.55) + ')';
        cx.beginPath(); cx.arc(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, l.p < 1 ? 2 : 1.3, 0, 6.283); cx.fill();
      });
      nodes.forEach(n => {
        const pulse = (Math.sin(t * 1.05 + n.ph) + 1) / 2;
        cx.fillStyle = 'rgba(' + C.node + ',' + (0.1 + n.heat * 0.2) + ')';
        cx.beginPath(); cx.arc(n.x, n.y, n.r * (3 + pulse * 1.4 + n.heat * 2), 0, 6.283); cx.fill();
        cx.fillStyle = 'rgba(' + C.node + ',' + (0.7 + pulse * 0.3) + ')';
        cx.beginPath(); cx.arc(n.x, n.y, n.r, 0, 6.283); cx.fill();
      });
    }
    function loop(now){ if (!running) return; draw(now); requestAnimationFrame(loop); }
    function setRun(){
      const want = visible && !document.hidden && !reduce;
      if (want && !running){ running = true; last = performance.now(); requestAnimationFrame(loop); }
      else if (!want) running = false;
    }
    net.addEventListener('pointermove', e => { const b = net.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; });
    net.addEventListener('pointerleave', () => { mx = my = -999; });
    new IntersectionObserver(es => { visible = es[0].isIntersecting; setRun(); }).observe(net);
    document.addEventListener('visibilitychange', setRun);
    addEventListener('resize', () => { size(); if (reduce) draw(performance.now()); });
    size(); draw(performance.now());
  });

  /* ---------- 3D core: a faceted vault that breathes and turns ---------- */
  (function core3d(){
    const host = document.querySelector('.orb'), canvas = document.getElementById('core');
    if (!host || !canvas || !window.THREE) return;
    const T = window.THREE;
    let renderer;
    try { renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true}); } catch (e) { return; }
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0, 6.2);

    // soft studio surroundings so the facets have something to reflect
    const lin = hex => new T.Color(hex).convertSRGBToLinear();
    const env = new T.Scene();
    const skyGeo = new T.SphereGeometry(10, 24, 16), skyCols = [];
    const top = lin(0xF4F9FF), mid = lin(0x9CC4F5), low = lin(0x0A1A2F), tmp = new T.Color();
    for (let i = 0; i < skyGeo.attributes.position.count; i++){
      const yy = skyGeo.attributes.position.getY(i) / 10;
      tmp.copy(yy > 0 ? mid : low).lerp(yy > 0 ? top : mid, yy > 0 ? yy : 1 + yy);
      skyCols.push(tmp.r, tmp.g, tmp.b);
    }
    skyGeo.setAttribute('color', new T.Float32BufferAttribute(skyCols, 3));
    env.add(new T.Mesh(skyGeo, new T.MeshBasicMaterial({side:T.BackSide, vertexColors:true})));
    const panel = (hex, x, y, z, sz) => { const m = new T.Mesh(new T.PlaneGeometry(sz, sz), new T.MeshBasicMaterial({color:lin(hex), side:T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(0xFFFFFF, 4, 6, 4, 6); panel(0x5CC8FF, -7, 1, -2, 5); panel(0x1F6FEB, 3, -6, 3, 5);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.04).texture;
    pm.dispose();

    // faceted shell: every triangle of an icosphere becomes a solid plate or a recessed panel
    let seed = 23;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const base = new T.IcosahedronGeometry(1, 1), bp = base.attributes.position;
    const P = [], C = [], G = [];
    const navy = lin(0x0B1B31), steel = lin(0x1B3050), cobalt = lin(0x1F6FEB), cyan = lin(0x5CC8FF), ice = lin(0xE6F0FC), pit = lin(0x050D1A);
    const tri = (a, b, c, col) => { P.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z); for (let i = 0; i < 3; i++) C.push(col.r, col.g, col.b); };
    const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
    for (let f = 0; f < bp.count; f += 3){
      const a = new T.Vector3().fromBufferAttribute(bp, f), b = new T.Vector3().fromBufferAttribute(bp, f + 1), c = new T.Vector3().fromBufferAttribute(bp, f + 2);
      const g = a.clone().add(b).add(c).multiplyScalar(1 / 3), r = rnd();
      if (r < 0.26){
        const k = rnd(), col = k < 0.5 ? steel : k < 0.7 ? cobalt : k < 0.85 ? cyan : ice;
        const lift = 1 + (rnd() - 0.4) * 0.05;
        tri(a.clone().multiplyScalar(lift), b.clone().multiplyScalar(lift), c.clone().multiplyScalar(lift), col);
        continue;
      }
      const inset = 0.2 + rnd() * 0.08, depth = r < 0.55 ? 0.84 : 0.92;
      const a1 = a.clone().lerp(g, inset), b1 = b.clone().lerp(g, inset), c1 = c.clone().lerp(g, inset);
      const a2 = a1.clone().lerp(g, 0.14).multiplyScalar(depth), b2 = b1.clone().lerp(g, 0.14).multiplyScalar(depth), c2 = c1.clone().lerp(g, 0.14).multiplyScalar(depth);
      const frame = rnd() < 0.8 ? navy : steel;
      quad(a, b, b1, a1, frame); quad(b, c, c1, b1, frame); quad(c, a, a1, c1, frame);
      quad(a1, b1, b2, a2, steel); quad(b1, c1, c2, b2, steel); quad(c1, a1, a2, c2, steel);
      if (r < 0.55) G.push(a2.x,a2.y,a2.z, b2.x,b2.y,b2.z, c2.x,c2.y,c2.z);
      else tri(a2, b2, c2, rnd() < 0.3 ? cobalt : pit);
    }
    const shellGeo = new T.BufferGeometry();
    shellGeo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    shellGeo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    shellGeo.computeVertexNormals();
    const shell = new T.Mesh(shellGeo, new T.MeshStandardMaterial({vertexColors:true, metalness:0.62, roughness:0.3, envMapIntensity:1.25, side:T.DoubleSide}));
    const glowGeo = new T.BufferGeometry();
    glowGeo.setAttribute('position', new T.Float32BufferAttribute(G, 3));
    const glowMat = new T.MeshBasicMaterial({color:cyan.clone(), side:T.DoubleSide});
    const core = new T.Group();
    core.add(shell, new T.Mesh(glowGeo, glowMat));
    scene.add(core);

    scene.add(new T.HemisphereLight(0xffffff, 0x0A1A2F, 0.55));
    const key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(3, 4, 5); scene.add(key);
    const rim = new T.DirectionalLight(0x5CC8FF, 1.3); rim.position.set(-4, 1, -3); scene.add(rim);
    const under = new T.PointLight(0x1F6FEB, 1.1, 12); under.position.set(0.5, -2.4, 2.2); scene.add(under);

    // orbit rings with a light running along each
    const rings = [];
    const ring = (R, tiltX, tiltY, op, speed) => {
      const piv = new T.Group(), spin = new T.Group();
      piv.rotation.set(tiltX, tiltY, 0);
      spin.add(new T.Mesh(new T.TorusGeometry(R, 0.0055, 8, 200), new T.MeshBasicMaterial({color:lin(0x1F6FEB), transparent:true, opacity:op})));
      const dot = new T.Mesh(new T.SphereGeometry(0.03, 12, 12), new T.MeshBasicMaterial({color:lin(0x5CC8FF)}));
      dot.position.set(R, 0, 0); spin.add(dot);
      piv.add(spin); scene.add(piv); rings.push({spin, speed});
    };
    ring(1.46, 1.15, 0.35, 0.6, 0.28);
    ring(1.66, 1.42, -0.5, 0.32, -0.19);

    function size(){
      const w = host.clientWidth || 300;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, w, false);
    }
    size(); addEventListener('resize', size);

    let px = 0, py = 0, tx = 0, ty = 0, spinY = 0.6, visible = true, running = false, last = 0;
    addEventListener('pointermove', e => { px = (e.clientX / innerWidth - 0.5) * 2; py = (e.clientY / innerHeight - 0.5) * 2; }, {passive:true});
    const cA = lin(0x1F6FEB), cB = lin(0x8FDCFF);

    function draw(now){
      const t = now / 1000, dt = Math.min((now - last) / 1000 || 0.016, 0.05); last = now;
      tx += (px - tx) * 0.05; ty += (py - ty) * 0.05;
      spinY += dt * 0.16 + Math.min(Math.abs(velocity), 60) * 0.0009;
      core.rotation.y = spinY + tx * 0.35;
      core.rotation.x = 0.32 + Math.sin(t * 0.3) * 0.08 + ty * 0.22;
      core.rotation.z = Math.sin(t * 0.22) * 0.05;
      const breath = (Math.sin(t * 1.05) + 1) / 2;
      core.scale.setScalar(1 + breath * 0.03);
      glowMat.color.copy(cA).lerp(cB, breath);
      under.intensity = 0.8 + breath * 0.9;
      rings.forEach(r => { r.spin.rotation.z = t * r.speed; });
      renderer.render(scene, camera);
    }
    function loop(now){ if (!running) return; draw(now); requestAnimationFrame(loop); }
    function setRun(){
      const want = visible && !document.hidden && !reduce;
      if (want && !running){ running = true; last = performance.now(); requestAnimationFrame(loop); }
      else if (!want) running = false;
    }
    new IntersectionObserver(es => { visible = es[0].isIntersecting; setRun(); }).observe(host);
    document.addEventListener('visibilitychange', setRun);
    draw(performance.now());
    host.classList.add('has3d');
    if (reduce) addEventListener('resize', () => draw(performance.now())); else setRun();
  })();

  /* ---------- waitlist: one list, people pick the products they want to hear about ---------- */
  const form = document.querySelector('form.wl');
  if (form){
    const email = form.querySelector('input[type="email"]'), msg = form.querySelector('.msg');
    const btn = form.querySelector('button[type="submit"]'), hp = form.querySelector('input[name="company"]');
    const NAMES = {nero: 'Project Nero', ghostwall: 'GHOSTWALL_x', social: 'Social', founders: 'Founding Members'};
    const label = form.dataset.label || 'Notify me';
    const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const fail = text => { msg.className = 'msg err'; msg.textContent = text; };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const value = email.value.trim();
      const products = [...form.querySelectorAll('input[name="products"]:checked, input[type="hidden"][name="products"]')].map(i => i.value);
      if (!products.length) return fail('Pick at least one product to hear about.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return fail('Enter a full email address, like you@example.com.');
      btn.disabled = true; btn.textContent = 'Joining…'; msg.className = 'msg'; msg.textContent = '';
      try {
        const res = await fetch('/api/waitlist', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ email: value, products, company: hp ? hp.value : '' })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok){
          const saved = list((data.products || products).map(p => NAMES[p] || p));
          // "repeat" = nothing new was added for this email. Someone on another list who joins this one is new here.
          const added = Array.isArray(data.added) ? data.added : (data.already ? [] : products);
          const repeat = data.already && !added.some(p => products.includes(p));
          msg.textContent = repeat
            ? (form.dataset.already || "You're already on the list for " + saved + '.')
            : (form.dataset.ok || (data.already ? "You're now on the list for " + saved + '.' : "You're on the list for " + saved + '.'));
          email.value = '';
        } else {
          fail(data.error || 'Something went wrong on our end. Try again in a minute.');
        }
      } catch (err) {
        fail("Signups only work on the live site. This preview can't reach the server.");
      } finally {
        btn.disabled = false; btn.textContent = label;
      }
    });
  }
})();
