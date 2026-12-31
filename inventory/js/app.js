const KEY = "inventory";
const $ = (id) => document.getElementById(id);

let storageWorks = true;
let state = load();
let lang = read("inventory-lang") || "en";
if (!TEXT[lang]) lang = "en";
let shown = { category: "", low: false, search: "", sort: "name", down: false };
let editing = null;
let opened = null;
let undoTo = null;
let toastTimer;

function read(key) {
  try { return localStorage.getItem(key); } catch { storageWorks = false; return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { storageWorks = false; }
}
function load() {
  try {
    const saved = JSON.parse(read(KEY));
    if (saved && Array.isArray(saved.items)) return { ...Store.empty(), ...saved };
    const old = JSON.parse(read("materials"));
    if (Array.isArray(old) && old.length) return Store.fromOldVersion(old);
  } catch { /* unreadable data: start again */ }
  return Store.sample();
}
function commit(next) {
  state = next;
  write(KEY, JSON.stringify(state));
  draw();
}

const t = () => TEXT[lang];
const number = (n) => n.toLocaleString(lang, { maximumFractionDigits: 3 });
const money = (n) => n.toLocaleString(lang, { style: "currency", currency: "EUR" });
const when = (ms) => new Date(ms).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function draw() {
  document.documentElement.lang = lang;
  document.title = t().title;
  document.querySelectorAll("[data-text]").forEach((n) => { n.textContent = t()[n.dataset.text]; });
  $("search").placeholder = t().search;
  $("search").setAttribute("aria-label", t().search);
  $("new-category").placeholder = t().newCategory;
  if (shown.category && !state.categories.includes(shown.category)) shown.category = "";
  $("sample").hidden = !state.sample;
  $("storage").textContent = storageWorks ? t().stays : t().notSaved;
  drawSide();
  drawTable();
}

function drawSide() {
  const link = (label, count, active, go, className = "") => {
    const button = make("button", { type: "button", className, onclick: go }, make("span", { textContent: label }), make("small", { textContent: count }));
    if (active) button.setAttribute("aria-current", "true");
    return make("li", {}, button);
  };
  const go = (category, low) => () => { shown = { ...shown, category, low }; draw(); };
  const low = Store.totals(state.items).low;
  $("views").replaceChildren(
    link(t().all, state.items.length, !shown.category && !shown.low, go("", false)),
    link(t().low, low, shown.low, go("", true), low ? "warn" : ""),
  );
  $("categories").replaceChildren(...state.categories.map((c) =>
    link(c, state.items.filter((i) => i.category === c).length, shown.category === c, go(c, false))));
  $("category-options").replaceChildren(...state.categories.map((c) => make("option", { value: c })));
}

function drawTable() {
  const items = Store.view(state, shown);
  const sums = Store.totals(items);
  $("heading").textContent = shown.low ? t().low : shown.category || t().all;
  $("remove-category").hidden = !shown.category;
  $("summary").textContent = t().summary(sums.count, money(sums.value)) + (sums.low && !shown.low ? `, ${t().lowCount(sums.low)}` : "");

  document.querySelectorAll("th[data-sort]").forEach((th) => {
    const active = th.dataset.sort === shown.sort;
    if (active) th.setAttribute("aria-sort", shown.down ? "descending" : "ascending"); else th.removeAttribute("aria-sort");
  });

  $("rows").replaceChildren(...items.map((item) => {
    const low = Store.isLow(item);
    const open = make("button", { type: "button", className: "name", textContent: item.name, onclick: () => openStock(item.id) });
    const step = (change, label) => {
      const b = make("button", { type: "button", className: "step", textContent: change > 0 ? "+" : "−", onclick: () => quickMove(item.id, change) });
      b.setAttribute("aria-label", `${label}: ${item.name}`);
      b.disabled = item.quantity + change < 0;
      return b;
    };
    const quantity = make("span", { className: low ? "count low" : "count" }, number(item.quantity), " ", make("small", { textContent: item.unit }));
    if (low) quantity.title = `${t().low} (${t().min}: ${number(item.min)})`;
    const edit = make("button", { type: "button", className: "plain", textContent: t().edit.split(" ")[0], onclick: () => openItem(item) });
    edit.setAttribute("aria-label", `${t().edit}: ${item.name}`);
    return make("tr", {},
      make("td", {}, open, make("small", { textContent: item.type })),
      make("td", { className: "wide", textContent: item.category }),
      make("td", { className: "amount" }, step(-1, t().stockOut), quantity, step(1, t().stockIn)),
      make("td", { className: "right wide", textContent: item.min ? number(item.min) : "–" }),
      make("td", { className: "right wide", textContent: item.price ? money(item.quantity * item.price) : "–" }),
      make("td", { className: "right" }, edit));
  }));

  $("nothing").hidden = items.length > 0;
  $("table").hidden = items.length === 0;
  $("nothing").textContent = shown.search ? t().noMatch : shown.low && state.items.length ? t().noLow : t().nothing;
}

function quickMove(id, change) {
  const result = Store.move(state, id, change);
  if (result.error) return toast(t()[result.error]);
  // Drawing the table again loses the focus, so give it back for people who use the keyboard.
  const spot = [...document.querySelectorAll("#rows button")].indexOf(document.activeElement);
  commit(result.state);
  if (spot >= 0) document.querySelectorAll("#rows button")[spot]?.focus();
}

function toast(message, before = null) {
  undoTo = before;
  $("toast-text").textContent = message;
  $("undo").hidden = !before;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, before ? 8000 : 4000);
}

