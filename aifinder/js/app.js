const $ = (id) => document.getElementById(id);
const FIRST = 8;
const MAX_COMPARE = 4;
const SYSTEMS = { web: "Web", windows: "Windows", mac: "Mac", linux: "Linux", ios: "iPhone", android: "Android" };
const LEVELS = { easy: "Easy", medium: "Some practice", technical: "Technical" };
const byId = (id) => TOOLS.find((t) => t.id === id);

let wish = { tasks: [], limits: {}, budget: null, named: [], instead: false, search: "" };
let sort = "fit";
let all = false;
let onlySaved = false;
let compare = [];
let saved = readSaved();

function readSaved() {
  try { return JSON.parse(localStorage.getItem("aifinder-saved") || "[]").filter(byId); } catch { return []; }
}

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

const dollars = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function paid(tool) {
  if (tool.price === 0) return "no paid plan needed";
  if (tool.price === null) return "paid price not confirmed";
  return `${tool.free === "yes" ? "paid from" : "from"} ${dollars(tool.price)}/month${tool.yearly ? ", billed yearly" : ""}`;
}
function price(tool) {
  if (tool.price === 0) return "Free";
  return `${{ yes: "Free plan", no: "Paid only", trial: "Free trial" }[tool.free]}, ${paid(tool)}`;
}

// ---------- the address holds the whole search, so a link shows the same thing to someone else

function writeAddress() {
  const parts = new URLSearchParams();
  if (wish.search) parts.set("q", wish.search);
  parts.set("t", wish.tasks.join("."));
  const limits = Object.keys(wish.limits).filter((k) => wish.limits[k]);
  if (limits.length) parts.set("only", limits.join("."));
  if (wish.budget !== null) parts.set("max", wish.budget);
  if (compare.length) parts.set("vs", compare.join("."));
  const empty = !wish.search && !wish.tasks.length && !limits.length && wish.budget === null && !compare.length;
  try { history.replaceState(null, "", empty ? location.pathname : `#${parts}`); } catch { /* some previews don't allow it */ }
}

function readAddress() {
  const parts = new URLSearchParams(location.hash.slice(1));
  const list = (key) => (parts.get(key) || "").split(".").filter(Boolean);
  if (parts.has("list")) {
    saved = [...new Set([...saved, ...list("list").filter(byId)])];
    keepSaved();
    onlySaved = true;
    return;
  }
  const search = (parts.get("q") || "").slice(0, 300);
  wish = { ...Match.understand(search, TOOLS), search };
  if (parts.has("t")) wish.tasks = list("t").filter((t) => Match.TASKS[t]);
  if (parts.has("only")) wish.limits = Object.fromEntries(list("only").filter((k) => Match.LIMITS[k]).map((k) => [k, true]));
  if (parts.has("max")) wish.budget = Number(parts.get("max")) || 0;
  compare = list("vs").filter(byId).slice(0, MAX_COMPARE);
  $("sentence").value = search;
}

function keepSaved() {
  try { localStorage.setItem("aifinder-saved", JSON.stringify(saved)); } catch { /* the list then lasts until the page is closed */ }
}

// ---------- drawing

function toggle(label, on, change) {
  const box = make("input", { type: "checkbox", checked: on, onchange: () => change(box.checked) });
  return make("label", { className: "check" }, box, ` ${label}`);
}

