// Checks the analytics on the four review pages: which events reach the data layer, with which names,
// and when Google Tag Manager is (and is not) loaded. No hit is ever sent: requests to Tag Manager are
// caught and dropped.
// Usage: node _build/verify_track.js            the built ./index.html files, served under their real URLs
//        node _build/verify_track.js --live     the live pages
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core");
const path = require("path"), fs = require("fs");
const root = path.join(__dirname, ".."), live = process.argv.includes("--live");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? "  [" + extra + "]" : ""}`); };

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });

  // Opens an edition at its real URL. Local runs answer that URL from the built file. `human` hides the
  // automation flag so the page behaves as it does for a visitor; Tag Manager requests are recorded and dropped.
  async function open(dir, { human = false, query = "", w = 1280, h = 800 } = {}) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h });
    const gtm = [];
    await p.setRequestInterception(true);
    const url = `https://garymu.com/${dir}/`;
    p.on("request", (r) => {
      const u = r.url();
      if (/googletagmanager\.com|google-analytics\.com|doubleclick\.net/.test(u)) { gtm.push(u); return r.abort(); }
      if (!live && u.split("?")[0] === url) return r.respond({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(root, dir, "index.html")) });
      r.continue();
    });
    if (human) await p.evaluateOnNewDocument(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto(url + (live ? `?v=${Date.now()}${query ? "&" + query : ""}` : query ? "?" + query : ""), { waitUntil: "domcontentloaded" });
    await wait(600);
    return { p, gtm, errs };
  }
  const events = (p, name) => p.evaluate((n) => (window.dataLayer || []).filter((e) => e && e.event === n), name);

  // ---- when Tag Manager loads ----
  for (const dir of ["review-2026", "review-2026-md", "review-2026-reels", "review-2026-trailer"]) {
    let o = await open(dir, { human: true });
    ok(`${dir}: a visitor's browser loads the site's Tag Manager container`, o.gtm.some((u) => /gtm\.js\?id=GTM-TNMXBFM$/.test(u)) && (await o.p.evaluate(() => window.dataLayer[0] && window.dataLayer.some((e) => e.event === "gtm.js"))), o.gtm[0]);
    ok(`${dir}: no page errors`, o.errs.length === 0, o.errs[0]);
    await o.p.close();
    o = await open(dir);
    ok(`${dir}: an automated browser does not load Tag Manager`, o.gtm.length === 0 && (await o.p.evaluate(() => window.reviewTrack.quiet === true)));
    await o.p.close();
  }
  let o = await open("review-2026-md", { human: true, query: "shot" });
  ok("REVIEW.md: ?shot does not load Tag Manager", o.gtm.length === 0); await o.p.close();
  o = await open("review-2026-trailer", { human: true, query: "capture" });
  ok("trailer: ?capture (the video capture) does not load Tag Manager", o.gtm.length === 0); await o.p.close();

  // ---- REVIEW.md: rooms and buttons ----
  o = await open("review-2026-md"); let p = o.p;
  await wait(900);
  const starts = await p.evaluate(() => [...document.querySelectorAll("#index .card")].length);
  ok("REVIEW.md: the opening room is counted after a second", JSON.stringify((await events(p, "room_view")).map((e) => [e.room_name, e.room_number, e.edition])) === JSON.stringify([["Opening", 1, "REVIEW.md"]]));
  // pass through room 2 quickly: must not count
  await p.evaluate(() => scrollTo(0, 9 * 300)); await wait(250);
  for (let i = 2; i < starts; i++) {      // then use the index to visit rooms 3 to 12 and stay
    await p.evaluate((i) => { document.querySelector("#btn-index").click(); document.querySelectorAll("#index .card")[i].click(); }, i);
    await wait(1300);
  }
  const rv = await events(p, "room_view");
  const want = ["Opening", "The actual job", "Chapter 1: build the ruler first", "Chapter 2: write the playbook, then others scaled it", "Chapter 3: prototype as proposal", "Chapter 4: make it run without me", "Chapter 5: elevate the rigor of evaluator building", "Chapter 6: lead the model update across teams", "Chapter 7: make it AI-native", "Chapter 8: ship through other people", "Closing: what comes next, and the rating"];
  ok("REVIEW.md: each room stayed in is counted once, by name, and a room passed in under a second is not", JSON.stringify(rv.map((e) => e.room_name)) === JSON.stringify(want), rv.map((e) => e.room_name).join(" | "));
  ok("REVIEW.md: room numbers follow the page order", JSON.stringify(rv.map((e) => e.room_number)) === JSON.stringify([1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
  await p.evaluate(() => { document.querySelector("#btn-index").click(); document.querySelectorAll("#index .card")[4].click(); }); await wait(1300);
  ok("REVIEW.md: going back to a room does not count it twice", (await events(p, "room_view")).length === 11);
  await p.evaluate(() => { document.querySelector("#btn-index").click(); document.querySelectorAll("#index .card")[11].click(); }); await wait(1300);
  await p.evaluate(() => document.querySelector('.r-outro [data-do="preview"]').click()); await wait(200);
  await p.evaluate(() => document.querySelector('#tldr [data-do="copy"]').click());
  await p.evaluate(() => document.querySelector('#tldr [data-do="close-tldr"]').click());
  await p.evaluate(() => document.querySelector('.r-outro [data-do="read"]').click()); await wait(200);
  await p.evaluate(() => document.querySelector('#read [data-copy="2"]').click());
  await p.evaluate(() => document.querySelector("#btn-watch").click());
  const bc = (await events(p, "button_click")).map((e) => e.button_name);
  const need = ["Index", "Index: The actual job", "Index: Chapter 3: prototype as proposal", "Index: Closing: what comes next, and the rating", "Preview & copy my impact tl;dr", "Copy my impact tl;dr", "Close", "Read it as plain text", "Copy this bullet: Solved problems by shipping prototypes, not proposals.", "Watch"];
  ok("REVIEW.md: button clicks carry readable names", need.every((n) => bc.includes(n)), need.filter((n) => !bc.includes(n)).join(" | ") || [...new Set(bc)].join(" | "));
  const last = (await events(p, "button_click")).find((e) => e.button_name === "Preview & copy my impact tl;dr");
  ok("REVIEW.md: a click says which edition and room it happened in", last && last.edition === "REVIEW.md" && last.room_name === "Closing: what comes next, and the rating", last && last.room_name);
  ok("REVIEW.md: a click carries the room number, and a room view clears the button name", last.room_number === 12 && (await p.evaluate(() => window.dataLayer.filter((e) => e && e.event === "room_view").every((e) => "button_name" in e && e.button_name === undefined))));
  ok("REVIEW.md: no symbols or arrows in any name", [...bc, ...rv.map((e) => e.room_name)].every((n) => !/[↗↻=|❚▶✕]/.test(n) && n === n.trim() && n.length > 0));
  ok("REVIEW.md: no page errors", o.errs.length === 0, o.errs[0]);
  await p.close();

  // ---- Story: cards and buttons ----
  o = await open("review-2026-reels", { w: 430, h: 860 }); p = o.p;
  await wait(900);
  const n = await p.$$eval("#cards .card", (c) => c.length);
  for (let i = 1; i < n; i++) { await p.keyboard.press("ArrowRight"); await wait(i === 1 ? 250 : 1250); }   // card 2 is skipped fast
  const cv = await events(p, "room_view");
  ok("Story: each card stayed on is counted once, by name; a skipped card is not", cv.length === n - 1 && cv[0].room_name === "Card 1: Cover" && cv[0].edition === "Story" && !cv.some((e) => e.room_number === 2) && cv[cv.length - 1].room_name === `Card ${n}: 2026 at-a-glance summary`, cv.map((e) => e.room_name).join(" | "));
  await p.evaluate(() => document.querySelector("#pause").click());
  await p.evaluate(() => document.querySelector('#cards .card.active a[href="../review-2026-md/"]').addEventListener("click", (e) => e.preventDefault()));
  await p.evaluate(() => document.querySelector('#cards .card.active a[href="../review-2026-md/"]').click());
  await p.evaluate(() => document.querySelector("#replay").click());
  const sb = (await events(p, "button_click")).map((e) => e.button_name);
  ok("Story: button clicks carry readable names", ["REVIEW.md", "Replay"].every((x) => sb.includes(x)) && sb.some((x) => /^(Pause|Play)/.test(x)), sb.join(" | "));
  ok("Story: no page errors", o.errs.length === 0, o.errs[0]);
  await p.close();

  // ---- trailer: scenes and buttons ----
  o = await open("review-2026-trailer"); p = o.p;
  await wait(1200);
  await p.evaluate(() => window.__seek(3500)); await wait(1200);
  await p.evaluate(() => window.__seek(8000)); await wait(200);        // passed quickly
  await p.evaluate(() => window.__seek(29000)); await wait(1200);
  const tv = (await events(p, "room_view")).map((e) => `${e.room_number}:${e.room_name}`);
  ok("trailer: scenes stayed on are counted by name; a scene passed quickly is not", JSON.stringify(tv) === JSON.stringify(["1:Scene 1: Opening", "2:Scene 2: The headline", "9:Scene 9: Self-rating"]), tv.join(" | "));
  await p.evaluate(() => document.querySelector("#pp").click());
  await p.evaluate(() => document.querySelector("#replay").click());
  const tb = (await events(p, "button_click")).map((e) => e.button_name);
  ok("trailer: button clicks carry readable names", tb.includes("Replay") && tb.some((x) => /^(Pause|Play|Replay)/.test(x)) && tb.length === 2, tb.join(" | "));
  ok("trailer: no page errors", o.errs.length === 0, o.errs[0]);
  await p.close();

  // ---- full site: sections and buttons ----
  o = await open("review-2026"); p = o.p;
  await wait(1200);
  await p.evaluate(() => document.querySelector("#goals").scrollIntoView({ block: "center" })); await wait(2500);   // the page scrolls smoothly
  await p.evaluate(() => document.querySelector("#next").scrollIntoView({ block: "start" })); await wait(2500);
  const fv = (await events(p, "room_view")).map((e) => e.room_name);
  ok("full site: sections stayed on are counted by name", fv[0] === "Opening" && fv.includes("03 · The scorecard") && fv.some((x) => /^05 · Your work persona/.test(x)), fv.join(" | "));
  await p.evaluate(() => document.querySelector("#copy-glance").click());
  const fb = (await events(p, "button_click")).map((e) => e.button_name);
  ok("full site: button clicks carry readable names", fb.includes("Copy the six bullets"), fb.join(" | "));
  ok("full site: no page errors", o.errs.length === 0, o.errs[0]);
  await p.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