function openItem(item = null) {
  editing = item && item.id;
  const form = $("item-form");
  form.reset();
  $("item-error").textContent = "";
  $("item-title").textContent = item ? t().edit : t().add;
  $("item-remove").hidden = !item;
  const values = item || { category: shown.category };
  for (const field of ["name", "type", "category", "quantity", "unit", "min", "price"]) {
    form.elements[field].value = values[field] || (field === "quantity" && item ? 0 : "");
  }
  $("item-dialog").showModal();
}

function openStock(id) {
  opened = id;
  $("stock-form").reset();
  $("stock-error").textContent = "";
  drawStock();
  $("stock-dialog").showModal();
}

function drawStock() {
  const item = state.items.find((i) => i.id === opened);
  $("stock-title").textContent = item.name;
  $("stock-now").textContent = `${number(item.quantity)} ${item.unit} ${t().inStock}`.replace(/\s+/g, " ");
  const moves = state.moves.filter((m) => m.itemId === opened);
  const label = (note) => (note === "#edited" ? t().edited : note === "#added" ? t().added : note);
  $("moves").replaceChildren(...(moves.length ? moves.map((m) => make("li", {},
    make("b", { textContent: (m.change > 0 ? "+" : "−") + number(Math.abs(m.change)) }),
    make("span", { textContent: label(m.note) }),
    make("time", { textContent: when(m.at) }))) : [make("li", { textContent: t().noHistory })]));
}

$("item-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const result = Store.saveItem(state, Object.fromEntries(new FormData(event.target)), editing);
  if (result.error) { $("item-error").textContent = t()[result.error]; return; }
  $("item-dialog").close();
  commit(result.state);
});

$("item-remove").addEventListener("click", () => {
  const before = state;
  const item = state.items.find((i) => i.id === editing);
  $("item-dialog").close();
  commit(Store.removeItem(state, editing));
  toast(t().removed(item.name), before);
});

$("stock-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Store.toNumber(event.target.elements.amount.value);
  const sign = event.submitter && event.submitter.value === "out" ? -1 : 1;
  const result = amount ? Store.move(state, opened, amount * sign, event.target.elements.note.value) : { error: "needNumber" };
  $("stock-error").textContent = result.error ? t()[result.error] : "";
  if (result.error) return;
  event.target.reset();
  commit(result.state);
  drawStock();
});

$("category-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = event.target.elements.category.value.trim();
  if (!name) return;
  commit(Store.addCategory(state, name));
  event.target.reset();
});

$("remove-category").addEventListener("click", () => {
  const before = state;
  const name = shown.category;
  commit(Store.removeCategory(state, name));
  toast(t().removed(name), before);
});

$("undo").addEventListener("click", () => {
  if (undoTo) commit(undoTo);
  $("toast").hidden = true;
});

$("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + Store.toCsv(Store.view(state))], { type: "text/csv" }));
  make("a", { href: url, download: "inventory.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const before = state;
  const result = Store.importCsv(state.sample ? Store.empty() : state, await file.text());
  if (result.error) return toast(t()[result.error]);
  commit(result.state);
  toast(t().imported(result.added, result.updated, result.skipped), before);
});
$("import").addEventListener("click", () => $("file").click());

$("add").addEventListener("click", () => openItem());
$("start-empty").addEventListener("click", () => { const before = state; shown = { ...shown, category: "", low: false }; commit(Store.empty()); toast(t().nothing, before); });
$("search").addEventListener("input", (event) => { shown.search = event.target.value; drawTable(); });
document.querySelectorAll("th[data-sort] button").forEach((button) => button.addEventListener("click", () => {
  const sort = button.parentElement.dataset.sort;
  shown = { ...shown, sort, down: shown.sort === sort && !shown.down };
  drawTable();
}));
document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
$("lang").value = lang;
$("lang").addEventListener("change", (event) => { lang = event.target.value; write("inventory-lang", lang); draw(); });

// Keep two open tabs in step.
window.addEventListener("storage", (event) => { if (event.key === KEY) { state = load(); draw(); } });

draw();
