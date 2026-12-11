// Чистый рендер статей, подсветка C#/SQL, пошаговые разборы trace, глоссарий и диалоги.
import { mascot } from "./mascot.js";

const config = {
  loadGlossary: null,
  lessonHref: (id) => `#${encodeURIComponent(id)}`,
};

export function configureRender(c) {
  Object.assign(config, c);
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- Подсветка C# ----------

const KEYWORDS = new Set(("abstract as async await base bool break byte case catch char class const continue decimal default " +
  "delegate do double else enum event explicit extern false finally fixed float for foreach get goto if implicit in init int " +
  "interface internal is lock long namespace new null object operator out override params private protected public readonly " +
  "record ref required return sealed set short sizeof static string struct switch this throw true try typeof uint ulong " +
  "unchecked unsafe ushort using var virtual void volatile when where while yield value nameof dynamic with").split(" "));

const SQL_KEYWORDS = new Set(("select from where insert into values update delete join inner left right outer on group by order " +
  "having as and or not null primary key foreign references create table index begin commit rollback transaction distinct " +
  "count sum avg min max top limit set desc asc unique identity varchar nvarchar int default constraint like in is").split(" "));

const TOKEN = /(\/\/[^\n]*|--[^\n]*|\/\*[\s\S]*?\*\/)|(\$?@?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?[mMfFdDlL]?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;

export function highlight(code, lang = "csharp") {
  if (lang !== "csharp" && lang !== "sql") return esc(code);
  const kw = lang === "sql" ? SQL_KEYWORDS : KEYWORDS;
  let out = "", last = 0;
  for (const m of code.matchAll(TOKEN)) {
    out += esc(code.slice(last, m.index));
    const [text, com, str, num, word] = m;
    if (com && (lang === "sql" ? !text.startsWith("//") : !text.startsWith("--"))) out += `<span class="tk-com">${esc(text)}</span>`;
    else if (com) out += esc(text);
    else if (str) out += `<span class="tk-str">${esc(text)}</span>`;
    else if (num) out += `<span class="tk-num">${esc(text)}</span>`;
    else if (word && kw.has(lang === "sql" ? word.toLowerCase() : word)) out += `<span class="tk-kw">${esc(text)}</span>`;
    else if (word && lang !== "sql" && /^[A-Z]/.test(word)) out += `<span class="tk-type">${esc(text)}</span>`;
    else out += esc(text);
    last = m.index + text.length;
  }
  return out + esc(code.slice(last));
}

export const guessLang = (code) => (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|BEGIN)\b/im.test(code) ? "sql" : "csharp");

const LANG_ALIASES = { cs: "csharp", "c#": "csharp", csharp: "csharp", sql: "sql" };

export const codeBlock = (code, lang) => {
  const l = lang ? (LANG_ALIASES[lang] ?? lang) : guessLang(code);
  return `<pre class="code" data-lang="${esc(l)}"><code>${highlight(code, l)}</code></pre>`;
};

// ---------- Мини-Markdown ----------

export function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

// ---------- Пошаговый разбор кода ----------

function traceHtml(title, body) {
  const start = body.findIndex((l) => l.startsWith("```"));
  const end = body.findIndex((l, n) => n > start && l.startsWith("```"));
  const code = body.slice(start + 1, end);
  const steps = body.slice(end + 1).map((l) => l.match(/^(\d+):\s*(.*)$/)).filter(Boolean).map((m) => {
    const [text, state] = m[2].split(" ⇒ ");
    return `<li data-line="${m[1]}">${inline(text)}${state ? `<span class="tr-state">${inline(state)}</span>` : ""}</li>`;
  });
  const rows = code.map((l, n) => `<span class="tr-line" data-n="${n + 1}">${highlight(l) || " "}</span>`).join("");
  return `<figure class="trace" data-step="0">
    <figcaption>${inline(title || "Разбор по шагам")}</figcaption>
    <div class="tr-code"><svg class="tr-arrows" aria-hidden="true"></svg><pre><code>${rows}</code></pre></div>
    <ol class="tr-steps">${steps.join("")}</ol>
    <div class="tr-panel" hidden>
      <div class="tr-now" aria-live="polite"></div>
      <div class="tr-nav"><span class="tr-count"></span>
        <button class="btn ghost" type="button" data-tr="prev">Назад</button>
        <button class="btn" type="button" data-tr="next">Дальше</button></div>
    </div>
  </figure>`;
}

function showTraceStep(fig, step) {
  const steps = [...fig.querySelectorAll(".tr-steps li")];
  const count = steps.length;
  const n = Math.max(0, Math.min(step, count - 1));
  fig.dataset.step = n;
  const lineOf = (k) => fig.querySelector(`.tr-line[data-n="${steps[k].dataset.line}"]`);
  fig.querySelectorAll(".tr-line").forEach((l) => l.classList.remove("on", "seen"));
  for (let k = 0; k < n; k++) lineOf(k)?.classList.add("seen");
  lineOf(n)?.classList.add("on");
  fig.querySelector(".tr-now").innerHTML = steps[n].innerHTML;
  fig.querySelector(".tr-count").textContent = `Шаг ${n + 1} из ${count}`;
  fig.querySelector('[data-tr="prev"]').disabled = n === 0;
  fig.querySelector('[data-tr="next"]').textContent = n === count - 1 ? "Сначала" : "Дальше";

  // Стрелки: путь выполнения от строки к строке. Прошлые переходы бледные, текущий яркий.
  const box = fig.querySelector(".tr-code");
  const svg = fig.querySelector(".tr-arrows");
  const yOf = (el) => el.getBoundingClientRect().top - box.getBoundingClientRect().top + el.offsetHeight / 2;
  svg.setAttribute("height", box.scrollHeight);
  svg.innerHTML = Array.from({ length: n }, (_, k) => {
    const from = lineOf(k), to = lineOf(k + 1);
    if (!from || !to || from === to) return "";
    const y1 = yOf(from), y2 = yOf(to), bend = Math.max(6, 34 - Math.min(26, Math.abs(y2 - y1) / 5));
    return `<path class="${k === n - 1 ? "now" : ""}" d="M38 ${y1} C${bend} ${y1} ${bend} ${y2} 38 ${y2}" marker-end="url(#fa)"/>`;
  }).join("");
}

export function enhanceTraces(root) {
  root.querySelectorAll("figure.trace").forEach((fig) => {
    if (!fig.querySelector(".tr-steps li")) return;
    fig.querySelector(".tr-steps").hidden = true;
    fig.querySelector(".tr-panel").hidden = false;
    showTraceStep(fig, 0);
  });
}

// ---------- Подсказки к терминам и функциям ----------

let glossaryLoad = null;
const TERM_WORD = "а-яёa-z0-9_";

function buildGlossary(terms) {
  const byCode = new Map(), prose = [];
  for (const t of terms) {
    for (const k of t.keys ?? []) byCode.set(k, [...(byCode.get(k) ?? []), t]);
    if (t.stems?.length) {
      const body = t.stems.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      prose.push({ term: t, re: new RegExp(`(?<![${TERM_WORD}])(?:${body})[${TERM_WORD}]*`, "iu") });
    }
  }
  return { byCode, prose };
}

function loadGlossary() {
  if (!config.loadGlossary) return Promise.resolve({ byCode: new Map(), prose: [] });
  glossaryLoad ??= config.loadGlossary().then(buildGlossary);
  return glossaryLoad;
}

// Слово в коде: последний идентификатор записи вроде s.Trim() или list.Add(x).
const codeWord = (text) => text.replace(/\(.*$/, "").split(".").pop().trim();

function markCode(el, key) {
  el.classList.add("term");
  el.dataset.term = key;
  el.tabIndex = 0;
  el.setAttribute("role", "button");
}

function markProse(root, prose) {
  const left = new Set(prose);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement.closest("pre, code, h1, h2, h3, a, button, summary, figure, .term, nav")
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    // В одном куске текста может быть несколько терминов: после замены работаем с остатком.
    for (const p of [...left]) {
      const m = p.re.exec(node.nodeValue);
      if (!m) continue;
      left.delete(p);
      const word = node.splitText(m.index);
      const rest = word.splitText(m[0].length);
      const span = document.createElement("span");
      span.textContent = word.nodeValue;
      markCode(span, `#${p.term.name}`);
      word.replaceWith(span);
      node = rest;
    }
  }
}

export async function linkTerms(root) {
  if (!root) return;
  let glossary;
  try { glossary = await loadGlossary(); } catch { return; }
  const { byCode, prose } = glossary;
  root.querySelectorAll("code:not(pre code)").forEach((c) => {
    const key = codeWord(c.textContent);
    if (byCode.has(key)) markCode(c, key);
  });
  root.querySelectorAll(`pre.code[data-lang="csharp"] span.tk-type, pre.code[data-lang="csharp"] span.tk-kw, .tr-code span.tk-type, .tr-code span.tk-kw`).forEach((s) => {
    if (byCode.has(s.textContent)) markCode(s, s.textContent);
  });
  markProse(root, prose);
}

function closeTermCard() { document.getElementById("term-card")?.remove(); }

async function openTermCard(el) {
  closeTermCard();
  const { byCode, prose } = await loadGlossary();
  const key = el.dataset.term;
  const list = key.startsWith("#") ? prose.filter((p) => p.term.name === key.slice(1)).map((p) => p.term) : byCode.get(key);
  if (!list?.length) return;
  const card = document.createElement("div");
  card.id = "term-card";
  card.setAttribute("role", "dialog");
  card.innerHTML = list.slice(0, 3).map((t) => `<section><h4>${esc(t.name)}</h4><p>${inline(t.text)}</p>
    ${t.code ? codeBlock(t.code) : ""}
    ${t.lessonId ? `<a href="${config.lessonHref(t.lessonId)}">Урок: ${esc(t.lessonTitle)}</a>` : ""}</section>`).join("");
  document.body.append(card);
  const r = el.getBoundingClientRect();
  const width = card.offsetWidth, height = card.offsetHeight;
  card.style.left = `${Math.max(8, Math.min(r.left, innerWidth - width - 8))}px`;
  const below = r.bottom + 6 + height < innerHeight;
  card.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - height - 6)}px`;
}

document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-tr]");
  if (nav) {
    const fig = nav.closest("figure.trace");
    const count = fig.querySelectorAll(".tr-steps li").length;
    const n = Number(fig.dataset.step);
    showTraceStep(fig, nav.dataset.tr === "prev" ? n - 1 : n === count - 1 ? 0 : n + 1);
    return;
  }
  const term = e.target.closest(".term");
  if (term) { openTermCard(term); return; }
  if (!e.target.closest("#term-card")) closeTermCard();
});
window.addEventListener("scroll", closeTermCard, { passive: true });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeTermCard();
  if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("term")) { e.preventDefault(); openTermCard(e.target); }
});

document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <marker id="fa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker>
</defs></svg>`);

