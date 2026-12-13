/*
  Live pixel-art sky for the hero.
  The sun, moon, sky colours, stars and lighting follow the visitor's own clock.
  Sun height is computed for Waterloo's latitude on today's date, and the moon
  shows its real phase. Rendered at low resolution and scaled up with crisp pixels.

  Preview a time:  ?hour=19.5   or   window.__sky.setHour(6.8)   (null = live)
*/
(() => {
  "use strict";

  const canvas = document.getElementById("sky");
  const hero = document.getElementById("spawn");
  if (!canvas || !hero) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  const chip = document.getElementById("skyChip");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const LAT = (43.46 * Math.PI) / 180; // Waterloo, Ontario
  const RAD = Math.PI / 180;

  /* ------------------------------------------------------------ helpers */

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const lit = (c, L) => [Math.min(255, c[0] * L[0]), Math.min(255, c[1] * L[1]), Math.min(255, c[2] * L[2])];

  // deterministic random so the scene is stable between frames and reloads
  let seed = 1337;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /* ---------------------------------------------------------- astronomy */

  let overrideHour = null;
  const qp = new URLSearchParams(location.search).get("hour");
  if (qp !== null && !Number.isNaN(parseFloat(qp))) overrideHour = clamp(parseFloat(qp), 0, 23.99);

  function isDST(d) {
    const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset();
    const jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
    return d.getTimezoneOffset() < Math.max(jan, jul);
  }

  function dayOfYear(d) {
    return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  }

  function altitude(hourAngle, decl) {
    return Math.asin(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(hourAngle)) / RAD;
  }

  function astro(now) {
    const clock = overrideHour ?? now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const decl = -23.44 * RAD * Math.cos(((2 * Math.PI) / 365) * (dayOfYear(now) + 10));
    const solar = clock - (isDST(now) ? 1 : 0) - 0.33; // Waterloo sits west of its zone meridian
    const sunH = (solar - 12) * 15 * RAD;
    const sunAlt = altitude(sunH, decl);

    const synodic = 29.530588853;
    const age = (((now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % synodic + synodic) % synodic;
    const phase = age / synodic; // 0 new, 0.5 full
    const moonH = sunH - phase * 2 * Math.PI;
    const moonAlt = altitude(moonH, -decl * Math.cos(phase * 2 * Math.PI)); // rough: full moon rides opposite the sun
    const illum = (1 - Math.cos(phase * 2 * Math.PI)) / 2;

    return { clock, decl, sunH, sunAlt, moonH, moonAlt, phase, illum };
  }

  function phaseName(alt, morning) {
    if (alt < -12) return "Night";
    if (alt < -4) return morning ? "First light" : "Twilight";
    if (alt < 4) return morning ? "Dawn" : "Dusk";
    if (alt < 12) return morning ? "Morning" : "Golden hour";
    return "Daytime";
  }

  function moonName(p) {
    const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    return names[Math.round(p * 8) % 8];
  }

  /* ------------------------------------------------------- sky palettes */

  // [sun altitude, sky top, sky horizon, deep water]
  const KEYS = [
    [-18, "#03060f", "#0b1730", "#040a16"],
    [-10, "#081028", "#2a2552", "#0a1128"],
    [-4, "#16224e", "#b5503a", "#151a3a"],
    [0, "#2f4f94", "#f0843c", "#1f2c58"],
    [6, "#4a7fcf", "#f6bf78", "#24508a"],
    [15, "#5b98e8", "#a8d2f2", "#2b66a6"],
    [35, "#5f9ff0", "#c3e4fa", "#2f70b3"],
  ].map(([a, t, h, w]) => [a, hex(t), hex(h), hex(w)]);

  function palette(alt) {
    if (alt <= KEYS[0][0]) return KEYS[0].slice(1);
    for (let i = 1; i < KEYS.length; i++) {
      if (alt <= KEYS[i][0]) {
        const [a0, ...c0] = KEYS[i - 1];
        const [a1, ...c1] = KEYS[i];
        const t = (alt - a0) / (a1 - a0);
        return c0.map((c, j) => mix(c, c1[j], t));
      }
    }
    return KEYS[KEYS.length - 1].slice(1);
  }

  function lightFor(alt, moonAlt, illum) {
    const day = smooth(-7, 10, alt);
    const night = [0.2 + 0.08 * illum * (moonAlt > 0), 0.25 + 0.09 * illum * (moonAlt > 0), 0.42 + 0.12 * illum * (moonAlt > 0)];
    let L = mix(night, [1, 1, 1], day);
    const warm = Math.exp(-(((alt - 2) / 7) ** 2));
    L = mix(L, [1.08, 0.72, 0.52], warm * 0.65);
    return { L, day, warm };
  }

  /* ------------------------------------------------------------- layout */

  let W = 0, H = 0, S = 4, horizon = 0;
  let stars = [], milky = [], clouds = [], waves = [], farIsles = [];
  const DIPPER = [[0, 0], [0.02, 0.2], [0.24, 0.27], [0.26, 0.09], [0.44, 0.05], [0.6, 0.02], [0.8, 0.11]];
  const DIPPER_LINES = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];

  function build() {
    const rect = hero.getBoundingClientRect();
    S = rect.width < 700 ? 3 : 4;
    W = Math.ceil(rect.width / S);
    H = Math.ceil(rect.height / S);
    canvas.width = W;
    canvas.height = H;
    horizon = Math.round(H * (rect.width < 700 ? 0.5 : 0.6));

    seed = 1337;
    const area = W * horizon;
    stars = Array.from({ length: Math.round(area / 55) }, () => ({
      x: rand() * W,
      y: rand() * (horizon - 4),
      b: 0.35 + rand() * 0.65,
      big: rand() < 0.08,
      tw: 0.5 + rand() * 2.5,
      ph: rand() * 6.28,
      tint: rand() < 0.15 ? [255, 214, 170] : rand() < 0.2 ? [180, 205, 255] : [235, 240, 255],
    }));

    // Milky Way: a soft diagonal band of faint stars
    milky = [];
    for (let i = 0; i < area / 22; i++) {
      const t = rand();
      const spread = (rand() + rand() + rand() - 1.5) * horizon * 0.16;
      const x = W * (0.05 + 0.9 * t) + spread * 0.5;
      const y = horizon * (0.95 - 0.92 * t) + spread;
      if (y > 1 && y < horizon - 2) milky.push({ x, y, a: 0.05 + rand() * 0.18 });
    }

    clouds = Array.from({ length: Math.max(4, Math.round(W / 70)) }, () => ({
      x: rand() * W * 1.3,
      y: horizon * (0.08 + rand() * 0.5),
      w: 14 + rand() * 30,
      h: 3 + Math.round(rand() * 3),
      v: 0.6 + rand() * 1.2,
    }));

    waves = [];
    for (let y = horizon + 1; y < H; y += 2) {
      const depth = (y - horizon) / (H - horizon);
      const n = 3 + Math.round(rand() * 4);
      for (let i = 0; i < n; i++) waves.push({ y, x: rand() * W, len: 2 + Math.round(depth * 9 * rand()) + 1, v: 2 + depth * 10, depth });
    }

    farIsles = [
      { x: W * 0.36, w: Math.round(W * 0.06), h: 3, town: false },
      { x: W * 0.46, w: Math.round(W * 0.09), h: 5, town: true },
      { x: W * 0.93, w: Math.round(W * 0.07), h: 4, town: true },
    ];
  }

  /* -------------------------------------------------------------- drawing */

  function px(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function drawSky(top, hor) {
    const band = 3;
    for (let y = 0; y < horizon; y += band) {
      const t = Math.pow(y / horizon, 1.6);
      ctx.fillStyle = css(mix(top, hor, t));
      ctx.fillRect(0, y, W, band);
    }
  }

  function drawStars(night, t) {
    if (night <= 0.02) return;
    for (const m of milky) px(m.x, m.y, 1, 1, `rgba(200,210,255,${(m.a * night).toFixed(3)})`);
    for (const s of stars) {
      const tw = 0.55 + 0.45 * Math.sin(s.ph + t * s.tw);
      const a = s.b * tw * night;
      px(s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1, css(s.tint, a));
    }
    // Big Dipper and Polaris
    const ox = W * 0.47, oy = Math.max(horizon * 0.24, 26), sc = Math.min(W * 0.16, horizon * 0.5);
    const pts = DIPPER.map(([x, y]) => [ox + x * sc, oy + y * sc]);
    ctx.fillStyle = `rgba(170,190,255,${(0.16 * night).toFixed(3)})`;
    for (const [a, b] of DIPPER_LINES) line(pts[a], pts[b]);
    for (const [x, y] of pts) px(x - 1, y - 1, 2, 2, `rgba(255,255,255,${(0.95 * night).toFixed(3)})`);
    const pol = [pts[0][0] - sc * 0.08, pts[0][1] - sc * 0.02 - horizon * 0.02];
    px(pol[0], Math.max(1, pol[1]), 2, 2, `rgba(230,240,255,${(0.9 * night).toFixed(3)})`);
  }

  function line([x0, y0], [x1, y1]) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 400; i++) {
      ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  let shooting = null;
  let nextShot = 4;
  function drawShootingStar(night, t, dt) {
    if (night < 0.6) return;
    if (!shooting && t > nextShot) {
      shooting = { x: W * (0.45 + Math.random() * 0.5), y: horizon * (0.05 + Math.random() * 0.3), life: 0 };
      nextShot = t + 7 + Math.random() * 10;
    }
    if (!shooting) return;
    shooting.life += dt;
    const p = shooting.life / 0.9;
    if (p >= 1) { shooting = null; return; }
    for (let i = 0; i < 10; i++) {
      const k = p * 26 - i;
      if (k < 0) continue;
      px(shooting.x - k * 1.6, shooting.y + k * 0.7, 1, 1, `rgba(255,255,255,${((1 - i / 10) * (1 - p) * night).toFixed(3)})`);
    }
  }

  function bodyPos(hourAngle, alt) {
    const x = W * (0.5 + hourAngle / (Math.PI * 1.45));
    const y = horizon - (alt / 50) * horizon * 0.92;
    return [x, y];
  }

  function drawSun(a, hor) {
    if (a.sunAlt < -3) return null;
    const [x, y] = bodyPos(a.sunH, a.sunAlt);
    const low = smooth(12, 0, a.sunAlt);
    const core = mix(hex("#fff4b8"), hex("#ff6a3a"), low);
    const size = Math.round(8 + low * 3);
    for (let r = 4; r >= 1; r--) {
      ctx.fillStyle = css(mix(core, hor, 0.3), 0.07 * r);
      const g = size + r * 5;
      ctx.fillRect(Math.round(x - g / 2), Math.round(y - g / 2), g, g);
    }
    px(x - size / 2, y - size / 2, size, size, css(core));
    px(x - size / 2 + 1, y - size / 2 + 1, Math.ceil(size / 3), Math.ceil(size / 3), css(mix(core, [255, 255, 255], 0.6)));
    return { x, color: core };
  }

  function drawMoon(a, night) {
    if (a.moonAlt < -2) return null;
    const [x, y] = bodyPos(a.moonH, a.moonAlt);
    const size = 8;
    const vis = 0.35 + 0.65 * night;
    for (let r = 3; r >= 1; r--) {
      const g = size + r * 4;
      px(x - g / 2, y - g / 2, g, g, `rgba(200,215,255,${(0.05 * r * a.illum * vis).toFixed(3)})`);
    }
    const x0 = Math.round(x - size / 2), y0 = Math.round(y - size / 2);
    // lit fraction sweeps across the square face (waxing lit on the right)
    const waxing = a.phase < 0.5;
    const litCols = Math.round(a.illum * size);
    for (let c = 0; c < size; c++) {
      const isLit = waxing ? c >= size - litCols : c < litCols;
      ctx.fillStyle = isLit ? `rgba(228,234,245,${vis})` : `rgba(40,48,70,${(0.55 * vis).toFixed(3)})`;
      ctx.fillRect(x0 + c, y0, 1, size);
    }
    // craters
    ctx.fillStyle = `rgba(150,160,185,${(0.55 * vis).toFixed(3)})`;
    ctx.fillRect(x0 + 2, y0 + 2, 2, 2);
    ctx.fillRect(x0 + 5, y0 + 5, 1, 1);
    ctx.fillRect(x0 + 5, y0 + 1, 1, 1);
    return { x, color: [220, 228, 245], strength: a.illum * vis };
  }

  function drawEveningStar(a) {
    // Venus-like bright point that shows in twilight above the sun's side
    if (a.sunAlt > -2 || a.sunAlt < -14) return;
    const strength = smooth(-2, -6, a.sunAlt) * smooth(-14, -10, a.sunAlt);
    const [sx] = bodyPos(a.sunH, 0);
    const x = clamp(sx + (a.sunH > 0 ? -W * 0.06 : W * 0.06), 4, W - 4);
    px(x - 1, horizon * 0.42, 3, 1, `rgba(255,250,230,${strength.toFixed(3)})`);
    px(x, horizon * 0.42 - 1, 1, 3, `rgba(255,250,230,${strength.toFixed(3)})`);
  }

  function drawClouds(day, warm, hor, t) {
    const base = mix(mix([46, 54, 78], [255, 255, 255], day), [255, 186, 150], warm * 0.6);
    const shade = mix(base, hor, 0.35);
    const alpha = 0.35 + 0.55 * day;
    for (const c of clouds) {
      const x = ((c.x + t * c.v) % (W + c.w * 2)) - c.w;
      px(x, c.y, c.w, c.h, css(base, alpha));
      px(x + c.w * 0.2, c.y - 2, c.w * 0.5, 2, css(base, alpha));
      px(x, c.y + c.h - 1, c.w, 1, css(shade, alpha));
    }
  }

  function drawFarIsles(hor, deep, night, t) {
    const col = mix(hor, deep, 0.55);
    for (const isle of farIsles) {
      const x = Math.round(isle.x), y = horizon - isle.h;
      px(x, y, isle.w, isle.h + 1, css(col));
      px(x + 2, y - 2, Math.max(2, isle.w - 6), 2, css(col));
      if (isle.town) {
        px(x + isle.w * 0.35, y - 6, 3, 4, css(col));
        px(x + isle.w * 0.55, y - 4, 2, 2, css(col));
        if (night > 0.3) {
          const on = (k) => 0.5 + 0.5 * Math.sin(t * 0.7 + k * 1.7) > 0.25;
          if (on(1)) px(x + isle.w * 0.35 + 1, y - 5, 1, 1, `rgba(255,214,120,${night.toFixed(2)})`);
          if (on(2)) px(x + isle.w * 0.55, y - 3, 1, 1, `rgba(255,214,120,${night.toFixed(2)})`);
          if (on(3)) px(x + 3, y - 1, 1, 1, `rgba(120,230,255,${(night * 0.9).toFixed(2)})`);
        }
      }
    }
  }

  function drawWater(hor, deep, day, t, reflections) {
    const surface = mix(hor, deep, 0.45);
    for (let y = horizon; y < H; y += 2) {
      const d = (y - horizon) / (H - horizon);
      ctx.fillStyle = css(mix(surface, deep, Math.pow(d, 0.6)));
      ctx.fillRect(0, y, W, 2);
    }
    const hiCol = mix(hor, [255, 255, 255], 0.35);
    const hiAlpha = 0.18 + 0.3 * day;
    for (const w of waves) {
      const x = ((w.x + t * w.v) % (W + 20)) - 10;
      px(x, w.y, w.len, 1, css(hiCol, hiAlpha * (1 - w.depth * 0.4)));
    }
    for (const r of reflections) {
      if (!r) continue;
      for (let y = horizon + 1; y < H; y += 2) {
        const d = (y - horizon) / (H - horizon);
        const wob = Math.sin(t * 2 + y * 0.7) * (1 + d * 4);
        const len = 2 + Math.round(d * 10 + Math.abs(Math.sin(t * 3 + y)) * 4);
        if ((y + Math.floor(t * 6)) % 4 === 0) continue;
        px(r.x - len / 2 + wob, y, len, 1, css(r.color, (r.strength ?? 0.8) * (0.75 - d * 0.5)));
      }
    }
  }

  // block helper: unit size in low-res pixels
  const B = 3;
  function block(bx, by, col, L, top) {
    const c = lit(col, L);
    px(bx, by, B, B, css(c));
    if (top) px(bx, by, B, 1, css(lit(mix(col, [255, 255, 255], 0.25), L)));
  }

  function drawIsland(L, night, t, cx, baseY, scale) {
    const GRASS = hex("#6fbf3f"), DIRT = hex("#7b5232"), STONE = hex("#6d717c"), LOG = hex("#6b4a2b"), LEAF = hex("#3f8f2f"), PLANK = hex("#a87444"), ROOF = hex("#5a3524");
    const cols = Math.round(14 * scale);
    const heights = [];
    for (let i = 0; i < cols; i++) {
      const e = Math.sin((i / cols) * Math.PI);
      heights.push(Math.max(1, Math.round(e * 4 * scale + (i % 3 === 0 ? 1 : 0))));
    }
    const left = Math.round(cx - (cols * B) / 2);
    heights.forEach((h, i) => {
      for (let k = 0; k < h; k++) {
        const y = baseY - (k + 1) * B;
        const col = k === h - 1 ? GRASS : k >= h - 3 ? DIRT : STONE;
        block(left + i * B, y, col, L, k === h - 1);
      }
      // submerged base reflection
      px(left + i * B, baseY, B, 2, css(lit(STONE, L), 0.35));
    });
    const peak = Math.floor(cols / 2);
    const topY = (i) => baseY - heights[i] * B;
    // tree
    const tx = left + Math.round(cols * 0.25) * B;
    const ty = topY(Math.round(cols * 0.25));
    for (let k = 1; k <= 3; k++) block(tx, ty - k * B, LOG, L);
    for (let dx = -2; dx <= 2; dx++) for (let dy = 3; dy <= 4; dy++) block(tx + dx * B, ty - (dy + 1) * B, LEAF, L, dy === 4);
    for (let dx = -1; dx <= 1; dx++) block(tx + dx * B, ty - 6 * B, LEAF, L, true);
    // cabin with a window that lights up at night
    const hx = left + (peak + 1) * B;
    const hy = topY(peak + 1);
    for (let dx = 0; dx < 4; dx++) for (let dy = 1; dy <= 2; dy++) block(hx + dx * B, hy - dy * B, PLANK, L);
    for (let dx = -1; dx < 5; dx++) block(hx + dx * B, hy - 3 * B, ROOF, L, true);
    for (let dx = 0; dx < 3; dx++) block(hx + (dx + 0.5) * B, hy - 4 * B, ROOF, L, true);
    const glow = night;
    px(hx + B + 1, hy - 2 * B + 1, B, B - 1, glow > 0.15 ? `rgba(255,205,110,${(0.4 + 0.6 * glow).toFixed(2)})` : css(lit(hex("#2a3550"), L)));
    if (glow > 0.15) {
      px(hx + B - 1, hy - 2 * B - 1, B + 4, B + 3, `rgba(255,190,90,${(0.12 * glow).toFixed(3)})`);
      px(hx + B + 1, baseY + 2, B, 4, `rgba(255,200,110,${(0.25 * glow).toFixed(3)})`);
    }
    // lantern post
    const lx = left + (cols - 3) * B;
    const ly = topY(cols - 3);
    for (let k = 1; k <= 3; k++) px(lx + 1, ly - k * B, 1, B, css(lit(LOG, L)));
    px(lx, ly - 4 * B, 3, 3, glow > 0.15 ? `rgba(255,214,120,${(0.5 + 0.5 * glow).toFixed(2)})` : css(lit(STONE, L)));
  }

  function drawDrone(L, night, t, x, y) {
    const bob = Math.round(Math.sin(t * 1.6) * 1.5);
    const yy = y + bob;
    const body = css(lit(hex("#2c3242"), L));
    px(x - 4, yy, 9, 2, body);
    px(x - 6, yy - 1, 3, 1, css(lit(hex("#c9d1de"), L), 0.8));
    px(x + 4, yy - 1, 3, 1, css(lit(hex("#c9d1de"), L), 0.8));
    px(x - 1, yy + 2, 3, 2, body);
    const blink = Math.floor(t * 2) % 2 === 0;
    px(x - 4, yy + 1, 1, 1, blink ? "#ff4b4b" : "rgba(255,75,75,.25)");
    px(x + 4, yy + 1, 1, 1, !blink ? "#5dff8a" : "rgba(93,255,138,.25)");
    // faint mist when it sprays over the water
    if (Math.sin(t * 0.35) > 0.6) {
      for (let i = 0; i < 6; i++) px(x - 2 + ((i * 7 + Math.floor(t * 8)) % 5), yy + 5 + i, 1, 1, `rgba(140,230,220,${(0.35 - i * 0.05).toFixed(2)})`);
    }
    px(x - 3, horizon + Math.round((y - horizon) * -0.2) + 6, 7, 1, `rgba(0,0,0,${(0.12 + 0.1 * (1 - night)).toFixed(2)})`);
  }

  /* --------------------------------------------------------------- frame */

  let last = performance.now();
  let clockT = 0;
  let current = null;

  function render(now = performance.now()) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clockT += reduceMotion.matches ? 0 : dt;
    const t = clockT;

    const a = astro(new Date());
    current = a;
    const [top, hor, deep] = palette(a.sunAlt);
    const { L, day, warm } = lightFor(a.sunAlt, a.moonAlt, a.illum);
    const night = 1 - smooth(-12, -2, a.sunAlt);

    drawSky(top, hor);
    drawStars(night, t);
    drawShootingStar(night, t, dt);
    drawEveningStar(a);
    const sun = drawSun(a, hor);
    const moon = drawMoon(a, night);
    drawClouds(day, warm, hor, t);
    drawFarIsles(hor, deep, night, t);
    drawWater(hor, deep, day, t, [sun && a.sunAlt > -1 ? { ...sun, strength: 0.9 } : null, moon && a.moonAlt > 0 ? moon : null]);

    const narrow = W * S < 700;
    drawIsland(L, night, t, W * (narrow ? 0.72 : 0.58), horizon + Math.round((H - horizon) * 0.32), narrow ? 0.9 : 1.15);
    drawIsland(L, night, t, W * (narrow ? 0.12 : 0.97), horizon + Math.round((H - horizon) * 0.62), 0.8);
    drawDrone(L, night, t, Math.round(W * (narrow ? 0.4 : 0.64) + Math.sin(t * 0.25) * W * 0.04), horizon - Math.round(horizon * 0.12));

    hero.style.setProperty("--daylight", day.toFixed(3));
    updateChip(a);
  }

  /* ------------------------------------------------------------ sky chip */

  const previews = [null];
  let previewIndex = 0;
  function computePreviews() {
    const d = new Date();
    const decl = -23.44 * RAD * Math.cos(((2 * Math.PI) / 365) * (dayOfYear(d) + 10));
    const altAt = (h) => altitude((h - (isDST(d) ? 1 : 0) - 0.33 - 12) * 15 * RAD, decl);
    let rise = 7, set = 17;
    for (let h = 3; h < 12; h += 0.05) if (altAt(h) > 0) { rise = h; break; }
    for (let h = 21; h > 12; h -= 0.05) if (altAt(h) > 0) { set = h; break; }
    previews.push(rise + 0.15, 12.5, set - 0.1, 22.5);
  }

  let chipText = "";
  function fmt(h) {
    const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
    const ap = hh >= 12 ? "PM" : "AM";
    return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${ap}`;
  }
  function updateChip(a) {
    if (!chip) return;
    const name = phaseName(a.sunAlt, a.sunH < 0);
    const text = `${overrideHour === null ? "Live sky" : "Preview"}: ${name}, ${fmt(a.clock)}|${moonName(a.phase)}, ${Math.round(a.illum * 100)}% lit`;
    if (text === chipText) return;
    chipText = text;
    const [l1, l2] = text.split("|");
    chip.querySelector("[data-sky-line1]").textContent = l1;
    chip.querySelector("[data-sky-line2]").textContent = l2;
    chip.dataset.mode = overrideHour === null ? "live" : "preview";
    chip.setAttribute("aria-label", `${l1}. ${l2}. Select to preview another time of day.`);
    const icon = chip.querySelector("[data-sky-icon]");
    if (icon) icon.dataset.body = a.sunAlt > -4 ? "sun" : "moon";
  }

  chip?.addEventListener("click", () => {
    previewIndex = (previewIndex + 1) % previews.length;
    overrideHour = previews[previewIndex];
    render();
  });

  /* ------------------------------------------------------------- driving */

  let raf = 0;
  let visible = true;
  let lastPaint = 0;
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (now - lastPaint >= 33) { // ~30 fps is plenty for pixel art
      lastPaint = now;
      render(now);
    }
    if (!reduceMotion.matches) raf = requestAnimationFrame(loop);
  }
  function start() {
    if (!raf) raf = requestAnimationFrame(loop);
  }

  build();
  computePreviews();
  render();
  hero.classList.add("sky-live");
  start();

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  }).observe(hero);
  document.addEventListener("visibilitychange", () => !document.hidden && start());
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      build();
      render();
    }, 120);
  });
  // with reduced motion, still keep the sky in step with the clock
  setInterval(() => reduceMotion.matches && render(), 60000);

  /* ------------------------------------------------- page-wide ambient sky */
  // A quiet version of the same live sky behind the rest of the page:
  // faint stars and Milky Way at night, a soft time-of-day tint by day.

  const amb = document.getElementById("ambientSky");
  if (amb) {
    const actx = amb.getContext("2d", { alpha: false });
    const PAGE_BG = hex("#0a1120");
    let AW = 0, AH = 0, aStars = [], aMilky = [];
    const buildAmbient = () => {
      AW = Math.ceil(window.innerWidth / 4);
      AH = Math.ceil(window.innerHeight / 4);
      amb.width = AW;
      amb.height = AH;
      seed = 4242;
      aStars = Array.from({ length: Math.round((AW * AH) / 70) }, () => ({
        x: rand() * AW, y: rand() * AH, b: 0.3 + rand() * 0.7, tw: 0.4 + rand() * 2, ph: rand() * 6.28, big: rand() < 0.05,
      }));
      aMilky = [];
      for (let i = 0; i < (AW * AH) / 30; i++) {
        const t = rand();
        const spread = (rand() + rand() + rand() - 1.5) * AH * 0.18;
        aMilky.push({ x: AW * (0.1 + 0.85 * t) + spread * 0.4, y: AH * (1 - t) + spread, a: 0.04 + rand() * 0.12 });
      }
    };

    const drawAmbient = (t) => {
      const a = current || astro(new Date());
      const [top, hor] = palette(a.sunAlt);
      const night = 1 - smooth(-12, -2, a.sunAlt);
      // keep it close to the page colour so content stays calm and readable
      const c1 = mix(PAGE_BG, top, 0.22);
      const c2 = mix(PAGE_BG, hor, 0.12 + 0.08 * (1 - night));
      for (let y = 0; y < AH; y += 3) {
        actx.fillStyle = css(mix(c1, c2, y / AH));
        actx.fillRect(0, y, AW, 3);
      }
      if (night > 0.05) {
        for (const m of aMilky) {
          actx.fillStyle = `rgba(200,210,255,${(m.a * night * 0.7).toFixed(3)})`;
          actx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
        for (const st of aStars) {
          const tw = 0.5 + 0.5 * Math.sin(st.ph + t * st.tw);
          actx.fillStyle = `rgba(230,236,255,${(st.b * tw * night * 0.42).toFixed(3)})`;
          const sz = st.big ? 2 : 1;
          actx.fillRect(Math.round(st.x), Math.round(st.y), sz, sz);
        }
      }
    };

    let aRaf = 0, aLast = 0, aT = 0, heroVisible = true;
    const dayTheme = () => document.documentElement.dataset.theme === "day";
    const aLoop = (now) => {
      aRaf = 0;
      if (heroVisible || document.hidden || dayTheme()) return;
      if (now - aLast >= 66) { // ~15 fps is enough for gentle twinkling
        aT += reduceMotion.matches ? 0 : (now - aLast) / 1000;
        aLast = now;
        drawAmbient(aT);
      }
      if (!reduceMotion.matches) aRaf = requestAnimationFrame(aLoop);
    };
    const aStart = () => {
      if (!aRaf) { aLast = performance.now(); aRaf = requestAnimationFrame(aLoop); }
    };

    buildAmbient();
    drawAmbient(0);
    amb.classList.add("is-ready");
    new IntersectionObserver(([e]) => {
      heroVisible = e.intersectionRatio > 0.6;
      if (!heroVisible) aStart();
    }, { threshold: [0, 0.6, 1] }).observe(hero);
    window.addEventListener("resize", () => { buildAmbient(); drawAmbient(aT); });
    document.addEventListener("visibilitychange", () => !document.hidden && aStart());
    new MutationObserver(() => { if (!dayTheme()) { drawAmbient(aT); aStart(); } })
      .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    setInterval(() => reduceMotion.matches && drawAmbient(aT), 60000);
  }

  window.__sky = {
    setHour(h) {
      overrideHour = h === null ? null : clamp(h, 0, 23.99);
      render();
    },
    step(seconds) {
      clockT += seconds;
      render(performance.now());
    },
    state: () => current,
  };
})();
