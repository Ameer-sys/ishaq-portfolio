/*
  Hero portrait glitch: every so often (and on hover or tap) the photo jolts,
  the face alone breaks into End-coloured blocks with a flicker of code, and
  the eyes glow red like a dragon's, then it snaps back. About one second; the
  rest of the photo keeps its own colours. Off for prefers-reduced-motion.
*/
(() => {
  "use strict";

  const fig = document.querySelector(".portrait");
  const img = fig?.querySelector("img");
  if (!fig || !img) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const cv = document.createElement("canvas");
  cv.className = "portrait-fx";
  cv.setAttribute("aria-hidden", "true");
  img.insertAdjacentElement("afterend", cv);
  const ctx = cv.getContext("2d");

  const base = document.createElement("canvas"); // clean photo
  const ender = document.createElement("canvas"); // End-dimension recolour
  const purple = document.createElement("canvas"); // split layers
  const green = document.createElement("canvas");
  const small = document.createElement("canvas");
  let W = 0, H = 0, dpr = 1, ready = false;

  const GLYPHS = "01<>{}[]/=;:#$+*ABCDEF0123456789";
  // Measured on assets/ishaq-headshot.jpeg (600 x 900): face box and pupils.
  const FACE_SRC = { x0: 205, y0: 172, x1: 432, y1: 420 };
  const EYES_SRC = [[305, 262], [395, 268]];
  let map = null; // source -> canvas transform
  let face = null, eyes = [];
  let particles = [];

  /* ------------------------------------------------------------ prepare */

  function tint(target, color) {
    target.width = W;
    target.height = H;
    const t = target.getContext("2d");
    t.drawImage(base, 0, 0);
    t.globalCompositeOperation = "multiply";
    t.fillStyle = color;
    t.fillRect(0, 0, W, H);
    t.globalCompositeOperation = "destination-in";
    t.drawImage(base, 0, 0);
  }

  // Map brightness onto an End palette: void -> deep purple -> violet -> end stone
  const STOPS = [
    [0.0, [8, 2, 16]],
    [0.32, [42, 12, 66]],
    [0.58, [120, 52, 176]],
    [0.8, [196, 140, 236]],
    [1.0, [236, 232, 172]],
  ];
  function endColour(l) {
    for (let i = 1; i < STOPS.length; i++) {
      if (l <= STOPS[i][0]) {
        const [a, ca] = STOPS[i - 1];
        const [b, cb] = STOPS[i];
        const t = (l - a) / (b - a);
        return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
      }
    }
    return STOPS[STOPS.length - 1][1];
  }

  function buildEnder() {
    ender.width = W;
    ender.height = H;
    const e = ender.getContext("2d");
    e.drawImage(base, 0, 0);
    const data = e.getImageData(0, 0, W, H);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = Math.min(1, Math.pow((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255, 0.9) * 1.08);
      const c = endColour(l);
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
    }
    e.putImageData(data, 0, 0);
  }

  function prepare() {
    if (!img.complete || !img.naturalWidth) return;
    const box = img.getBoundingClientRect();
    if (!box.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(box.width * dpr);
    H = Math.round(box.height * dpr);
    Object.assign(cv.style, {
      left: `${img.offsetLeft}px`,
      top: `${img.offsetTop}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    cv.width = W;
    cv.height = H;

    // replicate the <img>'s object-fit: cover; object-position: 50% 18%
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const scale = Math.max(W / iw, H / ih);
    const sw = W / scale, sh = H / scale;
    const sx = (iw - sw) * 0.5, sy = (ih - sh) * 0.18;
    base.width = W;
    base.height = H;
    base.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    map = (x, y) => [(x - sx) * scale, (y - sy) * scale];
    const [fx0, fy0] = map(FACE_SRC.x0, FACE_SRC.y0);
    const [fx1, fy1] = map(FACE_SRC.x1, FACE_SRC.y1);
    face = { x0: fx0, y0: fy0, x1: fx1, y1: fy1, cx: (fx0 + fx1) / 2, cy: (fy0 + fy1) / 2, rx: (fx1 - fx0) / 2, ry: (fy1 - fy0) / 2 };
    eyes = EYES_SRC.map(([x, y]) => map(x, y));
    tint(purple, "#b84dff");
    tint(green, "#5dff8a");
    buildEnder();

    ready = true;
  }

  /* ------------------------------------------------------------- pieces */


  function slices(src, k) {
    for (let i = 0; i < 7; i++) {
      const h = (4 + Math.random() * 26) * dpr;
      const y = Math.random() * (H - h);
      const off = (Math.random() - 0.5) * 46 * dpr * k;
      ctx.drawImage(src, 0, y, W, h, off, y, W, h);
    }
  }

  function split(k) {
    const off = 7 * dpr * k;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.55 * k;
    ctx.drawImage(purple, off, 0);
    ctx.drawImage(green, -off, 0);
    ctx.restore();
  }


  function scanlines(alpha) {
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let y = 0; y < H; y += 3 * dpr) ctx.fillRect(0, y, W, dpr);
  }


  const PCOL = ["204,102,255", "226,170,255", "150,70,220", "245,220,255"];
  function spawn(n, burst) {
    for (let i = 0; i < n; i++) {
      const cx = face ? face.cx + (Math.random() - 0.5) * face.rx * 2.4 : W / 2;
      const cy = face ? face.cy + (Math.random() - 0.3) * face.ry * 1.6 : H / 2;
      const ang = Math.random() * Math.PI * 2;
      const sp = (burst ? 160 + Math.random() * 320 : 20 + Math.random() * 60) * dpr;
      particles.push({
        x: burst ? W * 0.5 + (Math.random() - 0.5) * W * 0.3 : cx,
        y: burst ? H * 0.45 + (Math.random() - 0.5) * H * 0.3 : cy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - (burst ? 0 : 40 * dpr),
        life: 0,
        max: burst ? 0.5 + Math.random() * 0.3 : 0.7 + Math.random() * 0.8,
        s: (Math.random() < 0.6 ? 2 : 3) * dpr,
        c: PCOL[Math.floor(Math.random() * PCOL.length)],
      });
    }
  }

  function drawParticles(dt) {
    for (const p of particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy = p.vy * 0.97 - 18 * dpr * dt; // drift upward, like the End's teleport specks
      const a = Math.max(0, 1 - p.life / p.max);
      ctx.fillStyle = `rgba(${p.c},${a.toFixed(3)})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    particles = particles.filter((p) => p.life < p.max);
  }

  /* ------------------------------------------------------------- face */

  // The face alone breaks into End-coloured blocks; edges flicker in and out.
  function faceBlocks(amount, block) {
    const gw = Math.max(1, Math.round(W / block));
    const gh = Math.max(1, Math.round(H / block));
    small.width = gw;
    small.height = gh;
    small.getContext("2d").drawImage(ender, 0, 0, gw, gh);
    const bw = W / gw, bh = H / gh;
    const c0 = Math.max(0, Math.floor(face.x0 / bw)), c1 = Math.min(gw - 1, Math.ceil(face.x1 / bw));
    const r0 = Math.max(0, Math.floor(face.y0 / bh)), r1 = Math.min(gh - 1, Math.ceil(face.y1 / bh));
    ctx.imageSmoothingEnabled = false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const dx = ((c + 0.5) * bw - face.cx) / face.rx;
        const dy = ((r + 0.5) * bh - face.cy) / face.ry;
        const d = dx * dx + dy * dy;
        if (d > 1.05) continue;
        if (Math.random() > amount * (d < 0.6 ? 1 : 0.6)) continue;
        const jx = Math.random() < 0.12 ? (Math.random() - 0.5) * bw * 2 : 0;
        ctx.drawImage(small, c, r, 1, 1, c * bw + jx, r * bh, Math.ceil(bw), Math.ceil(bh));
      }
    }
    ctx.imageSmoothingEnabled = true;
  }

  function faceCode(alpha) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(face.cx, face.cy, face.rx, face.ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.font = `600 ${9 * dpr}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = "top";
    for (let i = 0; i < 26; i++) {
      const x = face.x0 + Math.random() * (face.x1 - face.x0);
      const y = face.y0 + Math.random() * (face.y1 - face.y0);
      ctx.fillStyle = Math.random() < 0.5 ? `rgba(116,196,71,${alpha})` : `rgba(206,130,255,${alpha})`;
      ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], x, y);
    }
    ctx.restore();
  }

  // Glowing dragon eyes: a hot red-magenta slit with a soft bloom.
  function dragonEyes(k, t) {
    const flick = 0.85 + 0.15 * Math.sin(t * 60);
    for (const [x, y] of eyes) {
      const w = 13 * dpr, h = 5 * dpr;
      for (let g = 4; g >= 1; g--) {
        ctx.fillStyle = `rgba(255,40,90,${(0.1 * g * k * flick).toFixed(3)})`;
        const gw = w + g * 4 * dpr, gh = h + g * 3 * dpr;
        ctx.fillRect(x - gw / 2, y - gh / 2, gw, gh);
      }
      ctx.fillStyle = `rgba(255,45,85,${(0.95 * k).toFixed(3)})`;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = `rgba(255,190,205,${(0.95 * k).toFixed(3)})`;
      ctx.fillRect(x - w / 4, y - h / 4, w / 2, h / 2);
      ctx.fillStyle = `rgba(40,0,10,${(0.9 * k).toFixed(3)})`;
      ctx.fillRect(x - dpr, y - h / 2, 2 * dpr, h); // slit pupil
    }
  }

  /* -------------------------------------------------------------- timeline */

  const DURATION = 1050;
  let playing = false, start = 0, last = 0;

  function frame(now) {
    const p = (now - start) / DURATION;
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);

    if (p < 1) {
      ctx.drawImage(base, 0, 0);
      // whole-photo jolts only at the start and the end
      const jolt = p < 0.22 ? Math.sin((p / 0.22) * Math.PI) : p > 0.86 ? Math.sin(((p - 0.86) / 0.14) * Math.PI) : 0;
      if (jolt > 0.05) {
        slices(base, jolt);
        split(jolt);
        scanlines(0.15 * jolt);
      }
      // the face shifts between 15% and 90%
      if (p > 0.15 && p < 0.9) {
        const q = (p - 0.15) / 0.75;
        const amount = Math.min(1, Math.sin(q * Math.PI) * 1.6);
        faceBlocks(amount, (7 + Math.sin(q * Math.PI) * 4) * dpr);
        if (q < 0.45) faceCode(0.9 * (1 - q / 0.45));
        if (Math.random() < 0.25) slices(base, 0.25);
        const eyeK = q < 0.2 ? q / 0.2 : q > 0.85 ? (1 - q) / 0.15 : 1;
        dragonEyes(Math.max(0, eyeK), t);
        if (Math.random() < 0.6) spawn(2, false);
        drawParticles(dt);
      }
    } else {
      playing = false;
      particles = [];
      cv.classList.remove("is-on");
      schedule();
      return;
    }
    requestAnimationFrame(frame);
  }

  function play() {
    if (playing || reduceMotion.matches || document.hidden) return;
    if (!ready) prepare();
    if (!ready) return;
    playing = true;
    particles = [];
    start = last = performance.now();
    cv.classList.add("is-on");
    requestAnimationFrame(frame);
  }

  let timer = 0, inView = true;
  function schedule(delay = 9000 + Math.random() * 6000) {
    clearTimeout(timer);
    timer = setTimeout(() => (inView ? play() : schedule()), delay);
  }

  let lastPoke = 0;
  function poke() {
    const now = performance.now();
    if (now - lastPoke < 2000) return;
    lastPoke = now;
    play();
  }
  fig.addEventListener("pointerenter", poke);
  fig.addEventListener("click", poke);

  new IntersectionObserver(([e]) => (inView = e.isIntersecting)).observe(fig);
  window.addEventListener("resize", () => { ready = false; });

  const begin = () => {
    prepare();
    schedule(2600); // first shift shortly after the page settles
  };
  if (img.complete) begin();
  else img.addEventListener("load", begin, { once: true });

  window.__portraitFx = { play };
})();