function draw() {
  writeAddress();
  $("show-saved").textContent = onlySaved ? "Back to search" : `Saved (${saved.length})`;
  $("ask").hidden = $("understood").hidden = onlySaved;
  $("examples").hidden = onlySaved || Boolean(wish.search) || wish.tasks.length > 0;

  $("tasks").replaceChildren(...wish.tasks.map((key) => {
    const button = make("button", { type: "button", className: "task", onclick: () => { wish.tasks = wish.tasks.filter((k) => k !== key); draw(); } }, `${Match.TASKS[key][0]} `, make("span", { textContent: "×" }));
    button.setAttribute("aria-label", `Remove task: ${Match.TASKS[key][0]}`);
    return button;
  }));
  $("add-task").replaceChildren(make("option", { value: "", textContent: wish.tasks.length ? "Add another" : "Choose a task" }),
    ...Object.entries(Match.TASKS).filter(([k]) => !wish.tasks.includes(k)).map(([value, [textContent]]) => make("option", { value, textContent })));
  $("limits").replaceChildren(...Object.entries(Match.LIMITS).map(([key, [label]]) =>
    toggle(label, Boolean(wish.limits[key]), (on) => { wish.limits = { ...wish.limits, [key]: on }; draw(); })));
  if (document.activeElement !== $("budget")) $("budget").value = wish.budget === null ? "" : wish.budget;

  drawKit();
  drawResults();
  drawCompare();
}

function drawKit() {
  const kit = onlySaved || wish.instead ? null : Match.kit(TOOLS, wish);
  $("kit").hidden = !kit;
  if (!kit) return;
  const used = [...new Set(kit.parts.map((p) => p.tool))];
  const rows = used.map((tool) => {
    const each = Match.cost(tool, wish);
    return make("li", {},
      make("a", { href: tool.url, target: "_blank", rel: "noopener", textContent: tool.name }),
      `: ${kit.parts.filter((p) => p.tool === tool).map((p) => Match.TASKS[p.task][0].toLowerCase()).join(", ")} · `,
      each === 0 ? (tool.price === 0 ? "free" : "free plan") : `${dollars(each)}/month${tool.yearly ? ", billed yearly" : ""}`);
  });
  $("kit").replaceChildren(
    make("h2", { textContent: used.length === 1 ? `${used[0].name} covers all of it` : `${used.length} tools that cover all of it` }),
    make("ul", {}, ...rows),
    make("p", { className: "soft", textContent: kit.total === 0 ? "Costs nothing to start. Free plans have limits, so check them before a big job." : `About ${dollars(Math.round(kit.total * 100) / 100)} a month together.` }));
}

function results() {
  if (onlySaved) return saved.map((id) => ({ tool: byId(id), done: [] }));
  const list = Match.rank(TOOLS, wish);
  const lowest = (t) => Match.cost(t, wish) ?? 9999;
  if (sort === "price") list.sort((a, b) => lowest(a.tool) - lowest(b.tool) || (a.tool.price ?? 9999) - (b.tool.price ?? 9999));
  if (sort === "name") list.sort((a, b) => a.tool.name.localeCompare(b.tool.name));
  return list;
}

function drawResults() {
  const list = results();
  const known = wish.tasks.length || wish.instead || wish.named.length || Object.values(wish.limits).some(Boolean) || wish.budget !== null;
  const shown = all || onlySaved ? list : list.slice(0, FIRST);

  let text = `${list.length} ${list.length === 1 ? "tool" : "tools"}`;
  if (onlySaved) text = saved.length ? `${saved.length} saved` : "Nothing saved yet.";
  else if (wish.instead && wish.named.length) text += ` like ${byId(wish.named[0]).name}`;
  else if (wish.search && !known) text = list.length < TOOLS.length && list.length ? text : `I couldn't tell which task that is. Choose one above, or look through all ${TOOLS.length} tools.`;
  $("count").textContent = text;
  $("sort").parentElement.hidden = onlySaved || list.length < 2;

  $("results").replaceChildren(...shown.map(row));
  $("more").hidden = shown.length === list.length;
  $("more").textContent = `Show ${list.length - shown.length} more`;

  $("none").hidden = onlySaved ? !saved.length : list.length > 0 || !known;
  if (onlySaved && saved.length) {
    const link = `${location.href.split("#")[0]}#list=${saved.join(".")}`;
    const copy = make("button", { type: "button", textContent: "Copy a link to this list", onclick: async () => {
      try { await navigator.clipboard.writeText(link); copy.textContent = "Copied"; } catch { copy.replaceWith(make("input", { value: link, readOnly: true })); }
    } });
    $("none").replaceChildren(copy);
  } else if (!list.length && known) {
    const ways = Match.loosen(TOOLS, wish);
    $("none").replaceChildren(
      make("p", { textContent: ways.length ? "Nothing fits all of that. You could drop one condition:" : "Nothing fits all of that. Try fewer conditions." }),
      ...ways.map(({ drop, count }) => make("button", { type: "button", textContent: `${drop === "budget" ? "Budget" : Match.LIMITS[drop][0]} (${count} ${count === 1 ? "tool" : "tools"})`, onclick: () => {
        if (drop === "budget") wish.budget = null; else wish.limits = { ...wish.limits, [drop]: false };
        draw();
      } })));
  }
}

