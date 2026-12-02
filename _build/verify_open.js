// Checks after the Nov 26 2026 sync: the four review editions are open (no gate), agree on the
// headline figures, and link to each other. Reads the built ./index.html files from disk, or the
// live site with --live. Stills go to _build/verify_out/ (gitignored).
// Usage: node _build/verify_open.js [--live]
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core");
const path = require("path");
const fs = require("fs");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "_build", "verify_out");
fs.mkdirSync(out, { recursive: true });
const live = process.argv.includes("--live");
const url = (d) => (live ? `https://garymu.com/${d}/?v=${Date.now()}` : "file://" + path.join(root, d, "index.html"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log((cond ? "PASS " : "FAIL ") + name + (extra ? "  [" + extra + "]" : "")); };

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  const errs = [];
  const open = async (d, w, h, query = "") => {
    const p = await b.newPage();
    p.on("pageerror", (e) => errs.push(d + ": " + e.message));
    await p.setViewport({ width: w, height: h });
    await p.goto(url(d) + (query ? (live ? "&" : "?") + query : ""), { waitUntil: "networkidle0" });
    await p.evaluate(() => document.fonts.ready);
    return p;
  };
  const text = (p) => p.evaluate(() => document.body.innerText);
  const gate = (p) => p.evaluate(() => !!document.querySelector("#pw") || /Enter the passphrase/.test(document.body.innerText));

  // ---- main site ----
  let p = await open("review-2026", 1280, 800);
  ok("main: no passphrase gate", !(await gate(p)));
  let t = await text(p);
  ok("main: hero says eight evaluators shipped or upgraded", /Eight evaluators shipped or upgraded\./.test(t));
  ok("main: no 'Four literacy evaluators' headline left", !/Four literacy evaluators\./.test(t));
  ok("main: links to REVIEW.md", (await p.$$eval('a[href="../review-2026-md/"]', (a) => a.length)) >= 2);
  ok("main: the at-a-glance bullets are in the first person (no 'Gary', 'his' or leave)", await p.evaluate(() => { const t = [...document.querySelectorAll("#glance-list li")].map((l) => l.textContent).join(" "); return /the team chose my bottom-up design/.test(t) && !/\bGary\b|\bhis\b|\bhe\b|on leave/.test(t); }));
  await p.screenshot({ path: path.join(out, "open-main-hero.png") });
  await p.evaluate(() => document.querySelector("#numbers").scrollIntoView()); await wait(1800);
  const tile = await p.evaluate(() => document.querySelector("#bento").innerText.replace(/\s+/g, " "));
  ok("main: numbers tile reads 8 evaluators shipped or upgraded", /\b8\b.*evaluators shipped or upgraded/.test(tile), tile.slice(0, 90));
  ok("main: 885 verdicts per model", /885.*verdicts benchmarked per model/.test(tile));
  await p.screenshot({ path: path.join(out, "open-main-numbers.png") });
  await p.evaluate(() => document.querySelector("section#goals").scrollIntoView()); await wait(1500);
  const g1 = await p.evaluate(() => document.querySelector(".goal")?.textContent.replace(/\s+/g, " ") || "");
  ok("main: goal 1 shows 'delivered 8 shipped or upgraded'", /delivered\s*8 shipped or upgraded/i.test(g1), g1.slice(0, 140));
  await p.evaluate(() => window.scrollBy(0, 260)); await wait(600);
  await p.screenshot({ path: path.join(out, "open-main-goals.png") });
  // deep dive A lives in a <template> and opens in a sheet from an era's button
  const dive = await p.evaluate(() => document.querySelector("#tpl-a").content.textContent.replace(/\s+/g, " "));
  ok("main: deep dive A says every one improved significantly from baseline", /The baseline\s*Every one improved significantly from baseline\./.test(dive));
  const allText = await p.evaluate(() => document.body.textContent + [...document.querySelectorAll("template")].map((x) => x.content.textContent).join(" "));
  ok("main: no 'missed first' left on the page or in its sheets", !/missed first/i.test(allText));
  ok("main: model update wording (88 experiments, first public engagement), old wording gone", /A model update, led across teams\./.test(allText) && /Rigorous regression testing across 88 experiments/.test(allText) && /In our first public engagement, CommonLit's CTO sent a fix/.test(allText) && !/model swap|88 model settings|and I said so/i.test(allText));
  ok("main: Math Visual deep dive says the result supported a second provider", /which supported expanding our model offering to a second provider/.test(allText));
  const opened = await p.evaluate(() => { for (const e of document.querySelectorAll(".era")) { e.click(); const d = document.querySelector('button[data-sheet="a"]'); if (d) { d.click(); return true; } } return false; });
  await wait(900);
  if (opened) { await p.evaluate(() => document.querySelector('#sheet-body .step[data-step="1"]').scrollIntoView({ block: "center" })); await wait(1600); }
  await p.screenshot({ path: path.join(out, "open-main-diveA.png") });
  ok("main: deep dive A opens and its chart reads 'v0.1: the baseline' on that step", opened && /v0\.1: the baseline/.test(await p.evaluate(() => document.querySelector("#canvas-a .ctitle")?.textContent || "")));
  await p.close();

  // ---- reels ----
  p = await open("review-2026-reels", 430, 860);
  ok("reels: no passphrase gate", !(await gate(p)));
  t = await p.evaluate(() => [...document.querySelectorAll("#cards .card")].map((c) => c.textContent.replace(/\s+/g, " ")).join("\n"));
  ok("reels: cover says eight evaluators shipped or upgraded", /Eight evaluators shipped or upgraded\./.test(t));
  ok("reels: top track says delivered 8 (4 new, 4 upgraded)", /Target 2 to 3\.\s*Delivered 8\./.test(t) && /4 new, 4 upgraded/.test(t));
  ok("reels: nothing left saying 'Delivered 4' or 'Four literacy evaluators'", !/Delivered 4\.|Four literacy evaluators/.test(t));
  ok("reels: top track says improved significantly from baseline, not 'missed first'", /Each new one improved significantly from baseline/.test(t) && !/missed first/i.test(t));
  ok("reels: Math Visual card says rigor and an expanded model offering, not 'Honest numbers'", /Raised the rigor of Math Visual/.test(t) && /The experiment expanded our model offering to a second provider\./.test(t) && !/Honest numbers|and I said so/i.test(t));
  ok("reels: last card links to REVIEW.md", (await p.$$eval('#cards a[href="../review-2026-md/"]', (a) => a.length)) === 1);
  ok("reels: last card says the full six are in REVIEW.md and in the doc, not 'the main site'", /the full six, with evidence, are in REVIEW\.md and in the doc/.test(t) && !/main site/i.test(t));
  ok("reels: no link to the full site", await p.evaluate(() => ![...document.querySelectorAll("a[href]")].some((x) => /review-2026\/?$/.test(x.getAttribute("href")) || /full site/i.test(x.textContent + " " + (x.getAttribute("aria-label") || "") + " " + (x.title || "")))));
  const n = await p.$$eval("#cards .card", (c) => c.length);
  await p.keyboard.press("p");
  for (let i = 0; i < n; i++) {
    const tx = await p.evaluate(() => document.querySelector("#cards .card.active").textContent);
    if (i === 0) await p.screenshot({ path: path.join(out, "open-reels-cover.png") });
    if (/Top track/.test(tx)) {
      await wait(700); await p.screenshot({ path: path.join(out, "open-reels-toptrack.png") });
      ok("reels: top track card fits without overflow", await p.evaluate(() => { const c = document.querySelector("#cards .card.active"); return c.scrollHeight <= c.clientHeight + 2; }));
    }
    if (/Raised the rigor of Math Visual/.test(tx)) {
      await wait(700); await p.screenshot({ path: path.join(out, "open-reels-mathvisual.png") });
      ok("reels: Math Visual card fits without overflow", await p.evaluate(() => { const c = document.querySelector("#cards .card.active"); return c.scrollHeight <= c.clientHeight + 2; }));
    }
    if (i === n - 1) { await wait(700); await p.screenshot({ path: path.join(out, "open-reels-last.png") }); }
    await p.keyboard.press("ArrowRight"); await wait(120);
  }
  const lastFits = await p.evaluate(() => { const c = document.querySelector("#cards .card.active"); return c.scrollHeight <= c.clientHeight + 2; });
  ok("reels: last card fits without overflow", lastFits);
  await p.close();

  // ---- trailer ----
  p = await open("review-2026-trailer", 1280, 720);
  ok("trailer: no passphrase gate", !(await gate(p)));
  t = await p.evaluate(() => document.querySelector("#stage").textContent.replace(/\s+/g, " "));
  const counts = await p.$$eval(".count", (c) => c.map((x) => x.dataset.to));
  ok("trailer: counts are 8, 1800, 885, 119, 96.5, 95.7, 88", counts.join() === "8,1800,885,119,96.5,95.7,88", counts.join());
  ok("trailer: no 1,770 in the text or the count targets", !/1,?770/.test(t) && !counts.includes("1770"));
  ok("trailer: says verdicts benchmarked per model", /verdicts benchmarked per model/.test(t));
  ok("trailer: has the model update scene and OASIS in Claude", /led a model update across teams/i.test(t) && /OASIS in Claude/.test(t) && /No significant impact on accuracy\./.test(t));
  ok("trailer: Math Visual frame says rigor and an expanded model offering", /Raised the rigor of Math Visual/.test(t) && /Experiments that expanded our model offering\./.test(t) && /Within a point of each other on 295 real math figures\./.test(t) && !/And I said so|numbers honest|P0 fix/i.test(t));
  ok("trailer: 88 frame says experiments to update safely and the first public engagement", /88\s*experiments to update Vocabulary and Sentence Structure safely/.test(t.replace(/\b0\s*experiments/, "88 experiments")) && /First public engagement: a fix from CommonLit's CTO, validated\./.test(t) && !/model swap|model settings|brought to one decision/i.test(t));
  ok("trailer: scene 3 says every one improved significantly from baseline, not 'missed first'", /Every one improved significantly from baseline\./.test(t) && /How\? I went back to the experts\./.test(t) && !/missed first/i.test(t));
  ok("trailer: end card sends people to REVIEW.md (garymu.com/review-2026-md)", await p.evaluate(() => { const s = [...document.querySelectorAll(".scene")].pop(), a = s.querySelector(".lede a"); return /The full story: garymu\.com\/review-2026-md$/.test(s.querySelector(".lede").textContent.trim()) && !!a && a.getAttribute("href") === "../review-2026-md/"; }));
  ok("trailer: nine scenes that tile 0 to 31 s with no gap", await p.evaluate(() => { const s = [...document.querySelectorAll(".scene")].map((e) => [+e.dataset.in, +e.dataset.out]); return s.length === 9 && s[0][0] === 0 && s[8][1] === 31 && s.every((x, i) => !i || x[0] === s[i - 1][1]); }));
  ok("trailer: still exactly 30 s", (await p.evaluate(() => window.__duration)) === 30000);
  // the player: pause, scrubber, REVIEW.md still linked (the full set of player checks is _build/trailer_player.js)
  ok("trailer: under the end card there is only Replay and REVIEW.md, and no link to any other site", await p.evaluate(() => { const c = [...document.querySelectorAll("#controls > *")].map((x) => x.tagName + ":" + (x.getAttribute("href") || x.id)); const links = [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")))]; return c.join() === "BUTTON:replay,A:../review-2026-md/" && links.join() === "../review-2026-md/"; }));
  const now = () => p.evaluate(() => window.__time()), pstate = () => p.evaluate(() => document.querySelector("#pp").dataset.state);
  await p.evaluate(() => window.__seek(4000));                       // start from a known, held frame
  await p.mouse.move(640, 300); await p.mouse.move(650, 310); await wait(300);
  const pb = await p.evaluate(() => { const r = document.querySelector("#pp").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.click(pb[0], pb[1]); await wait(600);
  const ran = (await pstate()) === "playing" && (await now()) > 4300;
  await p.mouse.click(pb[0], pb[1]); await wait(150);
  const held = await now(); await wait(600);
  ok("trailer: the button plays and pauses the film (the clock runs, then holds)", ran && (await pstate()) === "paused" && (await now()) === held, `held at ${Math.round(held)}`);
  const sk = await p.evaluate(() => { const r = document.querySelector("#seek").getBoundingClientRect(); return [r.x, r.width, r.y + r.height / 2]; });
  await p.mouse.move(sk[0] + sk[1] * 0.1, sk[2]); await p.mouse.down(); await p.mouse.move(sk[0] + sk[1] * 0.5, sk[2], { steps: 6 }); await p.mouse.up(); await wait(200);
  ok("trailer: dragging the scrubber to the middle shows 0:15 and that scene", Math.abs((await now()) - 15000) < 150 && (await p.evaluate(() => document.querySelector("#time").textContent === "0:15 / 0:30" && document.querySelectorAll(".scene")[3].style.opacity === "1" && getComputedStyle(document.querySelectorAll(".scene")[3].querySelectorAll(".swap h2")[1]).opacity === "1")), `t=${Math.round(await now())}`);
  await p.screenshot({ path: path.join(out, "open-trailer-player.png") });
  await p.close();
  p = await open("review-2026-trailer", 1280, 720, "capture");
  ok("trailer: the player is left out of the video capture", await p.evaluate(() => getComputedStyle(document.querySelector("#player")).display === "none"));
  await p.close();

  // ---- REVIEW.md ----
  p = await open("review-2026-md", 1440, 900);
  ok("REVIEW.md: no passphrase gate", !(await gate(p)));
  ok("REVIEW.md: twelve rooms", (await p.$$eval("#stage .room", (r) => r.length)) === 12);
  const rd = await p.evaluate(() => document.querySelector("#read").textContent.replace(/\s+/g, " "));
  ok("REVIEW.md: 8 evaluators shipped or upgraded, 885 per model", /8 evaluators shipped or upgraded\./.test(rd) && /885 verdicts benchmarked per model/.test(rd));
  ok("REVIEW.md: chapter 1 says every one improved significantly from baseline", /Every one improved significantly from baseline/.test(rd) && !/underperformed/i.test(rd));
  const sw = await p.evaluate(() => document.querySelector(".r-swap").textContent.replace(/\s+/g, " "));
  ok("REVIEW.md: Trust card says approved", /reviewed and approved the update/.test(sw));
  ok("REVIEW.md: chapter 6 says model update, 88 experiments and the first public engagement", /A model update, led across teams\./.test(sw) && /across 88 experiments/.test(sw) && /In our first public engagement, CommonLit's CTO sent a fix/.test(sw) && /6\. lead the model update across teams/.test(rd) && /across 88 experiments found no significant impact/.test(rd) && /In our first public engagement, CommonLit's CTO/.test(rd));
  ok("REVIEW.md: no 'model swap' or '88 model settings' left", !/model swap|88 model settings/i.test(rd + sw + (await p.evaluate(() => document.querySelector("#stage").textContent))));
  ok("REVIEW.md: closing page and plain text list the three 2027 growth areas", await p.evaluate((rd) => { const want = ["how I want to grow in 2027", "grow from tool builder to build partner", "lead the standard for testing and approving model changes", "help the team make AI-native its default way of building"], st = document.querySelector("#stage").textContent; return want.every((w) => st.includes(w) && rd.includes(w)) && !/doing more of in 2027/.test(st + rd); }, rd));
  ok("REVIEW.md: the tl;dr sheet and plain text open with the one-paragraph summary, above the six bullets", await p.evaluate(() => { const s = window.REVIEW.glanceSummary, a = document.querySelector("#tldr .sheet .sum + ul"), b = document.querySelector("#read .sum + ul.gl"); return /^In 2026 I standardized how the team builds evaluators/.test(s) && !!a && !!b && a.previousElementSibling.textContent === s && b.previousElementSibling.textContent === s && a.children.length === 6; }));
  ok("REVIEW.md: the six tl;dr bullets are in the first person (no 'Gary', 'his' or leave)", await p.evaluate(() => { const t = [...document.querySelectorAll("#tldr li")].map((l) => l.textContent).join(" "); return /the team chose my bottom-up design/.test(t) && /the team shipped the rest of the complete QTC on the same playbook\./.test(t) && !/\bGary\b|\bhis\b|\bhe\b|on leave/.test(t); }));
  ok("REVIEW.md: no link to the full site", await p.evaluate(() => ![...document.querySelectorAll("a[href]")].some((x) => /review-2026\/?$/.test(x.getAttribute("href")) || /full site/i.test(x.textContent))));
  await p.close();

  ok("no page errors", errs.length === 0, errs.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
