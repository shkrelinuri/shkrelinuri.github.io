// Turns a sentence into tasks and conditions, then ranks the tools. No page code in here.
const Match = (() => {
  // words: each entry is one or more words that must stand next to each other.
  // A number after a colon makes an entry count more or less than 1.
  const TASKS = {
    chat: ["Ask and chat", "chat, assistant, ask questions, answer questions, chatbot, brainstorm, ideas:.7, advice"],
    write: ["Write text", "write, writing, essay, article, blog, letter, email, cv:2, resume:2, cover letter:2, story, script:.7, book, text:.4, rewrite, caption:.4, blog post:2, blog posts:2, business plan:2, report"],
    marketing: ["Marketing copy", "marketing copy:2, copywriting:2, sales copy:2, ad copy:2, product descriptions:2, marketing, ads, adverts, sales page, newsletter, seo"],
    grammar: ["Fix grammar", "grammar:2, spelling:2, proofread:2, paraphrase:2, correct my, fix my english:2, fix my text:2, mistakes, reword"],
    translate: ["Translate", "translate:2, translation:2, translator:2, into english:1.5, into italian:1.5, into german:1.5, into albanian:1.5, another language"],
    summarize: ["Summarize", "summarize:2, summary:2, summarise:2, shorten, key points, tldr"],
    research: ["Search the web", "research, search the web:2, find information:2, sources, fact check:2, look up, news, market research:2, competitors"],
    papers: ["Read studies", "scientific:2, papers:2, studies:2, thesis:2, literature review:3, academic:2, journal, citations:2, dissertation:2"],
    files: ["Ask your documents", "pdf:2, document, documents, my files:2, my notes, contract, chat with pdf:3, spreadsheet:.5"],
    study: ["Study and learn", "study:1.5, learn, exam:2, homework:2, flashcards:2, school, university, math:1.5, tutor:2, teach me, quiz"],
    data: ["Analyze data", "data analysis:3, analyze data:3, excel:2, spreadsheet:2, csv:2, charts, statistics, dataset:2, analyze, analyse"],
    image: ["Make images", "image:1.5, images:1.5, picture:1.5, pictures:1.5, illustration:1.5, art, drawing, artwork:1.5, poster:.6, wallpaper, photo of:1.5, character, thumbnail:1.5, thumbnails:1.5"],
    logo: ["Logos and icons", "logo:3, logos:3, icon:2, icons:2, brand identity:2, branding, vector:2, svg:2"],
    photo: ["Edit photos", "background removal:3, remove background:3, remove the background:3, cut out:2, edit photo:3, edit photos:3, edit my photos:3, retouch:2, upscale:2, product photos:3, product photo:3, enhance photo:3, photo, photos"],
    social: ["Social media posts", "social media:2, instagram:1.5, tiktok:1.2, facebook, post, posts:1.2, flyer:2, poster:1.5, carousel:2, story post, banner:1.5, design"],
    video: ["Make video", "video:1.6, videos:1.6, clip:.8, animation:1.5, animate:1.5, text to video:3, image to video:3, movie, film, commercial:.6, b-roll:2"],
    avatar: ["Talking presenter", "avatar:3, avatars:3, talking head:3, presenter:2, spokesperson:2, talking photo:3, lip sync:2, training video:2, training videos:2, dub:2, dubbing:2, faceless:.8"],
    clips: ["Short clips from long video", "shorts:2, reels:1.5, short clips:3, clips from:3, into clips:3, into shorts:3, into reels:3, repurpose:2, cut long:3, highlights:2, long video:2, long videos:2, viral clips:3, podcast clips:3"],
    editvideo: ["Edit video", "edit video:3, edit videos:3, edit my video:3, edit my videos:3, video editing:3, video editor:3, editing, cut video:2, trim, remove silence:2, filler words:2"],
    subtitles: ["Subtitles", "subtitles:3, subtitle:3, captions:2.5, caption:1.2, closed captions:3"],
    voice: ["Voiceover", "voiceover:3, voice over:3, voice:1.5, voices:1.5, narration:2.5, narrator:2, text to speech:3, tts:3, clone my voice:3, voice cloning:3, audiobook:3, read aloud:2, dubbing"],
    music: ["Make music", "music:3, song:3, songs:3, beat:2, beats:2, jingle:3, soundtrack:3, background music:3, melody:2, sing"],
    podcast: ["Podcast", "podcast:3, podcasts:3, interview:.6"],
    transcribe: ["Transcribe audio", "transcribe:3, transcription:3, transcript:3, speech to text:3, audio to text:3, voice to text:3, record:1.2, recording, recordings, lecture"],
    meetings: ["Meeting notes", "meeting:3, meetings:3, zoom:2, google meet:3, teams call:2, calls:1.2, minutes:1.2, note taker:2, notetaker:2"],
    code: ["Write code", "code:2, coding:2, programming:2, programmer:2, debug:2, developer, python:2, javascript:2, function, script in:2, software"],
    app: ["Build an app", "app:1.6, apps:1.2, web app:3, mobile app:2, saas:3, build an app:3, make an app:3, mvp:3, prototype:2, tool for my:.8, dashboard, game:1.3"],
    website: ["Build a website", "website:3, websites:3, site:2, landing page:3, web page:2.5, portfolio:2, online shop:2.5, online store:2.5, web design:3, homepage:2"],
    slides: ["Presentation", "presentation:3, presentations:3, slides:3, slide deck:3, powerpoint:3, pitch deck:3, deck:2, keynote:2"],
    automate: ["Automate work", "automate:3, automation:3, automations:3, workflow:2, workflows:2, connect apps:3, integrate:2, ai agent:2, ai agents:2, agent:1.2, automatically, repetitive:2, crm"],
    local: ["Run AI yourself", "run locally:3, own computer:2, my own model:3, local model:3, local models:3, local ai:3, self host:2, llm:2, open model:2, private chatgpt:3"],
  };

  // Conditions someone can write in the sentence.
  const LIMITS = {
    free: ["Free", /\b(free|no money|without paying|no budget|zero cost|cheapest)\b/],
    work: ["Usable for paid work", /\b(commercial(ly)? use|commercially|for clients?|sell (it|them|my)|monetiz\w+|paid work)\b/],
    offline: ["Works offline", /\b(offline|without (the )?internet|private(ly)?|locally|self.?host\w*|on my own (computer|laptop|pc))\b/],
    open: ["Open source", /\bopen.?source\b/],
    phone: ["Phone app", /\b(phone|iphone|android|mobile(?! app| game)|ipad)\b/],
    easy: ["For beginners", /\b(beginner\w*|easy|simple|no.?cod(e|ing)|without (code|coding|programming)|not technical|don'?t (know how to )?code)\b/],
    api: ["Has an API", /\bapi\b/],
  };

  const STOP = new Set("a an and are as at be but by can do for from get go have how i if in into is it like made make me my need of on or please should so some something that the their them then this to tool tools use used using want wants was we what which will with would you your ai app best good help looking create build find thing things way cheap cheaper money free alternative alternatives similar instead without under month want".split(" "));

  const normal = (text) => ` ${String(text).toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9$€.'\- ]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim()} `;

  const PHRASES = Object.entries(TASKS).flatMap(([task, [, words]]) => words.split(",").map((entry) => {
    const [phrase, weight = 1] = entry.trim().split(":");
    return { task, phrase, weight: Number(weight), words: phrase.split(" ") };
  }));
  const SINGLE = [...new Set(PHRASES.filter((p) => p.words.length === 1 && p.phrase.length > 4).map((p) => p.phrase))];

  // True when one letter is missing, added, wrong or swapped with its neighbour.
  function oneTypo(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  function fixTypos(text, names) {
    const known = new Set(PHRASES.flatMap((p) => p.words));
    return ` ${text.trim().split(" ").map((word) => {
      if (word.length < 5 || known.has(word) || STOP.has(word) || names.has(word)) return word;
      return SINGLE.find((s) => oneTypo(word, s)) || word;
    }).join(" ")} `;
  }

  function readBudget(text) {
    const found = text.match(/(?:under|below|less than|max(?:imum)?|up to|budget(?: of| is)?|for)\s*[$€]?\s*(\d+(?:\.\d+)?)\s*(?:[$€]|dollars?|euros?|usd|eur|a month|per month|\/)/)
      || text.match(/(?:under|below|less than|max(?:imum)?|up to|budget(?: of| is)?)\s*[$€]?\s*(\d+(?:\.\d+)?)/)
      || text.match(/[$€]\s*(\d+(?:\.\d+)?)/);
    return found ? Number(found[1]) : null;
  }

  function understand(sentence, tools = []) {
    const plain = normal(sentence);
    const names = new Set(tools.flatMap((t) => normal(t.name).trim().split(" ")));

    const limits = {};
    for (const [key, [, pattern]] of Object.entries(LIMITS)) if (pattern.test(plain)) limits[key] = true;
    const budget = readBudget(plain);
    let text = plain;
    // These words are conditions, not tasks: a commercial is a film, but "commercial use" is not,
    // and "without code" is no wish for code.
    if (limits.work) text = text.replace(/commercial\w*/g, " ");
    for (const key of ["easy", "open"]) if (limits[key]) text = text.replace(new RegExp(LIMITS[key][1], "g"), " | ");
    text = fixTypos(text.replace(/\s+/g, " "), names);

    // "make" is a tool too, but in a sentence it is nearly always the verb.
    const named = tools.filter((t) => (t.id === "make" ? / make com /.test(text) || text.trim() === "make" : [normal(t.name).trim(), normal(t.name).trim().replace(/ ai$/, "")].some((n) => text.includes(` ${n} `))));
    const instead = named.length > 0 && /\b(alternatives?|instead of|like|similar|replace(ment)?|cheaper than|better than)\b/.test(text);

    // Longer phrases first, and each word is used once, so "remove background" does not also count as something else.
    const scores = {};
    let left = text;
    for (const p of [...PHRASES].sort((a, b) => b.words.length - a.words.length)) {
      if (!text.includes(` ${p.phrase} `)) continue;
      if (p.words.length > 1) left = left.split(` ${p.phrase} `).join(" | ");
      else if (!left.includes(` ${p.phrase} `)) continue;
      scores[p.task] = (scores[p.task] || 0) + p.weight;
    }
    // Making a voice, song or caption "for a video" is about the voice, not the video.
    const about = text.match(/ (?:for|to|in|of|from) (?:a |an |my |the |our )?(?:[a-z]+ )?(podcasts?|websites?|presentations?|apps?|meetings?|instagram|tiktok|site|shop|school|university) /);
    if (about) {
      for (const p of PHRASES) if (p.phrase === about[1] && Object.keys(scores).some((k) => k !== p.task && scores[k] >= 1.5)) scores[p.task] = (scores[p.task] || 0) - p.weight * 0.6;
    }
    // "Subtitles for my video": that video is already there, nobody has to make it.
    const aboutVideo = ["avatar", "clips", "editvideo", "subtitles", "voice", "music", "transcribe"].some((k) => scores[k] >= 1.5);
    if (scores.avatar >= 2) delete scores.video;
    if (aboutVideo && / (my|our|client|clients|existing|long|for|from|the) ([a-z]+ ){0,2}videos? /.test(text)) delete scores.video;
    // Every assistant can chat, so it only counts when nothing more exact was asked.
    if (Object.keys(scores).some((k) => k !== "chat" && scores[k] >= 1)) delete scores.chat;
    const top = Math.max(0, ...Object.values(scores));
    const tasks = Object.keys(scores).filter((k) => scores[k] >= 1.5 || scores[k] >= Math.max(0.6, top * 0.45)).sort((a, b) => scores[b] - scores[a]).slice(0, 4);
    return { tasks, limits, budget, named: named.map((t) => t.id), instead };
  }

  function fits(tool, { limits = {}, budget = null }) {
    if (limits.free && tool.free !== "yes") return false;
    if (budget !== null && tool.free !== "yes" && !(tool.price !== null && tool.price <= budget)) return false;
    // Without a free plan the paid plan is the one in use, and paid plans allow work.
    if (limits.work && tool.freeWork === false && (limits.free || (budget !== null && !(tool.price !== null && tool.price <= budget)))) return false;
    if (limits.offline && !tool.offline) return false;
    if (limits.open && !tool.sourceOpen) return false;
    if (limits.phone && !tool.on.some((p) => p === "ios" || p === "android")) return false;
    if (limits.easy && tool.level === "technical") return false;
    if (limits.api && !tool.api) return false;
    return true;
  }

  // What you would pay each month for this tool under these conditions. null = not known.
  function cost(tool, { limits = {} } = {}) {
    if (tool.free === "yes" && !(limits.work && tool.freeWork === false)) return 0;
    return tool.price;
  }

  function rank(tools, wish) {
    const { tasks = [], limits = {}, search = "" } = wish;
    if (wish.instead && wish.named && wish.named.length) {
      const old = tools.find((t) => t.id === wish.named[0]);
      return similar(tools, old.id, tools.length, 0.1).filter((t) => fits(t, wish)).map((tool) => ({ tool, score: 1, done: Object.keys(old.does).filter((k) => tool.does[k]) }));
    }
    const words = normal(search).trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w));
    if (!tasks.length && !words.length) return tools.filter((t) => fits(t, wish)).map((tool) => ({ tool, score: 0, done: [] }));
    return tools.filter((t) => fits(t, wish)).map((tool) => {
      const done = tasks.filter((k) => tool.does[k]);
      // The first task is the main one. Being good at all of them beats being best at one.
      let score = tasks.reduce((sum, k, i) => sum + (tool.does[k] || 0) * (i === 0 ? 1.5 : 1), 0);
      if (tasks.length) score += (done.length / tasks.length) * 2;
      if (limits.easy && tool.level === "easy") score += 0.6;
      const hay = normal(`${tool.name} ${tool.about} ${Object.keys(tool.does).map((k) => TASKS[k][0]).join(" ")}`);
      const hits = words.filter((w) => hay.includes(` ${w} `)).length;
      if (!tasks.length && words.length) score = hits;
      if (words.length && normal(tool.name).trim() === normal(search).trim()) score += 20;
      return { tool, score, done };
    }).filter((r) => (tasks.length || words.length ? r.score > 0 && (!tasks.length || r.done.length) : true))
      .sort((a, b) => b.score - a.score || (cost(a.tool, wish) ?? 999) - (cost(b.tool, wish) ?? 999) || (a.tool.price ?? 999) - (b.tool.price ?? 999) || a.tool.name.localeCompare(b.tool.name));
  }

  // The best way to cover every task with as few tools as possible, and at most three.
  function kit(tools, wish) {
    const { tasks, budget = null } = wish;
    if (tasks.length < 2) return null;
    const pool = [...new Set(tasks.flatMap((k) =>
      tools.filter((t) => fits(t, wish) && t.does[k] >= 2 && cost(t, wish) !== null).sort((a, b) => b.does[k] - a.does[k] || cost(a, wish) - cost(b, wish)).slice(0, 8)))];
    let best = null;
    const consider = (set) => {
      const use = tasks.map((k) => set.reduce((a, b) => ((b.does[k] || 0) > (a.does[k] || 0) ? b : a)));
      if (tasks.some((k, i) => (use[i].does[k] || 0) < 2) || new Set(use).size !== set.length) return;
      const total = set.reduce((sum, t) => sum + cost(t, wish), 0);
      if (budget !== null && total > budget) return;
      const quality = tasks.reduce((sum, k, i) => sum + use[i].does[k], 0);
      const score = quality * 2 - set.length * 1.2 - total / 12;
      if (!best || score > best.score) best = { score, total, parts: tasks.map((k, i) => ({ task: k, tool: use[i] })) };
    };
    pool.forEach((a, i) => { consider([a]); pool.slice(i + 1).forEach((b, j) => { consider([a, b]); pool.slice(i + j + 2).forEach((c) => consider([a, b, c])); }); });
    return best;
  }

  function similar(tools, id, count = 3, least = 0.35) {
    const base = tools.find((t) => t.id === id);
    const size = (t) => Math.sqrt(Object.values(t.does).reduce((s, n) => s + n * n, 0));
    return tools.filter((t) => t.id !== id).map((tool) => ({
      tool, score: Object.keys(base.does).reduce((s, k) => s + base.does[k] * (tool.does[k] || 0), 0) / (size(base) * size(tool)),
    })).filter((r) => r.score > least).sort((a, b) => b.score - a.score).slice(0, count).map((r) => r.tool);
  }

  // When nothing fits: which single condition is in the way?
  function loosen(tools, wish) {
    const ways = Object.keys(wish.limits || {}).filter((k) => wish.limits[k]).map((k) => ({ drop: k, wish: { ...wish, limits: { ...wish.limits, [k]: false } } }));
    if (wish.budget != null) ways.push({ drop: "budget", wish: { ...wish, budget: null } });
    return ways.map(({ drop, wish: w }) => ({ drop, count: rank(tools, w).length })).filter((w) => w.count).sort((a, b) => b.count - a.count);
  }

  return { TASKS, LIMITS, understand, fits, cost, rank, kit, similar, loosen };
})();

if (typeof module !== "undefined") module.exports = Match;
