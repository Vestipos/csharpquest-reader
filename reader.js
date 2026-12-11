import { configureRender, esc, inline, codeBlock, markdown, enhanceArticle } from "./js/render.js";
import { icon } from "./js/icons.js";

const READ_KEY = "csqr:read";
const LAST_KEY = "csqr:last";
const THEME_KEY = "csqr:theme";

configureRender({
  loadGlossary: () => fetch("./data/glossary.json").then((r) => r.json()),
  lessonHref: (id) => `#/lesson/${encodeURIComponent(id)}`,
});

const root = document.getElementById("root");
let book = null;
let methodsCache = null;
const chapterById = new Map();
const lessonById = new Map();
const flatLessons = [];

let activeLessonId = null;
let readObserver = null;
let pendingRestore = null;

// ---------- Хранилище (только локально) ----------

function lsGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function getReadSet() {
  try {
    const raw = lsGet(READ_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveReadSet(set) {
  lsSet(READ_KEY, JSON.stringify([...set]));
}

function markRead(id, isRead) {
  const set = getReadSet();
  if (isRead) set.add(id);
  else set.delete(id);
  saveReadSet(set);
}

function getLastPos() {
  try {
    const raw = lsGet(LAST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLastPos() {
  if (!activeLessonId) return;
  const heads = [...root.querySelectorAll(".article h2[id]")];
  let current = null;
  for (const h of heads) {
    if (h.getBoundingClientRect().top <= 80) current = h;
    else break;
  }
  const pos = current
    ? { id: activeLessonId, h: current.id, dy: Math.round(-current.getBoundingClientRect().top) }
    : { id: activeLessonId, h: null, dy: Math.round(window.scrollY) };
  lsSet(LAST_KEY, JSON.stringify(pos));
}

let scrollTimer = null;
window.addEventListener("scroll", () => {
  if (!activeLessonId || scrollTimer) return;
  scrollTimer = setTimeout(() => {
    scrollTimer = null;
    saveLastPos();
  }, 500);
}, { passive: true });

// ---------- Тема ----------

function setupThemeToggle() {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
  const paint = () => {
    const light = document.documentElement.dataset.theme === "light";
    btn.innerHTML = icon(light ? "moon" : "sun", 14);
    btn.title = light ? "Тёмная тема" : "Светлая тема";
    btn.setAttribute("aria-label", btn.title);
  };
  btn.onclick = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    lsSet(THEME_KEY, next);
    paint();
  };
  paint();
}

// ---------- Экран: Главная ----------

function renderHome() {
  activeLessonId = null;
  document.title = "C# Quest — статьи";
  const read = getReadSet();
  const last = getLastPos();
  const lastLesson = last?.id ? lessonById.get(last.id) : null;

  const continueHtml = lastLesson
    ? `<a class="continue-card" href="#/lesson/${encodeURIComponent(lastLesson.id)}" data-restore="1">
         <div>
           <small>Продолжить</small>
           <strong>${esc(lastLesson.title)}</strong>
         </div>
         <span class="item-meta">Открыть →</span>
       </a>`
    : "";

  const chaptersHtml = book.chapters.map((ch) => {
    const done = ch.lessons.filter((l) => read.has(l.id)).length;
    return `<a class="chapter-item" href="#/ch/${encodeURIComponent(ch.id)}">
      <div class="item-main">
        <div class="item-title">${esc(ch.title)}</div>
        ${ch.subtitle ? `<div class="item-sub">${esc(ch.subtitle)}</div>` : ""}
      </div>
      <div class="item-meta">${done} из ${ch.lessons.length}</div>
    </a>`;
  }).join("");

  root.innerHTML = `
    <h1 class="page-title">Дела и статьи</h1>
    ${continueHtml}
    <div class="chapter-list">${chaptersHtml}</div>
    <div class="home-actions">
      <a class="methods-link" href="#/methods">Справочник методов</a>
    </div>`;
}

// ---------- Экран: Глава ----------

function renderChapter(id) {
  activeLessonId = null;
  const ch = chapterById.get(id);
  if (!ch) return renderHome();
  document.title = `${ch.title} — C# Quest`;
  const read = getReadSet();

  const lessonsHtml = ch.lessons.map((l) => {
    const isRead = read.has(l.id);
    return `<a class="lesson-item ${isRead ? "is-read" : ""}" href="#/lesson/${encodeURIComponent(l.id)}">
      <div class="item-main">
        <div class="item-title">${esc(l.title)}</div>
      </div>
      <div class="item-meta">${isRead ? '<span class="read-mark">Прочитано</span>' : "Читать"}</div>
    </a>`;
  }).join("");

  root.innerHTML = `
    <div class="crumbs"><a href="#/">Дела</a></div>
    <h1 class="page-title">${esc(ch.title)}</h1>
    ${ch.subtitle ? `<p class="page-sub">${esc(ch.subtitle)}</p>` : ""}
    <div class="lesson-list">${lessonsHtml}</div>`;
}

// ---------- Экран: Урок ----------

function renderLesson(id) {
  const lesson = lessonById.get(id);
  if (!lesson) return renderHome();

  activeLessonId = lesson.id;
  document.title = `${lesson.title} — C# Quest`;

  const idx = flatLessons.findIndex((l) => l.id === lesson.id);
  const prev = idx > 0 ? flatLessons[idx - 1] : null;
  const next = idx >= 0 && idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;
  const isRead = getReadSet().has(lesson.id);

  root.innerHTML = `
    <div class="crumbs"><a href="#/">Дела</a> / <a href="#/ch/${encodeURIComponent(lesson.chapterId)}">${esc(lesson.chapterTitle)}</a></div>
    <h1 class="page-title">${esc(lesson.title)}</h1>
    <section class="article" id="brief">${markdown(lesson.article)}</section>
    <div id="read-sentinel" aria-hidden="true"></div>
    <footer class="lesson-footer">
      <button type="button" class="btn ghost read-toggle ${isRead ? "is-read" : ""}" id="read-toggle">
        ${isRead ? "Прочитано" : "Отметить прочитанным"}
      </button>
      <nav class="lesson-nav">
        ${prev ? `<a class="prev" href="#/lesson/${encodeURIComponent(prev.id)}">← ${esc(prev.title)}</a>` : "<span></span>"}
        ${next ? `<a class="next" href="#/lesson/${encodeURIComponent(next.id)}">${esc(next.title)} →</a>` : "<span></span>"}
      </nav>
    </footer>`;

  const articleEl = document.getElementById("brief");
  enhanceArticle(articleEl);

  const toggleBtn = document.getElementById("read-toggle");
  const syncToggle = (state) => {
    toggleBtn.classList.toggle("is-read", state);
    toggleBtn.textContent = state ? "Прочитано" : "Отметить прочитанным";
  };
  toggleBtn.onclick = () => {
    const nextState = !getReadSet().has(lesson.id);
    markRead(lesson.id, nextState);
    syncToggle(nextState);
  };

  readObserver?.disconnect();
  const sentinel = document.getElementById("read-sentinel");
  if ("IntersectionObserver" in window && sentinel) {
    readObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        markRead(lesson.id, true);
        syncToggle(true);
        readObserver.disconnect();
      }
    }, { threshold: 0.1 });
    readObserver.observe(sentinel);
  }

  if (pendingRestore && pendingRestore.id === lesson.id) {
    const restore = pendingRestore;
    pendingRestore = null;
    requestAnimationFrame(() => {
      const target = restore.h ? document.getElementById(restore.h) : null;
      if (target) {
        const y = target.getBoundingClientRect().top + window.scrollY + (restore.dy || 0);
        window.scrollTo(0, Math.max(0, y));
      } else {
        window.scrollTo(0, Math.max(0, restore.dy || 0));
      }
    });
  } else {
    window.scrollTo(0, 0);
    saveLastPos();
  }
}

// ---------- Экран: Методы ----------

async function renderMethods() {
  activeLessonId = null;
  document.title = "Справочник методов — C# Quest";
  if (!methodsCache) {
    methodsCache = await fetch("./data/methods.json").then((r) => r.json());
  }

  root.innerHTML = `
    <div class="crumbs"><a href="#/">Дела</a></div>
    <h1 class="page-title">Справочник методов</h1>
    <input type="search" class="search-box" id="method-search" placeholder="Поиск по названию, сигнатуре или описанию">
    <div id="methods-list"></div>`;

  const input = document.getElementById("method-search");
  const listEl = document.getElementById("methods-list");

  const paint = (query) => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? methodsCache.filter((m) =>
          m.name.toLowerCase().includes(q)
          || m.desc.toLowerCase().includes(q)
          || m.sig.toLowerCase().includes(q))
      : methodsCache;

    const groups = new Map();
    for (const m of filtered) {
      if (!groups.has(m.group)) groups.set(m.group, []);
      groups.get(m.group).push(m);
    }

    if (!groups.size) {
      listEl.innerHTML = `<p class="page-sub">Ничего не найдено.</p>`;
      return;
    }

    listEl.innerHTML = [...groups.entries()].map(([group, items]) => `
      <section class="method-group">
        <h2>${esc(group)}</h2>
        ${items.map((m) => `<article class="method-card">
          <h3>${esc(m.name)}</h3>
          <div class="method-sig">${esc(m.sig)}</div>
          <p>${inline(m.desc)}</p>
          ${m.example ? codeBlock(m.example) : ""}
          ${m.result ? `<div class="method-result">=> ${esc(m.result)}</div>` : ""}
          ${m.lessonId ? `<a class="method-lesson" href="#/lesson/${encodeURIComponent(m.lessonId)}">Урок: ${esc(m.lessonTitle)}</a>` : ""}
        </article>`).join("")}
      </section>`).join("");
  };

  input.addEventListener("input", () => paint(input.value));
  paint("");
}

// ---------- Роутинг ----------

function route() {
  const h = location.hash;
  if (h && !h.startsWith("#/")) return;

  readObserver?.disconnect();
  const path = h ? h.slice(1) : "/";

  if (path === "/") {
    renderHome();
    window.scrollTo(0, 0);
    return;
  }

  const chMatch = path.match(/^\/ch\/(.+)$/);
  if (chMatch) {
    renderChapter(decodeURIComponent(chMatch[1]));
    window.scrollTo(0, 0);
    return;
  }

  const lessonMatch = path.match(/^\/lesson\/(.+)$/);
  if (lessonMatch) {
    renderLesson(decodeURIComponent(lessonMatch[1]));
    return;
  }

  if (path === "/methods") {
    renderMethods();
    window.scrollTo(0, 0);
    return;
  }

  renderHome();
  window.scrollTo(0, 0);
}

// ---------- Клики по TOC и «Продолжить» ----------

root.addEventListener("click", (e) => {
  const tocLink = e.target.closest(".toc a[href^='#']");
  if (tocLink) {
    e.preventDefault();
    const target = document.getElementById(tocLink.getAttribute("href").slice(1));
    target?.scrollIntoView({ behavior: "smooth" });
    return;
  }

  const cont = e.target.closest("[data-restore='1']");
  if (cont) {
    pendingRestore = getLastPos();
  }
});

// ---------- Service Worker ----------

function registerSw() {
  if (!("serviceWorker" in navigator)) return;
  navigator.storage?.persist?.().catch(() => {});

  const banner = document.getElementById("update-banner");
  const applyBtn = document.getElementById("update-apply");
  let reloaded = false;

  const showUpdate = (worker) => {
    if (!worker || !banner || !applyBtn) return;
    banner.hidden = false;
    applyBtn.onclick = () => worker.postMessage("skipWaiting");
  };

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });

  navigator.serviceWorker.register("./sw.js", { scope: "./" }).then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      showUpdate(reg.waiting);
    }
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          showUpdate(worker);
        }
      });
    });
  }).catch(() => {});
}

// ---------- Старт ----------

async function init() {
  setupThemeToggle();
  registerSw();
  book = await fetch("./data/book.json").then((r) => r.json());
  for (const ch of book.chapters) {
    chapterById.set(ch.id, ch);
    for (const l of ch.lessons) {
      const item = { ...l, chapterId: ch.id, chapterTitle: ch.title };
      lessonById.set(l.id, item);
      flatLessons.push(item);
    }
  }
  window.addEventListener("hashchange", route);
  route();
}

init();
