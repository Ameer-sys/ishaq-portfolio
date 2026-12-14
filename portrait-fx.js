/*
  Hero portrait "dimension shift": every so often (and on hover or tap) the photo
  glitches, drops into falling code, shifts into End-dimension colours (void black,
  deep purple, pale end stone) with purple teleport particles, then teleports back
  and a scan line rebuilds the clean photo. About 2.4 seconds; the photo is
  untouched the rest of the time. Off for prefers-reduced-motion.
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
  let rain = [];
  let voidStars = [];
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
    tint(purple, "#b84dff");
    tint(green, "#5dff8a");
    buildEnder();

    const colW = 11 * dpr;
    rain = Array.from({ length: Math.ceil(W / colW) }, (_, i) => ({
      x: i * colW,
      y: Math.random() * H,
      v: (220 + Math.random() * 380) * dpr,
      seed: Math.floor(Math.random() * 1000),
    }));
    voidStars = Array.from({ length: 70 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: (Math.random() < 0.8 ? 1 : 2) * dpr,
      p: Math.random() * 6.28,
      c: Math.random() < 0.5 ? "214,170,255" : Math.random() < 0.5 ? "120,240,220" : "255,240,190",
    }));
    ready = true;
  }

  /* ------------------------------------------------------------- pieces */

  function pixelate(src, block) {
    const sw = Math.max(1, Math.round(W / block));
    const sh = Math.max(1, Math.round(H / block));
    small.width = sw;
    small.height = sh;
    small.getContext("2d").drawImage(src, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, sw, sh, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
  }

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

  function codeRain(alpha, dt, rgb = "116,196,71", head = "225,255,210") {
    ctx.save();
    ctx.font = `600 ${10 * dpr}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = "top";
    for (const col of rain) {
      col.y = (col.y + col.v * dt) % (H + 120 * dpr);
      for (let k = 0; k < 7; k++) {
        const y = col.y - k * 12 * dpr;
        if (y < -12 || y > H) continue;
        const ch = GLYPHS[(col.seed + k * 7 + Math.floor(col.y / (12 * dpr))) % GLYPHS.length];
        ctx.fillStyle = k === 0 ? `rgba(${head},${alpha})` : `rgba(${rgb},${(alpha * (1 - k / 7)).toFixed(3)})`;
        ctx.fillText(ch, col.x, y);
      }
    }
    ctx.restore();
  }

  function scanlines(alpha) {
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let y = 0; y < H; y += 3 * dpr) ctx.fillRect(0, y, W, dpr);
  }

  function stars(alpha, t) {
    for (const s of voidStars) {
      const a = alpha * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(s.p + t * 6)));
      ctx.fillStyle = `rgba(${s.c},${a.toFixed(3)})`;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
  }

  const PCOL = ["204,102,255", "226,170,255", "150,70,220", "245,220,255"];
  function spawn(n, burst) {
    for (let i = 0; i < n; i++) {
      const cx = W * (0.3 + Math.random() * 0.4);
      const cy = H * (0.25 + Math.random() * 0.6);
      const ang = Math.random() * Math.PI * 2;
      const sp = (burst ? 160 + Math.random() * 320 : 20 + Math.random() * 60) * dpr;
      particles.push({
        x: burst ? W * 0.5 + (Math.random() - 0.5) * W * 0.3 : cx + (Math.random() - 0.5) * W * 0.5,
        y: burst ? H * 0.45 + (Math.random() - 0.5) * H * 0.3 : cy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - (burst ? 0 : 40 * dpr),
        life: 0,
        max: burst ? 0.5 + Math.random() * 0.3 : 0.7 + Math.random() * 0.8,
        s: (Math.random() < 0.5 ? 3 : 4) * dpr,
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

  /* -------------------------------------------------------------- timeline */

  const DURATION = 2400;
  // phase boundaries as fractions of DURATION
  const P_GLITCH = 0.12, P_CODE = 0.3, P_END = 0.74, P_BURST = 0.8;
  let playing = false, start = 0, last = 0;

  function frame(now) {
    const p = (now - start) / DURATION;
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);

    if (p < P_GLITCH) {
      // 1. signal glitch
      const k = Math.sin((p / P_GLITCH) * Math.PI) * 0.8 + 0.2;
      ctx.drawImage(base, 0, 0);
      slices(base, k);
      split(k);
      scanlines(0.18 * k);
    } else if (p < P_CODE) {
      // 2. the photo breaks into blocks under falling code
      const q = (p - P_GLITCH) / (P_CODE - P_GLITCH);
      pixelate(base, (6 + q * 12) * dpr);
      ctx.fillStyle = `rgba(4,10,6,${(0.4 * q).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      codeRain(0.9, dt);
      if (Math.random() < 0.3) slices(base, 0.4);
    } else if (p < P_END) {
      // 3. shifted into the End: void, purple and end-stone blocks, rising particles
      const q = (p - P_CODE) / (P_END - P_CODE);
      ctx.fillStyle = "#06010c";
      ctx.fillRect(0, 0, W, H);
      stars(Math.min(1, q * 3), t);
      ctx.globalAlpha = Math.min(1, q * 4);
      const block = (18 - Math.sin(q * Math.PI) * 10) * dpr;
      pixelate(ender, block);
      ctx.globalAlpha = 1;
      // purple code fades out as the dimension settles
      if (q < 0.35) codeRain(0.8 * (1 - q / 0.35), dt, "190,110,255", "240,215,255");
      spawn(4, false);
      drawParticles(dt);
      // faint violet haze pulsing at the edges
      const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.75);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(120,40,190,${(0.25 + 0.1 * Math.sin(t * 5)).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      if (Math.random() < 0.08) slices(ender, 0.35);
    } else if (p < P_BURST) {
      // 4a. teleport out: a burst of purple specks and a flash
      const q = (p - P_END) / (P_BURST - P_END);
      if (q < 0.25 && particles.length < 400) spawn(60, true);
      pixelate(ender, (8 + q * 14) * dpr);
      ctx.fillStyle = `rgba(235,200,255,${(0.35 * (1 - q)).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      drawParticles(dt);
    } else if (p < 1) {
      // 4b. back home: scan line rebuilds the clean photo from the top
      const q = (p - P_BURST) / (1 - P_BURST);
      const sweep = Math.round(q * H);
      pixelate(base, 8 * dpr);
      codeRain(0.35 * (1 - q), dt);
      ctx.drawImage(base, 0, 0, W, sweep, 0, 0, W, sweep);
      ctx.fillStyle = "rgba(155,224,95,0.9)";
      ctx.fillRect(0, sweep - 2 * dpr, W, 2 * dpr);
      ctx.fillStyle = "rgba(155,224,95,0.25)";
      ctx.fillRect(0, sweep - 10 * dpr, W, 8 * dpr);
      drawParticles(dt);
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
  function schedule(delay = 11000 + Math.random() * 6000) {
    clearTimeout(timer);
    timer = setTimeout(() => (inView ? play() : schedule()), delay);
  }

  let lastPoke = 0;
  function poke() {
    const now = performance.now();
    if (now - lastPoke < 3000) return;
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
