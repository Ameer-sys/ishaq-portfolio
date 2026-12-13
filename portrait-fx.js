/*
  Hero portrait glitch: every so often (and on hover or tap) the photo briefly
  slips into a digital glitch, breaks into pixel blocks under falling code,
  then a scan line rebuilds it. About one second; the photo is untouched
  the rest of the time. Off for prefers-reduced-motion.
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

  const base = document.createElement("canvas");
  const red = document.createElement("canvas");
  const cyan = document.createElement("canvas");
  const small = document.createElement("canvas");
  let W = 0, H = 0, dpr = 1, ready = false;

  const GLYPHS = "01<>{}[]/=;:#$+*ABCDEF0123456789";
  let rain = [];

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
    tint(red, "#ff3048");
    tint(cyan, "#30e6ff");

    const colW = 11 * dpr;
    rain = Array.from({ length: Math.ceil(W / colW) }, (_, i) => ({
      x: i * colW,
      y: Math.random() * H,
      v: (220 + Math.random() * 380) * dpr,
      seed: Math.floor(Math.random() * 1000),
    }));
    ready = true;
  }

  function pixelate(block) {
    const sw = Math.max(1, Math.round(W / block));
    const sh = Math.max(1, Math.round(H / block));
    small.width = sw;
    small.height = sh;
    const s = small.getContext("2d");
    s.imageSmoothingEnabled = true;
    s.drawImage(base, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, sw, sh, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
  }

  function slices(k) {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const h = (4 + Math.random() * 26) * dpr;
      const y = Math.random() * (H - h);
      const off = (Math.random() - 0.5) * 46 * dpr * k;
      ctx.drawImage(base, 0, y, W, h, off, y, W, h);
    }
  }

  function split(k) {
    const off = 7 * dpr * k;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.55 * k;
    ctx.drawImage(red, off, 0);
    ctx.drawImage(cyan, -off, 0);
    ctx.restore();
  }

  function codeRain(alpha, dt) {
    ctx.save();
    ctx.font = `600 ${10 * dpr}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = "top";
    for (const col of rain) {
      col.y = (col.y + col.v * dt) % (H + 120 * dpr);
      for (let k = 0; k < 7; k++) {
        const y = col.y - k * 12 * dpr;
        if (y < -12 || y > H) continue;
        const ch = GLYPHS[(col.seed + k * 7 + Math.floor(col.y / (12 * dpr))) % GLYPHS.length];
        ctx.fillStyle = k === 0 ? `rgba(225,255,210,${alpha})` : `rgba(116,196,71,${(alpha * (1 - k / 7)).toFixed(3)})`;
        ctx.fillText(ch, col.x, y);
      }
    }
    ctx.restore();
  }

  function scanlines(alpha) {
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let y = 0; y < H; y += 3 * dpr) ctx.fillRect(0, y, W, dpr);
  }

  const DURATION = 1150;
  let playing = false, start = 0, last = 0;

  function frame(now) {
    const p = (now - start) / DURATION;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);

    if (p < 0.28) {
      // 1. signal glitch: jolting slices and colour split
      const k = Math.sin((p / 0.28) * Math.PI) * 0.8 + 0.2;
      ctx.drawImage(base, 0, 0);
      slices(k);
      split(k);
      scanlines(0.18 * k);
    } else if (p < 0.68) {
      // 2. break into blocks under falling code
      const q = (p - 0.28) / 0.4;
      const block = (6 + Math.sin(q * Math.PI) * 20) * dpr;
      pixelate(block);
      ctx.fillStyle = `rgba(4,10,6,${(0.35 * Math.sin(q * Math.PI)).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      codeRain(0.85 * Math.sin(q * Math.PI) + 0.15, dt);
      if (Math.random() < 0.35) slices(0.4);
    } else if (p < 1) {
      // 3. scan line rebuilds the clean photo from the top
      const q = (p - 0.68) / 0.32;
      const sweep = Math.round(q * H);
      pixelate(8 * dpr);
      codeRain(0.4 * (1 - q), dt);
      ctx.drawImage(base, 0, 0, W, sweep, 0, 0, W, sweep);
      ctx.fillStyle = "rgba(155,224,95,0.9)";
      ctx.fillRect(0, sweep - 2 * dpr, W, 2 * dpr);
      ctx.fillStyle = "rgba(155,224,95,0.25)";
      ctx.fillRect(0, sweep - 10 * dpr, W, 8 * dpr);
    } else {
      playing = false;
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
    start = last = performance.now();
    cv.classList.add("is-on");
    requestAnimationFrame(frame);
  }

  let timer = 0, inView = true;
  function schedule(delay = 9000 + Math.random() * 6000) {
    clearTimeout(timer);
    timer = setTimeout(() => (inView ? play() : schedule()), delay);
  }

  let lastHover = 0;
  function poke() {
    const now = performance.now();
    if (now - lastHover < 2200) return;
    lastHover = now;
    play();
  }
  fig.addEventListener("pointerenter", poke);
  fig.addEventListener("click", poke);

  new IntersectionObserver(([e]) => (inView = e.isIntersecting)).observe(fig);
  window.addEventListener("resize", () => { ready = false; });

  const begin = () => {
    prepare();
    schedule(2600); // first glitch shortly after the page settles
  };
  if (img.complete) begin();
  else img.addEventListener("load", begin, { once: true });

  window.__portraitFx = { play };
})();