export function markdown(src) {
  const lines = (src ?? "").replace(/\r\n/g, "\n").split("\n");
  let html = "", para = [], list = null, sections = 0;
  const flushPara = () => { if (para.length) { html += `<p>${inline(para.join(" "))}</p>`; para = []; } };
  const flushList = () => { if (list) { html += `<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`; list = null; } };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      flushPara(); flushList();
      const buf = [];
      while (++i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i]);
      html += codeBlock(buf.join("\n"), fence[1] || undefined);
      continue;
    }
    // :::more Заголовок … ::: — сворачиваемый блок «Подробнее» для тех, кому интересно глубже
    const more = line.match(/^:::more\s*(.*)/);
    if (more) {
      flushPara(); flushList();
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      html += `<details class="more"><summary>${inline(more[1] || "Подробнее")}</summary><div>${markdown(buf.join("\n"))}</div></details>`;
      continue;
    }
    // :::trace Заголовок, блок ```csharp и строки «номер: что происходит ⇒ значения» в порядке выполнения
    const tr = line.match(/^:::trace\s*(.*)/);
    if (tr) {
      flushPara(); flushList();
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      html += traceHtml(tr[1], buf);
      continue;
    }
    // :::figure Подпись и готовый <svg> внутри (классы f-box, f-hot, f-t, f-m, f-a)
    const fig = line.match(/^:::figure\s*(.*)/);
    if (fig) {
      flushPara(); flushList();
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      html += `<figure class="fig">${buf.join("\n")}<figcaption>${inline(fig[1])}</figcaption></figure>`;
      continue;
    }
    // :::warn Заголовок … ::: и :::tip Заголовок … ::: — цветные врезки для ловушек и советов
    const callout = line.match(/^:::(warn|tip)\s*(.*)/);
    if (callout) {
      flushPara(); flushList();
      const kind = callout[1];
      const title = callout[2] || (kind === "warn" ? "Осторожно" : "На заметку");
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      html += `<div class="callout callout-${kind}"><div class="callout-title">${inline(title)}</div><div class="callout-body">${markdown(buf.join("\n"))}</div></div>`;
      continue;
    }
    // :::compare Левая | Правая … --- … ::: — сравнение в две колонки («Плохо / Хорошо»)
    const cmp = line.match(/^:::compare\s*(.*)/);
    if (cmp) {
      flushPara(); flushList();
      const heads = cmp[1].split("|").map((s) => s.trim());
      const leftHead = heads[0] || "Было / Плохо";
      const rightHead = heads[1] || "Стало / Хорошо";
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      const splitIdx = buf.findIndex((l) => l.trim() === "---");
      const leftBody = splitIdx >= 0 ? buf.slice(0, splitIdx).join("\n") : buf.join("\n");
      const rightBody = splitIdx >= 0 ? buf.slice(splitIdx + 1).join("\n") : "";
      html += `<div class="compare"><div class="cmp-col cmp-bad"><div class="cmp-head">${inline(leftHead)}</div>${markdown(leftBody)}</div><div class="cmp-col cmp-ok"><div class="cmp-head">${inline(rightHead)}</div>${markdown(rightBody)}</div></div>`;
      continue;
    }
    // :::cards Заголовок … ::: — сетка карточек вида «- Заголовок | Бейдж | Описание»
    const cards = line.match(/^:::cards\s*(.*)/);
    if (cards) {
      flushPara(); flushList();
      const title = cards[1] ? `<div class="cards-title">${inline(cards[1])}</div>` : "";
      const buf = [];
      while (++i < lines.length && lines[i].trim() !== ":::") buf.push(lines[i]);
      const items = buf
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.replace(/^[-*]\s+/, "").split("|").map((p) => p.trim()));
      const grid = items.map((parts) => {
        const head = parts[0] || "";
        const hasBadge = parts.length >= 3;
        const rawBadge = hasBadge ? parts[1] : "";
        const desc = hasBadge ? parts.slice(2).join(" | ") : (parts[1] || "");
        let badgeCls = "";
        let badgeText = rawBadge;
        if (rawBadge.startsWith("+")) { badgeCls = " ok"; badgeText = rawBadge.slice(1).trim(); }
        else if (rawBadge.startsWith("!")) { badgeCls = " bad"; badgeText = rawBadge.slice(1).trim(); }
        else if (rawBadge.startsWith("*")) { badgeCls = " accent"; badgeText = rawBadge.slice(1).trim(); }
        const badgeHtml = badgeText ? `<span class="card-badge${badgeCls}">${inline(badgeText)}</span>` : "";
        return `<div class="card-item"><div class="card-head"><strong>${inline(head)}</strong>${badgeHtml}</div>${desc ? `<p class="card-desc">${inline(desc)}</p>` : ""}</div>`;
      }).join("");
      html += `<div class="cards-wrap">${title}<div class="cards-grid">${grid}</div></div>`;
      continue;
    }
    // > текст — подсказка от мини-Клода
    if (line.startsWith(">")) {
      flushPara(); flushList();
      const buf = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) buf.push(lines[i].replace(/^>\s?/, ""));
      i--;
      html += `<aside class="tip">${mascot("idle", 34)}<div>${buf.map((b) => (b.trim() ? inline(b) : "<br>")).join(" ")}</div></aside>`;
      continue;
    }
    // | a | b | — простая таблица, вторая строка-разделитель пропускается
    if (line.trim().startsWith("|")) {
      flushPara(); flushList();
      const rows = [];
      for (; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(lines[i]);
      i--;
      // \| внутри ячейки — это символ «|», а не граница столбца (нужно для ||)
      const cells = (r) => r.trim().replace(/\\\|/g, "\u0000").replace(/^\||\|$/g, "").split("|")
        .map((c) => c.replace(/\u0000/g, "|").trim());
      const body = rows.filter((r, n) => n !== 1 || !/^[\s|:-]+$/.test(r));
      html += `<div class="table"><table><thead><tr>${cells(body[0]).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${
        body.slice(1).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      continue;
    }
    const h = line.match(/^(#{2,3})\s+(.*)/);
    const ul = line.match(/^\s*[-*]\s+(.*)/);
    const ol = line.match(/^\s*\d+\.\s+(.*)/);
    if (h) {
      flushPara(); flushList();
      const id = h[1].length === 2 ? ` id="s-${++sections}"` : "";
      html += `<h${h[1].length}${id}>${inline(h[2])}</h${h[1].length}>`;
    }
    else if (ul || ol) {
      flushPara();
      const tag = ul ? "ul" : "ol";
      if (list?.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push((ul ?? ol)[1]);
    }
    else if (!line.trim()) { flushPara(); flushList(); }
    else { flushList(); para.push(line.trim()); }
  }
  flushPara(); flushList();
  return html;
}

// ---------- Статья: оглавление, шпаргалка, trace и термины ----------

export function enhanceArticle(article) {
  if (!article) return;
  const heads = [...article.querySelectorAll("h2")];

  // Шпаргалку (последний раздел) оформляем отдельной карточкой.
  const sheet = heads.find((h) => h.textContent.trim() === "Шпаргалка");
  if (sheet) {
    const box = document.createElement("section");
    box.className = "cheatsheet";
    sheet.before(box);
    while (box.nextSibling) box.append(box.nextSibling);
  }

  if (heads.length >= 3) {
    article.insertAdjacentHTML("afterbegin", `<nav class="toc" aria-label="Содержание"><b>Содержание</b><ol>${
      heads.map((h) => `<li><a href="#${h.id}">${esc(h.textContent)}</a></li>`).join("")}</ol></nav>`);
  }

  enhanceTraces(article);
  linkTerms(article);
}

// ---------- Диалоги ----------

const SPEAKERS = { claude: ["К", "Клод"], you: ["Я", "Ты"] };

export function dialog(lines) {
  if (!lines?.length) return "";
  return `<div class="dialog">${lines.map((l) => {
    const [initial, name] = SPEAKERS[l.who] ?? [l.who[0].toUpperCase(), l.who];
    const cls = SPEAKERS[l.who] ? l.who : "npc";
    const avatar = l.who === "claude" ? mascot(l.mood ?? "idle", 38) : esc(initial);
    return `<div class="line ${cls}"><div class="who" aria-hidden="true">${avatar}</div>
      <div class="msg"><span class="name">${esc(name)}</span>${inline(l.text)}</div></div>`;
  }).join("")}</div>`;
}