function warnings(tool) {
  const out = [];
  if (tool.freeWork === false && tool.free === "yes") out.push(wish.limits.work ? "You need the paid plan to use it for paid work." : "The free plan is not for paid work.");
  else if (wish.limits.work && tool.freeWork === undefined && tool.free === "yes" && tool.price !== 0) out.push("Check the free plan's terms before using it for paid work.");
  if (tool.note) out.push(tool.note);
  return out.join(" ");
}

function row({ tool, done }) {
  const isSaved = saved.includes(tool.id);
  const save = make("button", { type: "button", className: "plain", textContent: isSaved ? "Saved ✓" : "Save", onclick: () => {
    saved = isSaved ? saved.filter((id) => id !== tool.id) : [...saved, tool.id];
    keepSaved();
    draw();
  } });
  save.setAttribute("aria-pressed", isSaved);
  save.setAttribute("aria-label", `Save ${tool.name}`);
  const pick = toggle("Compare", compare.includes(tool.id), (on) => {
    compare = on ? [...compare, tool.id].slice(-MAX_COMPARE) : compare.filter((id) => id !== tool.id);
    draw();
  });
  const like = make("button", { type: "button", className: "plain", textContent: "Similar", onclick: () => {
    onlySaved = false;
    $("sentence").value = `something like ${tool.id === "make" ? "make.com" : tool.name}`;
    ask();
    window.scrollTo(0, 0);
  } });
  const missing = wish.tasks.filter((k) => !tool.does[k]);
  const fit = wish.tasks.length > 1 && !onlySaved && done.length ? `Covers: ${done.map((k) => Match.TASKS[k][0].toLowerCase()).join(", ")}.${missing.length ? ` Missing: ${missing.map((k) => Match.TASKS[k][0].toLowerCase()).join(", ")}.` : ""}` : "";
  const warning = warnings(tool);
  return make("li", {},
    make("h3", {}, make("a", { href: tool.url, target: "_blank", rel: "noopener", textContent: tool.name })),
    make("p", { textContent: tool.about }),
    fit ? make("p", { className: "soft", textContent: fit }) : null,
    make("p", { className: "price", textContent: price(tool) }),
    warning ? make("p", { className: "warn", textContent: warning }) : null,
    make("p", { className: "soft", textContent: [tool.on.map((s) => SYSTEMS[s]).join(", "), LEVELS[tool.level], tool.sourceOpen && "Open source", tool.offline && "Works offline"].filter(Boolean).join(" · ") }),
    make("div", { className: "actions" }, pick, save, like));
}

