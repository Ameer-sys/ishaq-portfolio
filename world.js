/*
  Page background below the hero: scrolling down digs down through a block world.
  Grass and dirt under the hero, stone with ores and torch-lit caves, deepslate with
  glowing diamond and redstone, then bedrock and lava at the very bottom.
  It moves slower than the page (parallax) and is dimmed behind the content column.
*/
(() => {
  "use strict";

  const canvas = document.getElementById("worldBg");
  const hero = document.getElementById("spawn");
  if (!canvas || !hero) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const S = 4; // css px per canvas px
  const B = 8; // canvas px per block (32 css px)
  const PAR = 0.62; // background scroll speed relative to the page

  /* ------------------------------------------------------------- noise */

  function hash(x, y, s = 0) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }

  function noise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  const fbm = (x, y, s) => noise(x, y, s) * 0.65 + noise(x * 2.1, y * 2.1, s + 7) * 0.35;

  /* ------------------------------------------------------------ palette */

  const C = {
    grass: "#5fa836", grassHi: "#7cc64b", dirt: "#7b5232", dirtLo: "#664228",
    stone: "#77797f", stoneLo: "#65676d", stoneHi: "#8a8c92",
    deep: "#4a4c55", deepLo: "#3c3e46", deepHi: "#575a64",
    bedrock: "#2c2c30", bedrockHi: "#45454a",
    air: "#0b0f19", airLo: "#080b13",
    coal: "#1d1d20", iron: "#d6ae92", copper: "#d9764a",
    diamond: "#4fe3ec", redstone: "#ff3434", gold: "#f6e24a", lapis: "#3a62d8",
    lava: "#ff7a1a", lavaHi: "#ffc24a", torch: "#ffcf6a",
  };

  const GLOWS = new Set(["diamond", "redstone", "gold", "lava", "torch"]);

  /* ------------------------------------------------------------- world */

  let W = 0, H = 0, cols = 0, totalRows = 1, heroH = 0;

  function measure() {
    W = Math.ceil(window.innerWidth / S);
    H = Math.ceil(window.innerHeight / S);
    canvas.width = W;
    canvas.height = H;
    cols = Math.ceil(W / B) + 1;
    heroH = hero.offsetHeight;
    const doc = document.documentElement.scrollHeight;
    totalRows = Math.max(40, Math.ceil(((doc - heroH) * PAR + window.innerHeight) / (B * S)));
  }

  // What is at block (c, r)? r = 0 is the surface just under the hero.
  function blockAt(c, r) {
    if (r < 0) return null;
    const f = r / totalRows;
    if (r === 0) return "grass";
    const dirtDepth = 3 + Math.floor(noise(c * 0.25, 0.5, 3) * 3);
    if (r <= dirtDepth) return "dirt";
    if (r >= totalRows - 2 - Math.floor(hash(c, 9, 1) * 2)) return "bedrock";

    const deepLine = 0.58 + (noise(c * 0.18, 2.5, 5) - 0.5) * 0.08;
    const deep = f > deepLine;

    // caves get bigger and more common with depth
    const caveN = fbm(c * 0.11, r * 0.16, 11);
    const caveCut = 0.74 - Math.min(0.12, f * 0.16);
    if (r > dirtDepth + 2 && caveN > caveCut) {
      if (f > 0.86 && noise(c * 0.2, r * 0.2, 23) > 0.5) return "lava";
      // torches stand on cave floors
      if (blockSolid(c, r + 1) && hash(c, r, 31) < 0.06) return "torch";
      return "air";
    }

    const h = hash(c, r, 17);
    if (!deep) {
      if (h < 0.03) return "coal";
      if (h < 0.046) return "iron";
      if (h < 0.056) return "copper";
      return "stone";
    }
    if (h < 0.014) return "diamond";
    if (h < 0.03) return "redstone";
    if (h < 0.04) return "gold";
    if (h < 0.049) return "lapis";
    return "deep";
  }

  function blockSolid(c, r) {
    const f = r / totalRows;
    if (r <= 3) return true;
    const caveN = fbm(c * 0.11, r * 0.16, 11);
    return !(caveN > 0.74 - Math.min(0.12, f * 0.16));
  }

  /* -------------------------------------------------------------- draw */

  function speckle(x, y, c, r, col, n, seed) {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const sx = Math.floor(hash(c, r, seed + i) * (B - 2));
      const sy = Math.floor(hash(c, r, seed + i + 50) * (B - 2));
      ctx.fillRect(x + sx, y + sy, 2, 2);
    }
  }

  function drawBlock(type, x, y, c, r, t) {
    switch (type) {
      case "grass":
        ctx.fillStyle = C.dirt; ctx.fillRect(x, y, B, B);
        ctx.fillStyle = C.grass; ctx.fillRect(x, y, B, 3);
        ctx.fillStyle = C.grassHi; ctx.fillRect(x + Math.floor(hash(c, 1, 2) * 5), y, 3, 1);
        ctx.fillStyle = C.grass; ctx.fillRect(x + Math.floor(hash(c, 2, 2) * 6), y + 3, 2, 1);
        return;
      case "dirt":
        ctx.fillStyle = C.dirt; ctx.fillRect(x, y, B, B);
        speckle(x, y, c, r, C.dirtLo, 3, 1);
        return;
      case "stone": case "coal": case "iron": case "copper":
        ctx.fillStyle = C.stone; ctx.fillRect(x, y, B, B);
        speckle(x, y, c, r, C.stoneLo, 3, 3);
        speckle(x, y, c, r, C.stoneHi, 1, 9);
        if (type !== "stone") speckle(x, y, c, r, C[type], 4, 13);
        return;
      case "deep": case "diamond": case "redstone": case "gold": case "lapis":
        ctx.fillStyle = C.deep; ctx.fillRect(x, y, B, B);
        ctx.fillStyle = C.deepLo; ctx.fillRect(x, y + B - 1, B, 1);
        speckle(x, y, c, r, C.deepHi, 2, 5);
        if (type !== "deep") speckle(x, y, c, r, C[type], 4, 13);
        return;
      case "bedrock":
        ctx.fillStyle = C.bedrock; ctx.fillRect(x, y, B, B);
        speckle(x, y, c, r, C.bedrockHi, 4, 7);
        return;
      case "lava": {
        ctx.fillStyle = C.lava; ctx.fillRect(x, y, B, B);
        const s = Math.floor(t * 3 + hash(c, r, 4) * 8) % B;
        ctx.fillStyle = C.lavaHi;
        ctx.fillRect(x + s, y + 2, 3, 2);
        ctx.fillRect(x + ((s + 4) % B), y + 5, 2, 2);
        return;
      }
      case "air": case "torch":
        ctx.fillStyle = (c + r) % 2 ? C.air : C.airLo; ctx.fillRect(x, y, B, B);
        if (type === "torch") {
          ctx.fillStyle = "#6b4a2b"; ctx.fillRect(x + 3, y + 3, 2, 5);
        }
        return;
    }
  }

  function glowFor(type, x, y, c, r, t, strength) {
    const pulse = 0.65 + 0.35 * Math.sin(t * 1.6 + hash(c, r, 8) * 6.28);
    if (type === "torch") {
      const flick = 0.75 + 0.25 * Math.sin(t * 9 + hash(c, r, 3) * 9) * Math.sin(t * 5.3);
      for (let k = 3; k >= 1; k--) {
        ctx.fillStyle = `rgba(255,190,90,${(0.05 * k * flick * strength).toFixed(3)})`;
        const g = B + k * 10;
        ctx.fillRect(x + B / 2 - g / 2, y + B / 2 - g / 2, g, g);
      }
      ctx.fillStyle = `rgba(255,214,120,${(0.95 * strength).toFixed(3)})`;
      ctx.fillRect(x + 3, y + 1, 2, 2);
      return;
    }
    const col = type === "lava" ? "255,140,40" : type === "diamond" ? "79,227,236" : type === "redstone" ? "255,52,52" : "246,226,74";
    const amt = (type === "lava" ? 0.16 : 0.1) * pulse * strength;
    const g = B + 8;
    ctx.fillStyle = `rgba(${col},${amt.toFixed(3)})`;
    ctx.fillRect(x - 4, y - 4, g, g);
    if (type !== "lava") speckle(x, y, c, r, `rgba(${col},${(0.55 * pulse * strength).toFixed(3)})`, 4, 13);
    else {
      ctx.fillStyle = `rgba(255,170,60,${(0.4 * strength).toFixed(3)})`;
      ctx.fillRect(x, y, B, B);
    }
  }

  // drifting motes for a bit of life
  const motes = Array.from({ length: 28 }, (_, i) => ({ x: hash(i, 1, 77), y: hash(i, 2, 77), v: 0.2 + hash(i, 3, 77) * 0.5, p: hash(i, 4, 77) * 6.28 }));

  function render(t) {
    const day = document.documentElement.dataset.theme === "day";
    const scrollY = window.scrollY;
    const shift = scrollY < heroH ? scrollY - heroH : (scrollY - heroH) * PAR;
    // screen y (canvas px) of world row 0
    const y0 = -shift / S;

    ctx.fillStyle = day ? "#d9e0e8" : "#0a1120";
    ctx.fillRect(0, 0, W, H);

    const firstRow = Math.max(0, Math.floor(-y0 / B));
    const lastRow = Math.min(totalRows - 1, Math.ceil((H - y0) / B));
    const glows = [];
    for (let r = firstRow; r <= lastRow; r++) {
      const y = Math.round(y0 + r * B);
      for (let c = 0; c < cols; c++) {
        const type = blockAt(c, r);
        if (!type) continue;
        const x = c * B;
        drawBlock(type, x, y, c, r, t);
        if (GLOWS.has(type)) glows.push([type, x, y, c, r]);
      }
    }

    // Dim the world so it stays a background, strongest behind the content column.
    ctx.fillStyle = day ? "rgba(217,224,232,0.8)" : "rgba(10,17,32,0.58)";
    ctx.fillRect(0, 0, W, H);
    const narrow = window.innerWidth < 900;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    const mid = day ? "217,224,232" : "10,17,32";
    const edge = narrow ? 0.55 : 0.05;
    const core = narrow ? 0.62 : 0.62;
    g.addColorStop(0, `rgba(${mid},${edge})`);
    g.addColorStop(0.16, `rgba(${mid},${core})`);
    g.addColorStop(0.84, `rgba(${mid},${core})`);
    g.addColorStop(1, `rgba(${mid},${edge})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Emissive blocks shine through the dimming, softly.
    const strength = day ? 0.35 : 1;
    for (const [type, x, y, c, r] of glows) {
      const centre = narrow ? 0.45 : Math.abs(x / W - 0.5) < 0.34 ? 0.55 : 1;
      glowFor(type, x, y, c, r, t, strength * centre);
    }

    if (!day && y0 < H) {
      for (const m of motes) {
        const mx = (m.x * W + Math.sin(t * 0.3 + m.p) * 6) % W;
        const my = ((m.y * H - t * m.v * 4) % H + H) % H;
        if (my < y0) continue;
        ctx.fillStyle = `rgba(200,220,255,${(0.08 + 0.08 * Math.sin(t + m.p)).toFixed(3)})`;
        ctx.fillRect(Math.round(mx), Math.round(my), 1, 1);
      }
    }
  }

  /* ------------------------------------------------------------ driving */

  let raf = 0, last = performance.now(), t = 0, lastPaint = 0, needsPaint = true;

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    const animate = !reduceMotion.matches;
    if (animate) t += Math.min(0.1, (now - last) / 1000);
    last = now;
    const heroCovers = window.scrollY < heroH - window.innerHeight; // hero fills the screen
    if (!heroCovers && (needsPaint || (animate && now - lastPaint > 66))) {
      render(t);
      lastPaint = now;
      needsPaint = false;
    }
    if (animate || needsPaint) raf = requestAnimationFrame(loop);
  }

  const kick = () => {
    needsPaint = true;
    if (!raf) raf = requestAnimationFrame(loop);
  };

  measure();
  render(0);
  canvas.classList.add("is-ready");
  kick();

  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", () => { measure(); kick(); });
  document.addEventListener("visibilitychange", kick);
  new MutationObserver(kick).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // the page grows once projects render; re-measure after layout settles
  window.addEventListener("load", () => { measure(); kick(); });
  setTimeout(() => { measure(); kick(); }, 1200);
})();
