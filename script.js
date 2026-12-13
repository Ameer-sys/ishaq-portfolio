(() => {
  "use strict";

  const data = window.portfolioData;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  const byNewest = (a, b) => (b.sort || "").localeCompare(a.sort || "");
  const projectsById = new Map(data.projects.map((project) => [project.id, project]));

  /* ---------------------------------------------------------------- icons */

  function iconFor(name, size = 16) {
    const entry = data.icons[name];
    const key = entry ? entry[0] : null;
    if (key && !key.startsWith("#")) {
      return `<img src="assets/icons/${escapeHtml(key)}.svg" alt="" width="${size}" height="${size}" loading="lazy" />`;
    }
    return "";
  }

  function glyphFor(name) {
    const entry = data.icons[name];
    if (entry && entry[0].startsWith("#")) return entry[0].slice(1);
    return name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
  }

  /* ---------------------------------------------------------- pixel art */

  function artFor(project) {
    const v = project.visual;
    const map = {
      drone: `<div class="art art-drone" style="--art-glow: rgb(242 193 78 / .22)"><div class="craft"><i></i><i></i><em></em><b></b></div><div class="spray"></div></div>`,
      arcane: `<div class="art art-arcane" style="--art-glow: rgb(242 128 40 / .3)"><div class="ring"></div></div>`,
      cradle: `<div class="art art-cradle" style="--art-glow: rgb(255 79 216 / .25)"><div class="strings"></div></div>`,
    };
    if (map[v]) return map[v];
    // Fallback: the project's own tech logos, large, on the block grid.
    const logos = project.stack
      .map((name) => data.icons[name]?.[0])
      .filter((key) => key && !key.startsWith("#"))
      .slice(0, 3);
    return `<div class="art art-logos">${logos
      .map((key) => `<span class="logo-tile"><img src="assets/icons/${escapeHtml(key)}.svg" alt="" loading="lazy" /></span>`)
      .join("")}</div>`;
  }

  function mediaFor(project, variant) {
    const cls = variant === "dialog" ? "dialog-art" : "card-art";
    if (project.image) {
      const fit = project.image.fit || "cover";
      let extra = "";
      if (variant === "dialog" && project.id === "blockbuilt") {
        extra = `<img src="assets/projects/blockbuilt-calendar.webp" alt="BlockBuilt 90-day challenge calendar" loading="lazy" />`;
      }
      return `<div class="${cls} fit-${fit}"><img src="${escapeHtml(project.image.src)}" alt="${escapeHtml(project.image.alt)}" loading="lazy" />${extra}</div>`;
    }
    return `<div class="${cls}" aria-hidden="true">${artFor(project)}</div>`;
  }

  function statusKind(status = "") {
    const s = status.toLowerCase();
    if (s.includes("live")) return "live";
    if (s.includes("progress") || s.includes("development")) return "progress";
    return "";
  }

  /* -------------------------------------------------------------- cards */

  function stackChips(stack, limit) {
    const items = limit ? stack.slice(0, limit) : stack;
    const more = limit && stack.length > limit ? `<span class="stack-chip">+${stack.length - limit}</span>` : "";
    return `<div class="stack-row">${items
      .map((name) => `<span class="stack-chip">${iconFor(name)}${escapeHtml(name)}</span>`)
      .join("")}${more}</div>`;
  }

  function cardHtml(project, compact) {
    const heading = compact ? "h4" : "h3";
    return `
      <article class="card ${compact ? "card-compact" : "card-featured"}" data-card="${project.id}">
        ${mediaFor(project, "card")}
        <div class="card-body">
          <p class="card-top">
            <span class="status" data-kind="${statusKind(project.status)}">${escapeHtml(project.status)}</span>
            <span>${escapeHtml(project.date)}</span>
          </p>
          <${heading}><button class="card-link" type="button" data-project="${project.id}">${escapeHtml(project.title)}</button></${heading}>
          <p class="card-tagline">${escapeHtml(project.tagline)}</p>
          ${compact ? "" : `<p class="card-summary">${escapeHtml(project.summary)}</p>`}
          ${project.award ? `<p class="card-award"><svg class="px" aria-hidden="true"><use href="#px-trophy"/></svg>${escapeHtml(project.award)}</p>` : ""}
          ${stackChips(project.stack, compact ? 4 : 0)}
          ${compact ? "" : `<p class="card-cta" aria-hidden="true">Read the details</p>`}
        </div>
      </article>`;
  }

  function renderProjects() {
    const featured = data.projects.filter((p) => p.featured);
    const everything = [...data.projects].sort(byNewest);
    $("#featuredProjects").innerHTML = featured.map((p) => cardHtml(p, false)).join("");
    // The grid holds every project; featured ones only show up when a filter is active.
    $("#projectGrid").innerHTML = everything.map((p) => cardHtml(p, true)).join("");
    const applyFilter = (key) => {
      $$("#projectGrid .card").forEach((card) => {
        const project = projectsById.get(card.dataset.card);
        card.hidden = key === "all" ? Boolean(project.featured) : !project.tags.includes(key);
      });
    };
    applyFilter("all");
    const setCount = (id, n) => {
      const el = $(id);
      if (el) el.textContent = String(n);
    };
    setCount("#projectCount", data.projects.length);
    setCount("#hackathonCount", data.projects.filter((p) => p.tags.includes("hackathon")).length);
    setCount("#leadershipCount", data.experience.filter((e) => e.group === "leadership").length);

    const filters = $("#projectFilters");
    filters.innerHTML = data.filters
      .map((f) => {
        const n = f.key === "all" ? everything.length - featured.length : everything.filter((p) => p.tags.includes(f.key)).length;
        return `<button class="tab" type="button" role="tab" aria-selected="${f.key === "all"}" data-filter="${f.key}">${escapeHtml(f.label)}<span class="count">${n}</span></button>`;
      })
      .join("");

    filters.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-filter]");
      if (!tab) return;
      $$(".tab", filters).forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      applyFilter(tab.dataset.filter);
    });

    document.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-project]");
      if (trigger) openProject(trigger.dataset.project, trigger);
    });
  }

  /* ------------------------------------------------------------- dialog */

  const dialog = $("#projectDialog");
  let lastTrigger = null;

  function linkButton(link) {
    const cls = link.kind === "live" ? "btn-diamond" : link.kind === "video" ? "btn-grass" : "btn-stone";
    const icon = link.kind === "code" ? iconFor("GitHub", 18) : link.kind === "video" ? `<img src="assets/icons/youtube.svg" alt="" width="18" height="18" />` : `<svg class="px" aria-hidden="true"><use href="#px-out"/></svg>`;
    return `<a class="btn ${cls}" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${icon}${escapeHtml(link.label)}<span class="visually-hidden"> (opens in a new tab)</span></a>`;
  }

  function openProject(id, trigger) {
    const project = projectsById.get(id);
    if (!project || !dialog) return;
    lastTrigger = trigger || null;
    const facts = [
      ["When", project.date],
      ["My role", project.role],
      ["Team", project.team],
      ["Status", project.status],
    ].filter(([, v]) => v);

    $("#dialogBody").innerHTML = `
      ${mediaFor(project, "dialog")}
      <div class="dialog-content">
        <span class="card-tagline">${escapeHtml(project.tagline)}</span>
        <h2 id="dialogTitle">${escapeHtml(project.title)}</h2>
        ${project.award ? `<span class="card-award"><svg class="px" aria-hidden="true"><use href="#px-trophy"/></svg>${escapeHtml(project.award)}</span>` : ""}
        <p class="card-summary">${escapeHtml(project.summary)}</p>
        <dl class="dialog-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>
        <ul>${project.details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>
        ${stackChips(project.stack)}
        ${project.links.length ? `<div class="dialog-links">${project.links.map(linkButton).join("")}</div>` : `<p class="section-note" style="margin-top:20px">No public link for this one yet. Ask me for a walkthrough.</p>`}
      </div>`;

    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.scrollTop = 0;
    history.replaceState(null, "", `#project-${id}`);
    unlock("opened", "Opened a project");
  }

  function closeProject() {
    if (dialog.open) dialog.close();
  }

  dialog?.addEventListener("close", () => {
    if (location.hash.startsWith("#project-")) history.replaceState(null, "", "#builds");
    lastTrigger?.focus({ preventScroll: true });
  });
  $("#dialogClose")?.addEventListener("click", closeProject);
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeProject();
  });

  /* ---------------------------------------------------------- highlights */

  function renderAdvancements() {
    $("#advancements").innerHTML = data.achievements
      .map(
        (a, i) => `<li class="advancement" style="--i:${i}"><svg class="px" aria-hidden="true"><use href="#px-${a.icon}"/></svg><div><strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.detail)}</span></div></li>`
      )
      .join("");
  }

  /* ------------------------------------------------------------ quests */

  function renderQuests() {
    const tabs = $("#questTabs");
    const panel = $("#questPanel");
    tabs.innerHTML = data.experienceGroups
      .map(
        (g, i) =>
          `<button class="tab" type="button" role="tab" id="quest-tab-${g.key}" aria-controls="questPanel" aria-selected="${i === 0}" data-group="${g.key}">${escapeHtml(g.label)}</button>`
      )
      .join("");

    const show = (key) => {
      $$(".tab", tabs).forEach((t) => t.setAttribute("aria-selected", String(t.dataset.group === key)));
      panel.setAttribute("aria-labelledby", `quest-tab-${key}`);
      panel.innerHTML = data.experience
        .filter((e) => e.group === key)
        .map(
          (e) => `
          <article class="quest">
            <time>${escapeHtml(e.date)}</time>
            <div>
              <h3>${escapeHtml(e.org)}</h3>
              <p class="quest-role">${escapeHtml(e.title)}${e.place ? ` <span class="quest-place">in ${escapeHtml(e.place)}</span>` : ""}</p>
              <ul>${e.points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
              ${e.project ? `<button class="quest-link" type="button" data-project="${e.project}">See ${escapeHtml(projectsById.get(e.project)?.title || "the project")}</button>` : ""}
            </div>
          </article>`
        )
        .join("");
    };

    tabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-group]");
      if (tab) show(tab.dataset.group);
    });
    tabs.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const all = $$(".tab", tabs);
      const i = all.indexOf(document.activeElement);
      if (i < 0) return;
      event.preventDefault();
      const next = all[(i + (event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1) + all.length) % all.length];
      next.focus();
      show(next.dataset.group);
    });
    show(data.experienceGroups[0].key);
  }

  /* ------------------------------------------------------------ skills */

  function renderSkills() {
    const usedIn = (name) =>
      data.projects
        .filter((p) => p.stack.some((s) => s === name || (name === "Python" && s === "Pandas")))
        .map((p) => p.title);

    $("#skillsList").innerHTML = data.skills
      .map(
        (group) => `
        <section class="inv-group" aria-label="${escapeHtml(group.category)}">
          <h3>${escapeHtml(group.category)} <span>${group.items.length} items</span></h3>
          <div class="slots">
            ${group.items
              .map((name) => {
                const note = data.icons[name]?.[1] || "";
                const projects = usedIn(name).slice(0, 3);
                const graphic = iconFor(name, 32) || `<span class="glyph" aria-hidden="true">${escapeHtml(glyphFor(name))}</span>`;
                const label = `${name}. ${note}${projects.length ? `. Used in ${projects.join(", ")}` : ""}`;
                return `<div class="slot" tabindex="0" aria-label="${escapeHtml(label)}">
                  ${graphic}<span>${escapeHtml(name)}</span>
                  <span class="tip" aria-hidden="true"><strong>${escapeHtml(name)}</strong>${escapeHtml(note)}${projects.length ? `<em>Used in ${escapeHtml(projects.join(", "))}</em>` : ""}</span>
                </div>`;
              })
              .join("")}
          </div>
        </section>`
      )
      .join("");
  }

  // Keep skill tooltips inside the viewport on narrow screens.
  function nudgeTip(slot) {
    const tip = slot.querySelector(".tip");
    if (!tip) return;
    tip.style.setProperty("--tip-shift", "0px");
    tip.style.display = "block";
    const r = tip.getBoundingClientRect();
    const pad = 8;
    let shift = 0;
    if (r.right > window.innerWidth - pad) shift = window.innerWidth - pad - r.right;
    if (r.left + shift < pad) shift = pad - r.left;
    tip.style.setProperty("--tip-shift", `${Math.round(shift)}px`);
    tip.style.display = "";
  }
  document.addEventListener("pointerover", (e) => {
    const slot = e.target.closest?.(".slot");
    if (slot) nudgeTip(slot);
  });
  document.addEventListener("focusin", (e) => {
    const slot = e.target.closest?.(".slot");
    if (slot) nudgeTip(slot);
  });

  /* -------------------------------------------------------- navigation */

  const topbar = $("#topbar");
  const sections = $$("main > section[id]");
  const hotbarLinks = $$("#hotbar a");
  const topLinks = $$(".topnav a");

  function syncNavigation() {
    topbar.classList.toggle("is-solid", window.scrollY > 40);
    const line = window.scrollY + window.innerHeight * 0.35;
    let current = sections[0];
    for (const section of sections) if (section.offsetTop <= line) current = section;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = sections.at(-1);
    const hash = `#${current.id}`;
    [...hotbarLinks, ...topLinks].forEach((link) => {
      if (link.getAttribute("href") === hash) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  let navFrame = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (!navFrame) navFrame = requestAnimationFrame(() => ((navFrame = 0), syncNavigation()));
    },
    { passive: true }
  );
  window.addEventListener("resize", syncNavigation);

  function flashSlot(link) {
    link.classList.add("is-flash");
    clearTimeout(link._flash);
    link._flash = setTimeout(() => link.classList.remove("is-flash"), 900);
  }

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest("input, textarea, select, [contenteditable]")) return;
    if (dialog?.open || gameRunning) return;
    const n = Number(event.key);
    if (n >= 1 && n <= hotbarLinks.length) {
      const link = hotbarLinks[n - 1];
      const target = $(link.getAttribute("href"));
      target?.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth" });
      history.replaceState(null, "", link.getAttribute("href"));
      flashSlot(link);
    }
  });

  hotbarLinks.forEach((link) => link.addEventListener("click", () => flashSlot(link)));

  /* ------------------------------------------------------------- theme */

  const themeToggle = $("#themeToggle");
  function syncThemeButton() {
    const day = document.documentElement.dataset.theme === "day";
    const label = day ? "Switch to night mode" : "Switch to day mode";
    themeToggle.setAttribute("aria-label", label);
    themeToggle.title = label;
    document.querySelector('meta[name="theme-color"]').setAttribute("content", day ? "#dfe9f2" : "#0e1627");
  }
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "day" ? "night" : "day";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("portfolio-theme", next);
    } catch {}
    syncThemeButton();
  });
  syncThemeButton();

  /* ------------------------------------------------------ advancements */

  const unlocked = new Set();
  const toast = $("#toast");
  let toastTimer = 0;
  function unlock(key, text) {
    if (unlocked.has(key)) return;
    unlocked.add(key);
    $("#toastText").textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 3200);
  }
  $$("[data-advancement='resume']").forEach((a) => a.addEventListener("click", () => unlock("resume", "Grabbed the résumé")));

  /* ------------------------------------------------------------ contact */

  const form = $("#contactForm");
  const formStatus = $("#formStatus");
  const sendButton = $("#sendMessageButton");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formStatus.removeAttribute("data-state");
    formStatus.textContent = "Sending…";
    sendButton.disabled = true;
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
      });
      if (!response.ok) throw new Error(String(response.status));
      form.reset();
      formStatus.dataset.state = "ok";
      formStatus.textContent = "Message sent. I'll reply by email.";
      unlock("message", "Sent a message");
    } catch {
      formStatus.dataset.state = "error";
      formStatus.innerHTML = 'The form didn\'t go through. Email me directly at <a href="mailto:Ishaqnasiru29@gmail.com">Ishaqnasiru29@gmail.com</a>.';
    } finally {
      sendButton.disabled = false;
    }
  });

  /* =============================================================== game */

  const canvas = $("#techGame");
  const ctx = canvas.getContext("2d");
  const startButton = $("#startGame");
  const gameStatus = $("#gameStatus");
  const W = canvas.width;
  const H = canvas.height;
  const T = 24; // tile size
  const ORES = ["Py", "C++", "C#", "JS", "TS", "SQL", "API", "Git", "IoT", "AI", "ESP", "UX"];
  const ORE_COLORS = ["#5ed6cf", "#f2c14e", "#ff6b6b", "#9be05f", "#8fb2ff", "#e88bff"];
  const keys = new Set();
  let gameRunning = false;
  let frame = 0;
  let last = 0;
  let timeLeft = 45;
  let score = 0;
  let hurtUntil = 0;
  let player, ores, lava, orbs;

  const ground = document.createElement("canvas");
  ground.width = W;
  ground.height = H;
  (function paintGround() {
    const g = ground.getContext("2d");
    const shades = ["#5e9e35", "#67ab3a", "#589530", "#6fb540"];
    let seed = 7;
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let y = 0; y < H; y += T) {
      for (let x = 0; x < W; x += T) {
        g.fillStyle = shades[Math.floor(rand() * shades.length)];
        g.fillRect(x, y, T, T);
        g.fillStyle = "rgba(0,0,0,0.08)";
        for (let i = 0; i < 3; i++) g.fillRect(x + Math.floor(rand() * 20), y + Math.floor(rand() * 20), 4, 4);
        g.fillStyle = "rgba(255,255,255,0.07)";
        g.fillRect(x + Math.floor(rand() * 20), y + Math.floor(rand() * 20), 4, 4);
      }
    }
  })();

  function cellsFree(taken, x, y) {
    return !taken.some((t) => Math.abs(t.x - x) < T * 2 && Math.abs(t.y - y) < T * 2);
  }

  function place(taken, count, make) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < 2000) {
      const x = T * (3 + Math.floor(Math.random() * (W / T - 5)));
      const y = T * (3 + Math.floor(Math.random() * (H / T - 5)));
      if (x < T * 6 && Math.abs(y - H / 2) < T * 3) continue; // keep spawn clear
      if (!cellsFree(taken, x, y)) continue;
      const item = make(x, y, out.length);
      taken.push(item);
      out.push(item);
    }
    return out;
  }

  function resetGame() {
    score = 0;
    timeLeft = 45;
    hurtUntil = 0;
    player = { x: T * 2, y: H / 2 - T, w: 30, h: 36, speed: 3.4, dir: 1 };
    const taken = [{ x: player.x, y: player.y }];
    lava = place(taken, 7, (x, y) => ({ x, y, w: T * 2, h: T * 2 }));
    ores = place(taken, 12, (x, y, i) => ({ x, y, w: T * 1.5, h: T * 1.5, label: ORES[i % ORES.length], color: ORE_COLORS[i % ORE_COLORS.length], mined: false }));
    orbs = place(taken, 2, (x, y) => ({ x, y, w: 18, h: 18, used: false }));
  }

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function update(dt, now) {
    const left = keys.has("arrowleft") || keys.has("a");
    const right = keys.has("arrowright") || keys.has("d");
    const up = keys.has("arrowup") || keys.has("w");
    const down = keys.has("arrowdown") || keys.has("s");
    const step = player.speed * (dt * 60);
    if (left) (player.x -= step), (player.dir = -1);
    if (right) (player.x += step), (player.dir = 1);
    if (up) player.y -= step;
    if (down) player.y += step;
    player.x = Math.max(6, Math.min(W - player.w - 6, player.x));
    player.y = Math.max(44, Math.min(H - player.h - 6, player.y));

    for (const ore of ores) {
      if (!ore.mined && hit(player, ore)) {
        ore.mined = true;
        score++;
        gameStatus.textContent = score % 4 === 0 ? `${score} ores mined. Keep going.` : `Mined ${ore.label}.`;
      }
    }
    for (const orb of orbs) {
      if (!orb.used && hit(player, orb)) {
        orb.used = true;
        timeLeft += 6;
        gameStatus.textContent = "XP orb: plus 6 seconds.";
      }
    }
    if (now > hurtUntil) {
      const shrink = { x: player.x + 6, y: player.y + 8, w: player.w - 12, h: player.h - 12 };
      if (lava.some((l) => hit(shrink, l))) {
        hurtUntil = now + 1200;
        timeLeft = Math.max(0, timeLeft - 4);
        player.x = T * 2;
        player.y = H / 2 - T;
        gameStatus.textContent = "Lava. Back to spawn, minus 4 seconds.";
      }
    }
  }

  function drawLava(l, now) {
    ctx.fillStyle = "#c4380d";
    ctx.fillRect(l.x, l.y, l.w, l.h);
    const shift = Math.floor(now / 220) % 4;
    ctx.fillStyle = "#f07b1a";
    for (let i = 0; i < 4; i++) ctx.fillRect(l.x + ((i * 13 + shift * 6) % (l.w - 8)), l.y + ((i * 17 + shift * 4) % (l.h - 8)), 8, 6);
    ctx.fillStyle = "#ffd35a";
    ctx.fillRect(l.x + ((shift * 11) % (l.w - 6)), l.y + 10, 6, 4);
    ctx.strokeStyle = "#3a1b08";
    ctx.lineWidth = 3;
    ctx.strokeRect(l.x + 1.5, l.y + 1.5, l.w - 3, l.h - 3);
  }

  function drawOre(o, now) {
    if (o.mined) return;
    const bob = Math.round(Math.sin((now + o.x * 7) / 300) * 2);
    const y = o.y + bob;
    ctx.fillStyle = "#7d7d7d";
    ctx.fillRect(o.x, y, o.w, o.h);
    ctx.fillStyle = "#9a9a9a";
    ctx.fillRect(o.x, y, o.w, 4);
    ctx.fillRect(o.x, y, 4, o.h);
    ctx.fillStyle = "#565656";
    ctx.fillRect(o.x, y + o.h - 4, o.w, 4);
    ctx.fillRect(o.x + o.w - 4, y, 4, o.h);
    ctx.fillStyle = o.color;
    ctx.fillRect(o.x + 6, y + 6, 6, 6);
    ctx.fillRect(o.x + o.w - 13, y + 9, 6, 6);
    ctx.fillRect(o.x + 9, y + o.h - 13, 6, 6);
    ctx.fillStyle = "rgba(0,0,0,.75)";
    ctx.fillRect(o.x - 4, y - 16, o.w + 8, 14);
    ctx.fillStyle = "#fff";
    ctx.font = "600 11px 'Pixelify Sans', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(o.label, o.x + o.w / 2, y - 9);
  }

  function drawOrb(o, now) {
    if (o.used) return;
    const pulse = 2 + Math.round(Math.sin(now / 160) * 2);
    ctx.fillStyle = "#c7f53b";
    ctx.fillRect(o.x - pulse / 2, o.y - pulse / 2, o.w + pulse, o.h + pulse);
    ctx.fillStyle = "#6fbf3f";
    ctx.fillRect(o.x + 4, o.y + 4, o.w - 8, o.h - 8);
    ctx.fillStyle = "#f6ffd0";
    ctx.fillRect(o.x + 4, o.y + 4, 4, 4);
  }

  function drawPlayer(now) {
    if (now < hurtUntil && Math.floor(now / 100) % 2 === 0) return;
    const { x, y, dir } = player;
    const p = (px, py, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x + (dir > 0 ? px : 30 - px - w)), Math.round(y + py), w, h);
    };
    p(7, 0, 16, 4, "#2b1a10"); // hair
    p(7, 4, 16, 12, "#8a5a3c"); // face
    p(9, 8, 5, 3, "#111"); // glasses
    p(16, 8, 5, 3, "#111");
    p(10, 9, 2, 1, "#9fd3ff");
    p(17, 9, 2, 1, "#9fd3ff");
    p(4, 16, 22, 12, "#2a52d6"); // hoodie
    p(13, 16, 4, 6, "#eef1e4"); // strings
    p(24, 18, 6, 6, "#5ed6cf"); // glowing device
    p(7, 28, 7, 8, "#1b1f27"); // legs
    p(16, 28, 7, 8, "#1b1f27");
  }

  function drawHud() {
    ctx.fillStyle = "rgba(10,10,10,.72)";
    ctx.fillRect(10, 8, 300, 28);
    ctx.fillStyle = "#fff";
    ctx.font = "600 15px 'Pixelify Sans', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Ores ${score}/${ores.length}`, 20, 23);
    ctx.fillText(`Time ${Math.ceil(Math.max(0, timeLeft))}s`, 130, 23);
    // XP bar
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(220, 18, 80, 8);
    ctx.fillStyle = "#8fdc55";
    ctx.fillRect(220, 18, (80 * score) / ores.length, 8);
  }

  function draw(now = performance.now()) {
    ctx.drawImage(ground, 0, 0);
    lava.forEach((l) => drawLava(l, now));
    orbs.forEach((o) => drawOrb(o, now));
    ores.forEach((o) => drawOre(o, now));
    drawPlayer(now);
    drawHud();
    if (!gameRunning) {
      ctx.fillStyle = "rgba(8,13,26,.55)";
      ctx.fillRect(0, H / 2 - 34, W, 68);
      ctx.fillStyle = "#fff";
      ctx.font = "700 26px 'Pixelify Sans', monospace";
      ctx.textAlign = "center";
      ctx.fillText(score && score === ores.length ? "Stack complete!" : score ? `${score} of ${ores.length} mined` : "Mine the stack", W / 2, H / 2);
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    timeLeft -= dt;
    update(dt, now);
    draw(now);
    if (timeLeft <= 0 || score === ores.length) return endGame();
    frame = requestAnimationFrame(loop);
  }

  function startGame() {
    resetGame();
    gameRunning = true;
    startButton.textContent = "Restart";
    gameStatus.textContent = "Mine all 12 ores. Avoid the lava.";
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
    canvas.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function endGame() {
    gameRunning = false;
    keys.clear();
    cancelAnimationFrame(frame);
    draw();
    if (score === ores.length) {
      gameStatus.textContent = `Full stack mined with ${Math.ceil(timeLeft)} seconds left.`;
      unlock("game", "Mined the full stack");
    } else {
      gameStatus.textContent = `Time's up: ${score} of ${ores.length} ores. Press restart to try again.`;
    }
  }

  const MOVE_KEYS = ["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"];
  window.addEventListener("keydown", (event) => {
    if (!gameRunning) return;
    const key = event.key.toLowerCase();
    if (!MOVE_KEYS.includes(key)) return;
    if (event.target.closest("input, textarea")) return;
    keys.add(key);
    event.preventDefault();
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  $$("[data-move]").forEach((button) => {
    const key = { up: "w", left: "a", down: "s", right: "d" }[button.dataset.move];
    const press = (event) => {
      event.preventDefault();
      if (!gameRunning) startGame();
      keys.add(key);
      button.classList.add("is-pressed");
    };
    const release = () => {
      keys.delete(key);
      button.classList.remove("is-pressed");
    };
    button.addEventListener("pointerdown", press);
    ["pointerup", "pointercancel", "pointerleave"].forEach((e) => button.addEventListener(e, release));
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  });

  startButton.addEventListener("click", startGame);

  /* ------------------------------------------------------ hero ambience */

  function initHeroAmbience() {
    const hero = $("#spawn");
    const sky = $("#sky");
    const scene = $(".scene-img");
    if (!hero || !sky) return;
    const sctx = sky.getContext("2d");
    let stars = [];
    let visible = true;
    let raf = 0;

    function sizeSky() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      sky.width = Math.round(sky.clientWidth * ratio);
      sky.height = Math.round(sky.clientHeight * ratio);
      const count = Math.round((sky.clientWidth * sky.clientHeight) / 9000);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * sky.width,
        y: Math.random() * sky.height,
        s: (Math.random() < 0.85 ? 2 : 3) * ratio,
        p: Math.random() * Math.PI * 2,
        v: 0.6 + Math.random() * 1.4,
      }));
    }

    function paint(t) {
      sctx.clearRect(0, 0, sky.width, sky.height);
      for (const star of stars) {
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(star.p + (t / 1000) * star.v));
        sctx.fillStyle = `rgba(226, 236, 255, ${a.toFixed(3)})`;
        sctx.fillRect(Math.round(star.x), Math.round(star.y), star.s, star.s);
      }
    }

    function loop(t) {
      paint(t);
      if (visible && !reducedMotion.matches) raf = requestAnimationFrame(loop);
    }

    sizeSky();
    paint(0);
    window.addEventListener("resize", () => {
      sizeSky();
      paint(performance.now());
    });

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !reducedMotion.matches) raf = requestAnimationFrame(loop);
    }).observe(hero);

    if (reducedMotion.matches || !scene) return;
    let targetX = 0, targetY = 0, curX = 0, curY = 0, pFrame = 0;
    const settle = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      scene.style.setProperty("--px", `${curX.toFixed(2)}px`);
      scene.style.setProperty("--py", `${curY.toFixed(2)}px`);
      pFrame = Math.abs(targetX - curX) + Math.abs(targetY - curY) > 0.1 ? requestAnimationFrame(settle) : 0;
    };
    const nudge = () => { if (!pFrame) pFrame = requestAnimationFrame(settle); };
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = hero.getBoundingClientRect();
      targetX = ((e.clientX - r.left) / r.width - 0.5) * -18;
      targetY = ((e.clientY - r.top) / r.height - 0.5) * -10 + Math.min(window.scrollY, 600) * 0.06;
      nudge();
    });
    window.addEventListener("scroll", () => {
      if (window.scrollY > window.innerHeight) return;
      targetY = Math.min(window.scrollY, 600) * 0.12;
      nudge();
    }, { passive: true });
  }

  /* -------------------------------------------------------------- boot */

  renderAdvancements();
  initHeroAmbience();
  renderProjects();
  renderQuests();
  renderSkills();
  $("#currentYear").textContent = String(new Date().getFullYear());
  resetGame();
  draw();
  document.fonts?.ready.then(() => !gameRunning && draw());
  syncNavigation();

  const deepLink = location.hash.match(/^#project-([\w-]+)$/);
  if (deepLink && projectsById.has(deepLink[1])) {
    $("#builds").scrollIntoView();
    openProject(deepLink[1]);
  }
})();
