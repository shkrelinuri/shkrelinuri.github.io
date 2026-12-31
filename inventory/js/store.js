// Stock rules. Nothing in this file touches the page, so it can be tested with Node.
const Store = (() => {
  const MAX_MOVES = 500;
  const round = (n) => Math.round(n * 1000) / 1000;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clean = (v) => String(v ?? "").trim();
  const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

  const empty = () => ({ items: [], categories: [], moves: [], sample: false });

  // Accepts "2,5" as well as "2.5". Returns null when it is not a number of zero or more.
  function toNumber(value) {
    const text = clean(value).replace(",", ".");
    if (text === "" || !/^\d*\.?\d+$/.test(text)) return null;
    return round(Number(text));
  }

  function readFields(fields) {
    const item = {
      name: clean(fields.name),
      type: clean(fields.type),
      category: clean(fields.category),
      unit: clean(fields.unit),
      quantity: toNumber(fields.quantity),
      min: clean(fields.min) === "" ? 0 : toNumber(fields.min),
      price: clean(fields.price) === "" ? 0 : toNumber(fields.price),
    };
    if (!item.name) return { error: "needName" };
    if (!item.category) return { error: "needCategory" };
    if (item.quantity === null || item.min === null || item.price === null) return { error: "needNumber" };
    return { item };
  }

  const twin = (state, item, exceptId) =>
    state.items.find((i) => i.id !== exceptId && same(i.name, item.name) && same(i.type, item.type) && same(i.category, item.category));

  function log(state, item, change, note, now) {
    const move = { id: newId(), itemId: item.id, change: round(change), after: item.quantity, note: clean(note), at: now };
    return [move, ...state.moves].slice(0, MAX_MOVES);
  }

  function addCategory(state, name) {
    const wanted = clean(name);
    if (!wanted || state.categories.some((c) => same(c, wanted))) return state;
    return { ...state, categories: [...state.categories, wanted] };
  }

  function categoryName(state, name) {
    return state.categories.find((c) => same(c, name)) || clean(name);
  }

  function saveItem(state, fields, id = null, now = Date.now()) {
    const { item, error } = readFields(fields);
    if (error) return { error };
    if (twin(state, item, id)) return { error: "duplicate" };
    let next = addCategory(state, item.category);
    item.category = categoryName(next, item.category);
    const old = id && next.items.find((i) => i.id === id);
    const saved = { ...item, id: old ? id : newId() };
    const change = saved.quantity - (old ? old.quantity : 0);
    next = { ...next, items: old ? next.items.map((i) => (i.id === id ? saved : i)) : [...next.items, saved] };
    if (change) next.moves = log(next, saved, change, old ? "#edited" : "#added", now);
    return { state: next, item: saved };
  }

  function move(state, id, change, note = "", now = Date.now()) {
    const item = state.items.find((i) => i.id === id);
    if (!item || !Number.isFinite(change) || change === 0) return { error: "needNumber" };
    const quantity = round(item.quantity + change);
    if (quantity < 0) return { error: "notEnough" };
    const moved = { ...item, quantity };
    const next = { ...state, items: state.items.map((i) => (i.id === id ? moved : i)) };
    next.moves = log(next, moved, change, note, now);
    return { state: next, item: moved };
  }

  function removeItem(state, id) {
    return { ...state, items: state.items.filter((i) => i.id !== id), moves: state.moves.filter((m) => m.itemId !== id) };
  }

  function removeCategory(state, name) {
    const gone = new Set(state.items.filter((i) => i.category === name).map((i) => i.id));
    return {
      ...state,
      categories: state.categories.filter((c) => c !== name),
      items: state.items.filter((i) => !gone.has(i.id)),
      moves: state.moves.filter((m) => !gone.has(m.itemId)),
    };
  }

  const isLow = (item) => item.min > 0 && item.quantity <= item.min;

  function view(state, { category = "", low = false, search = "", sort = "name", down = false } = {}) {
    const words = clean(search).toLowerCase().split(/\s+/).filter(Boolean);
    const value = (i) => (sort === "value" ? i.quantity * i.price : i[sort]);
    return state.items
      .filter((i) => (!category || i.category === category) && (!low || isLow(i)))
      .filter((i) => words.every((w) => `${i.name} ${i.type} ${i.category}`.toLowerCase().includes(w)))
      .sort((a, b) => {
        const x = value(a), y = value(b);
        const order = typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
        return (order || a.name.localeCompare(b.name)) * (down ? -1 : 1);
      });
  }

  function totals(items) {
    return { count: items.length, low: items.filter(isLow).length, value: items.reduce((sum, i) => sum + i.quantity * i.price, 0) };
  }

  const COLUMNS = ["name", "type", "category", "quantity", "unit", "min", "price"];

  function toCsv(items) {
    const cell = (v) => {
      let text = String(v);
      // A leading = + - @ would run as a formula when the file is opened in Excel.
      if (typeof v === "string" && /^[=+\-@]/.test(text)) text = "'" + text;
      return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [COLUMNS.join(","), ...items.map((i) => COLUMNS.map((c) => cell(i[c])).join(","))].join("\r\n");
  }

  function parseCsv(text) {
    const source = text.replace(/^\uFEFF/, "");
    const firstLine = source.split(/\r?\n/, 1)[0];
    const comma = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (quoted) {
        if (ch === '"' && source[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === comma) { row.push(cell); cell = ""; }
      else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (ch !== "\r") cell += ch;
    }
    row.push(cell);
    rows.push(row);
    return rows.filter((r) => r.some((c) => c.trim()));
  }

  // Adds new rows and updates the ones that are already there.
  function importCsv(state, text, now = Date.now()) {
    const [head = [], ...rows] = parseCsv(text);
    const names = head.map((h) => h.trim().toLowerCase());
    if (!["name", "category", "quantity"].every((c) => names.includes(c))) return { error: "badFile" };
    let next = state, added = 0, updated = 0, skipped = 0;
    for (const row of rows) {
      const fields = {};
      names.forEach((n, i) => { fields[n] = clean(row[i]).replace(/^'(?=[=+\-@])/, ""); });
      const old = twin(next, fields);
      const result = saveItem(next, old ? { ...old, ...fields } : fields, old ? old.id : null, now);
      if (result.error) { skipped++; continue; }
      next = result.state;
      if (old) updated++; else added++;
    }
    return { state: next, added, updated, skipped };
  }

  // The first version of the app kept one flat list and marked empty categories with a fake item.
  function fromOldVersion(list) {
    let state = empty();
    for (const old of Array.isArray(list) ? list : []) {
      if (!old || !clean(old.category)) continue;
      state = addCategory(state, old.category);
      if (old.name === "__placeholder__") continue;
      let result = saveItem(state, { ...old, quantity: Math.max(0, Number(old.quantity) || 0) });
      if (result.error === "duplicate") {
        const first = twin(state, old);
        result = move(state, first.id, Math.max(0, Number(old.quantity) || 0));
      }
      if (result.state) state = result.state;
    }
    return state;
  }

  function sample(now = Date.now()) {
    const hour = 3600000;
    const rows = [
      ["Cement", "Portland 42.5", "Building", 64, "bags", 20, 6.8],
      ["Plasterboard", "12.5 mm", "Building", 18, "sheets", 25, 7.4],
      ["Tile adhesive", "Flexible, grey", "Building", 31, "bags", 10, 11.9],
      ["Copper cable", "3 x 2.5 mm", "Electrical", 240, "m", 100, 1.35],
      ["Wall socket", "Schuko, white", "Electrical", 9, "pcs", 15, 3.2],
      ["Circuit breaker", "16 A", "Electrical", 22, "pcs", 8, 5.6],
      ["LED panel", "60 x 60 cm", "Electrical", 6, "pcs", 4, 24],
      ["PPR pipe", "25 mm", "Plumbing", 86, "m", 40, 1.1],
      ["Ball valve", "1/2 inch", "Plumbing", 14, "pcs", 10, 4.75],
      ["PTFE tape", "12 mm", "Plumbing", 3, "rolls", 12, 0.6],
      ["White paint", "Interior, 15 l", "Paint", 11, "tins", 5, 38.5],
      ["Primer", "Acrylic, 5 l", "Paint", 7, "tins", 4, 16.2],
    ];
    let state = empty();
    rows.forEach(([name, type, category, quantity, unit, min, price], i) => {
      state = saveItem(state, { name, type, category, quantity, unit, min, price }, null, now - (240 - i) * hour).state;
    });
    const by = (name) => state.items.find((i) => i.name === name).id;
    for (const [name, change, note, ago] of [
      ["Cement", -16, "Site, Rruga e Durrësit", 74], ["Plasterboard", -12, "Office renovation", 51],
      ["Wall socket", -6, "Apartment 4B", 29], ["Cement", 40, "Delivery", 26], ["PTFE tape", -2, "", 5],
    ]) state = move(state, by(name), change, note, now - ago * hour).state;
    return { ...state, sample: true };
  }

  return { empty, toNumber, addCategory, saveItem, move, removeItem, removeCategory, isLow, view, totals, toCsv, importCsv, fromOldVersion, sample };
})();

if (typeof module !== "undefined") module.exports = Store;