function drawCompare() {
  $("tray").hidden = !compare.length || onlySaved;
  $("tray-text").textContent = compare.length === 1 ? `${byId(compare[0]).name} picked. Pick one more to compare.` : `${compare.length} picked`;
  $("open-compare").hidden = compare.length < 2;
  $("compare").hidden = compare.length < 2;
  if (compare.length < 2) return;

  const tools = compare.map(byId);
  const tasks = Object.keys(Match.TASKS).filter((k) => wish.tasks.includes(k) || tools.some((t) => t.does[k] >= 2));
  const line = (label, cell) => {
    const cells = tools.map(cell);
    const differs = new Set(cells.map(String)).size > 1;
    return make("tr", { className: differs ? "" : "same" }, make("th", { scope: "row", textContent: label }), ...cells.map((c) => make("td", {}, c)));
  };
  const yes = (v) => (v ? "Yes" : "–");
  $("table").replaceChildren(
    make("thead", {}, make("tr", {}, make("td"), ...tools.map((t) => make("th", { scope: "col" }, make("a", { href: t.url, target: "_blank", rel: "noopener", textContent: t.name }))))),
    make("tbody", {},
      line("Free", (t) => ({ yes: "Yes", no: "No", trial: "Trial only" })[t.free]),
      line("Paid from", (t) => (t.price === 0 ? "Nothing to pay" : t.price === null ? "Not confirmed" : `${dollars(t.price)}/month${t.yearly ? " (yearly)" : ""}`)),
      line("Paid work on the free plan", (t) => (t.free !== "yes" ? "–" : t.freeWork === undefined ? (t.price === 0 ? "Check the model's licence" : "Not confirmed") : (t.freeWork ? "Yes" : "No"))),
      ...tasks.map((k) => line(Match.TASKS[k][0], (t) => ["–", "A little", "Good", "Very good"][t.does[k] || 0])),
      line("Runs on", (t) => t.on.map((s) => SYSTEMS[s]).join(", ")),
      line("Difficulty", (t) => LEVELS[t.level]),
      line("Works offline", (t) => yes(t.offline)),
      line("Open source", (t) => yes(t.sourceOpen)),
      line("API", (t) => yes(t.api)),
      line("Good to know", (t) => t.note || "–"),
      make("tr", {}, make("th", { scope: "row", textContent: "Price read from" }), ...tools.map((t) => make("td", {}, make("a", { href: t.source[0], target: "_blank", rel: "noopener", textContent: new URL(t.source[0]).hostname.replace("www.", "") }), ` (${t.source[1]})`)))));
}

// ---------- events

function ask() {
  const search = $("sentence").value.trim();
  wish = { ...Match.understand(search, TOOLS), search };
  all = false;
  draw();
}

let wait;
$("sentence").addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(ask, 180); });
$("sentence").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); clearTimeout(wait); ask(); } });
$("ask").addEventListener("submit", (event) => { event.preventDefault(); ask(); });
$("examples").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { $("sentence").value = b.textContent; ask(); }));
$("add-task").addEventListener("change", (event) => { if (event.target.value) { wish = { ...wish, instead: false, tasks: [...wish.tasks, event.target.value] }; draw(); } });
$("budget").addEventListener("input", (event) => {
  const text = event.target.value.replace(",", ".").trim();
  wish.budget = /^\d+(\.\d*)?$/.test(text) ? Number(text) : null;
  draw();
});
$("sort").addEventListener("change", (event) => { sort = event.target.value; drawResults(); });
$("more").addEventListener("click", () => { all = true; drawResults(); });
$("show-saved").addEventListener("click", () => { onlySaved = !onlySaved; draw(); });
$("open-compare").addEventListener("click", () => $("compare").scrollIntoView());
$("clear-compare").addEventListener("click", () => { compare = []; draw(); });
document.querySelector("h1 a").addEventListener("click", (event) => { event.preventDefault(); $("sentence").value = ""; onlySaved = false; compare = []; ask(); });
window.addEventListener("hashchange", () => { readAddress(); draw(); });

$("suggest").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("sent").textContent = "Sending…";
  try {
    const answer = await fetch("https://formspree.io/f/mwkgqpgk", { method: "POST", body: new FormData(event.target), headers: { Accept: "application/json" } });
    if (!answer.ok) throw new Error();
    event.target.reset();
    $("sent").textContent = "Thanks, it was sent.";
  } catch { $("sent").textContent = "It could not be sent. Please try again later."; }
});

$("about").textContent = `${TOOLS.length} tools. Prices were last looked up on ${new Date(CHECKED).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })}, some from comparison sites, so check the tool's own page before you pay. Nobody pays to be listed. "Good" and "very good" are the author's opinion.`;

readAddress();
draw();
