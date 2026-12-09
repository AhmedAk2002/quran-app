// Quran web app - Arabic only. Surah, Juz and Madani page (604) views, bookmarks, continue reading.
(async () => {
  const $ = (id) => document.getElementById(id);
  const app = $("app");

  // ---------- storage (safe) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---------- data ----------
  let D;
  try {
    D = await fetch("quran.json").then((r) => r.json());
  } catch {
    app.innerHTML = '<p class="empty">Could not load the Quran. Check your internet and refresh.</p>';
    return;
  }
  const S = D.surahs; // [arabicName, transliteration, 0 meccan/1 medinan, ayahCount]
  const T = D.text;   // 6236 ayahs
  const JUZ = D.juz;  // start global id (1-based) for juz 1..30, plus end sentinel
  const PAGE = D.page; // start global id for page 1..604, plus end sentinel
  const SAJDA = new Set(D.sajda);

  // global id <-> surah:ayah
  const start = [1]; // start[s-1] = global id of ayah 1 of surah s
  for (let i = 0; i < S.length; i++) start.push(start[i] + S[i][3]);
  const gid = (s, a) => start[s - 1] + a - 1;
  const ref = (g) => {
    let lo = 0, hi = S.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (start[m] <= g) lo = m; else hi = m - 1; }
    return [lo + 1, g - start[lo] + 1];
  };
  const findIn = (list, g) => { let i = 0; while (i < list.length - 2 && list[i + 1] <= g) i++; return i + 1; };
  const juzOf = (g) => findIn(JUZ, g);
  const pageOf = (g) => findIn(PAGE, g);

  const AR = "٠١٢٣٤٥٦٧٨٩";
  const arNum = (n) => String(n).replace(/\d/g, (d) => AR[d]);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BASMALA = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ";

  // ---------- settings ----------
  const root = document.documentElement;
  let settings = store.get("q-settings", { size: innerWidth < 600 ? 26 : 32, theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" });
  const applySettings = () => {
    root.style.setProperty("--ar-size", settings.size + "px");
    root.dataset.theme = settings.theme;
    $("size").value = settings.size;
    document.querySelectorAll("[data-th]").forEach((b) => (b.style.outline = b.dataset.th === settings.theme ? "2px solid var(--gold)" : ""));
    store.set("q-settings", settings);
  };
  $("size").addEventListener("input", (e) => { settings.size = +e.target.value; applySettings(); });
  document.querySelectorAll("[data-th]").forEach((b) => b.addEventListener("click", () => { settings.theme = b.dataset.th; applySettings(); }));
  $("setBtn").addEventListener("click", () => $("panel").classList.add("on"));
  $("pClose").addEventListener("click", () => $("panel").classList.remove("on"));
  $("panel").addEventListener("click", (e) => { if (e.target.id === "panel") $("panel").classList.remove("on"); });
  applySettings();

  // ---------- bookmarks / last read ----------
  let marks = store.get("q-marks", []); // [{g, t}]
  const isMarked = (g) => marks.some((m) => m.g === g);
  const toggleMark = (g) => {
    if (isMarked(g)) marks = marks.filter((m) => m.g !== g);
    else marks.unshift({ g, t: Date.now() });
    store.set("q-marks", marks);
  };
  const saveLast = (hash, g) => store.set("q-last", { hash, g, t: Date.now() });

  const toast = (msg) => { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1800); };

  // ---------- home ----------
  let homeTab = store.get("q-tab", "surah");
  function home() {
    document.title = "Quran";
    const last = store.get("q-last", null);
    let lastTxt = "";
    if (last) {
      const [s, a] = ref(last.g || 1);
      lastTxt = `<a class="btn gold" href="${esc(last.hash)}">▶ Continue: ${esc(S[s - 1][1])} ${s}:${a}</a>`;
    }
    app.innerHTML = `
      <section class="hero">
        <div>
          <h1>The Holy Quran</h1>
          <p>114 surahs · 30 juz · 604 pages · 6,236 ayahs</p>
          <div class="cont">${lastTxt}<a class="btn ghost" href="#page-1">📖 Open page 1</a></div>
        </div>
        <div class="big" aria-hidden="true">ٱلۡقُرۡءَانُ ٱلۡكَرِيمُ</div>
      </section>
      <div class="tabs" role="tablist">
        <button class="tab ${homeTab === "surah" ? "on" : ""}" data-tab="surah">Surah</button>
        <button class="tab ${homeTab === "juz" ? "on" : ""}" data-tab="juz">Juz</button>
        <button class="tab ${homeTab === "page" ? "on" : ""}" data-tab="page">Page</button>
      </div>
      <div id="list"></div>`;
    app.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { homeTab = b.dataset.tab; store.set("q-tab", homeTab); home(); }));
    renderList();
  }

  function renderList() {
    const list = $("list");
    if (homeTab === "surah") {
      list.innerHTML = `<input class="search" id="q" type="search" placeholder="Search surah name or number…" aria-label="Search surah"><div class="grid" id="g"></div>`;
      const draw = (f = "") => {
        f = f.trim().toLowerCase();
        const html = S.map((s, i) => ({ s, n: i + 1 }))
          .filter(({ s, n }) => !f || String(n) === f || s[1].toLowerCase().replace(/[^a-z]/g, "").includes(f.replace(/[^a-z]/g, "") || "~") || s[0].includes(f))
          .map(({ s, n }) => `<a class="card" href="#surah-${n}"><div class="num">${n}</div><div class="t"><b>${esc(s[1])}</b><small>${s[2] ? "Medinan" : "Meccan"} · ${s[3]} ayahs · page ${pageOf(gid(n, 1))}</small></div><div class="ar">${esc(s[0])}</div></a>`)
          .join("");
        $("g").innerHTML = html || '<div class="empty">No surah found.</div>';
      };
      $("q").addEventListener("input", (e) => draw(e.target.value));
      draw();
    } else if (homeTab === "juz") {
      list.innerHTML = `<div class="grid">${JUZ.slice(0, 30).map((g, i) => {
        const [s, a] = ref(g);
        return `<a class="card" href="#juz-${i + 1}"><div class="num">${i + 1}</div><div class="t"><b>Juz ${i + 1}</b><small>Starts ${esc(S[s - 1][1])} ${s}:${a} · page ${pageOf(g)}</small></div><div class="ar">الجزء ${arNum(i + 1)}</div></a>`;
      }).join("")}</div>`;
    } else {
      list.innerHTML = `
        <form id="pf" style="display:flex;gap:8px;margin-bottom:14px">
          <input class="search" id="pn" type="number" min="1" max="604" inputmode="numeric" placeholder="Page number (1 – 604)" style="margin:0" aria-label="Page number">
          <button class="btn gold">Go</button>
        </form>
        <div class="grid">${JUZ.slice(0, 30).map((g, i) => `<a class="card" href="#page-${pageOf(g)}"><div class="num">${pageOf(g)}</div><div class="t"><b>Page ${pageOf(g)}</b><small>Start of Juz ${i + 1}</small></div></a>`).join("")}</div>`;
      $("pf").addEventListener("submit", (e) => {
        e.preventDefault();
        const n = Math.min(604, Math.max(1, parseInt($("pn").value) || 1));
        location.hash = "#page-" + n;
      });
    }
  }

  // ---------- reader ----------
  // render global ayah range [from, to] (inclusive) with surah banners
  function renderRange(from, to) {
    let out = "", open = false;
    for (let g = from; g <= to; g++) {
      const [s, a] = ref(g);
      if (a === 1) {
        if (open) out += "</div>";
        const sm = S[s - 1];
        out += `<div class="sbanner"><div class="ar">سُورَةُ ${esc(sm[0])}</div><small>${s}. ${esc(sm[1])} · ${sm[3]} ayahs</small></div>`;
        if (s !== 1 && s !== 9) out += `<div class="basm ar">${BASMALA}</div>`;
        out += '<div class="text ar">';
        open = true;
      } else if (!open) { out += '<div class="text ar">'; open = true; }
      out += `<span class="ay${isMarked(g) ? " mark" : ""}" data-g="${g}" id="a${g}">${esc(T[g - 1])}${SAJDA.has(g) ? ' <span class="sj">۩</span>' : ""} <span class="end">﴿${arNum(a)}﴾</span></span> `;
    }
    if (open) out += "</div>";
    return out;
  }

  function reader({ title, sub, prev, next, from, to, mushaf, footer, hash }) {
    document.title = title + " · Quran";
    app.innerHTML = `
      <div class="rhead">
        <a class="pbtn" href="#" style="display:inline-flex;align-items:center">← Home</a>
        <h2>${title}<small>${sub}</small></h2>
        <a class="pbtn" style="display:inline-flex;align-items:center" ${next ? `href="${next}"` : 'aria-disabled="true"'}>${next ? "Next ›" : ""}</a>
      </div>
      <article class="sheet ${mushaf ? "mushaf" : ""}">${renderRange(from, to)}
        ${footer ? `<div class="pfoot">${footer}</div>` : ""}
      </article>
      <div class="rhead" style="margin-top:14px">
        ${prev ? `<a class="pbtn" style="display:inline-flex;align-items:center" href="${prev}">‹ Previous</a>` : "<span></span>"}
        <span style="flex:1"></span>
        ${next ? `<a class="pbtn" style="display:inline-flex;align-items:center" href="${next}">Next ›</a>` : ""}
      </div>`;
    window.scrollTo(0, 0);
    saveLast(hash, from);
    trackReading(hash);
  }

  // remember the ayah you are reading (for Continue)
  let io;
  function trackReading(hash) {
    if (io) io.disconnect();
    if (!("IntersectionObserver" in window)) return;
    io = new IntersectionObserver((ents) => {
      const vis = ents.filter((e) => e.isIntersecting).map((e) => +e.target.dataset.g);
      if (vis.length) {
        const g = Math.min(...vis);
        const [s, a] = ref(g);
        saveLast(hash.startsWith("#page") ? hash : `#s-${s}-${a}`, g);
      }
    }, { rootMargin: "-30% 0px -60% 0px" });
    app.querySelectorAll(".ay").forEach((el) => io.observe(el));
  }

  function showSurah(n, focusAyah) {
    if (!(n >= 1 && n <= 114)) return home();
    const s = S[n - 1];
    reader({
      title: `${n}. ${esc(s[1])}`,
      sub: `${esc(s[0])} · ${s[2] ? "Medinan" : "Meccan"} · ${s[3]} ayahs`,
      prev: n > 1 ? `#surah-${n - 1}` : null,
      next: n < 114 ? `#surah-${n + 1}` : null,
      from: gid(n, 1), to: gid(n, s[3]), hash: `#surah-${n}`,
    });
    if (focusAyah) {
      const el = $("a" + gid(n, focusAyah));
      if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
      saveLast(`#s-${n}-${focusAyah}`, gid(n, focusAyah));
    }
  }

  function showJuz(n) {
    if (!(n >= 1 && n <= 30)) return home();
    const from = JUZ[n - 1], to = JUZ[n] - 1;
    const [s, a] = ref(from);
    reader({
      title: `Juz ${n}`, sub: `الجزء ${arNum(n)} · starts ${esc(S[s - 1][1])} ${s}:${a}`,
      prev: n > 1 ? `#juz-${n - 1}` : null, next: n < 30 ? `#juz-${n + 1}` : null,
      from, to, hash: `#juz-${n}`,
    });
  }

  function showPage(n) {
    if (!(n >= 1 && n <= 604)) return home();
    const from = PAGE[n - 1], to = PAGE[n] - 1;
    const [s] = ref(from);
    reader({
      title: `Page ${n}`, sub: `${esc(S[s - 1][1])} · Juz ${juzOf(from)}`,
      prev: n > 1 ? `#page-${n - 1}` : null, next: n < 604 ? `#page-${n + 1}` : null,
      from, to, mushaf: true, hash: `#page-${n}`,
      footer: `<b>${arNum(n)}</b><br>Page ${n} of 604`,
    });
  }

  function showBookmarks() {
    document.title = "Saved · Quran";
    const items = marks.map(({ g, t }) => {
      const [s, a] = ref(g);
      const snippet = T[g - 1].split(" ").slice(0, 8).join(" ");
      return `<div class="card" style="align-items:flex-start">
        <div class="num">${s}</div>
        <a class="t" href="#s-${s}-${a}"><b>${esc(S[s - 1][1])} ${s}:${a}</b>
          <small>Page ${pageOf(g)} · Juz ${juzOf(g)} · saved ${new Date(t).toLocaleDateString()}</small>
          <div class="ar" style="font-size:22px;margin-top:6px">${esc(snippet)}…</div></a>
        <button class="pbtn" data-del="${g}" aria-label="Remove bookmark">✕</button>
      </div>`;
    }).join("");
    app.innerHTML = `
      <div class="rhead"><a class="pbtn" href="#" style="display:inline-flex;align-items:center">← Home</a><h2>Saved ayahs<small>Tap an ayah while reading to save it</small></h2></div>
      <div class="grid" style="grid-template-columns:1fr">${items || '<div class="empty">No saved ayahs yet. Open a surah and tap any ayah, then press ★ Save.</div>'}</div>`;
    app.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { toggleMark(+b.dataset.del); showBookmarks(); }));
  }

  // ---------- ayah menu ----------
  let current = 0;
  app.addEventListener("click", (e) => {
    const ay = e.target.closest(".ay");
    if (!ay) return;
    current = +ay.dataset.g;
    const [s, a] = ref(current);
    $("menuRef").textContent = `${S[s - 1][1]} ${s}:${a}`;
    $("mBook").textContent = isMarked(current) ? "✕ Unsave" : "★ Save";
    $("menu").classList.add("on");
  });
  $("mClose").addEventListener("click", () => $("menu").classList.remove("on"));
  $("mBook").addEventListener("click", () => {
    toggleMark(current);
    const el = $("a" + current);
    if (el) el.classList.toggle("mark", isMarked(current));
    toast(isMarked(current) ? "Saved ★" : "Removed");
    $("menu").classList.remove("on");
  });
  $("mCopy").addEventListener("click", async () => {
    const [s, a] = ref(current);
    try { await navigator.clipboard.writeText(`${T[current - 1]} ﴿${arNum(a)}﴾\n— ${S[s - 1][1]} ${s}:${a}`); toast("Copied"); }
    catch { toast("Copy not allowed"); }
    $("menu").classList.remove("on");
  });

  // keyboard: left = next page (RTL), right = previous
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input")) return;
    const m = location.hash.match(/^#(page|juz|surah)-(\d+)/);
    if (!m) return;
    const n = +m[2];
    if (e.key === "ArrowLeft") location.hash = `#${m[1]}-${n + 1}`;
    if (e.key === "ArrowRight" && n > 1) location.hash = `#${m[1]}-${n - 1}`;
    if (e.key === "Escape") $("menu").classList.remove("on");
  });

  // ---------- router ----------
  function route() {
    $("menu").classList.remove("on");
    const h = location.hash;
    let m;
    if ((m = h.match(/^#surah-(\d+)$/))) showSurah(+m[1]);
    else if ((m = h.match(/^#s-(\d+)-(\d+)$/))) showSurah(+m[1], +m[2]);
    else if ((m = h.match(/^#juz-(\d+)$/))) showJuz(+m[1]);
    else if ((m = h.match(/^#page-(\d+)$/))) showPage(+m[1]);
    else if (h === "#bookmarks") showBookmarks();
    else home();
  }
  window.addEventListener("hashchange", route);
  route();
})();
