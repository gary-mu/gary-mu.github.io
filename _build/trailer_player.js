// Player checks for the 30-second trailer: pause, scrubber, keys, layout at three sizes, and that the
// capture build never shows the player. Reads review-2026-trailer/dist/index.html (run build.py first),
// or ./index.html with --built, or the live page with --live. Stills go to _build/verify_out/ (gitignored).
// Usage: node _build/trailer_player.js [--built | --live]
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core");
const path = require("path");
const fs = require("fs");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "_build", "verify_out");
fs.mkdirSync(out, { recursive: true });
const live = process.argv.includes("--live"), built = process.argv.includes("--built");
const base = live ? `https://garymu.com/review-2026-trailer/?v=${Date.now()}` : "file://" + path.join(root, "review-2026-trailer", built ? "" : "dist", "index.html");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log((cond ? "PASS " : "FAIL ") + name + (extra !== "" ? "  [" + extra + "]" : "")); };

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  const errs = [];
  const open = async (w, h, extra = "", touch = false) => {
    const p = await b.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.setViewport({ width: w, height: h, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
    await p.goto(base + (extra ? (live ? "&" : "?") + extra : ""), { waitUntil: "networkidle0" });
    await p.evaluate(() => document.fonts.ready);
    return p;
  };
  const T = (p) => p.evaluate(() => window.__time());
  const state = (p) => p.evaluate(() => document.querySelector("#pp").dataset.state);
  const shown = (p) => p.evaluate(() => { const s = getComputedStyle(document.querySelector("#player")); return s.opacity === "1" && s.pointerEvents === "auto"; });
  const box = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }, sel);
  const op = (p, sel) => p.evaluate((s) => +getComputedStyle(document.querySelector(s)).opacity, sel);

  // ---- desktop ----
  let p = await open(1280, 720);
  ok("player: a pause button and a scrubber are on the page", await p.evaluate(() => !!document.querySelector("#pp") && document.querySelector("#seek").getAttribute("role") === "slider"));
  ok("player: it plays by itself on load and shows the player for the first moments", (await state(p)) === "playing" && (await shown(p)));
  await p.screenshot({ path: path.join(out, "player-desktop-start.png") });
  await wait(3200);
  const t0 = await T(p);
  ok("player: fades out while the film plays, thin progress line comes back", !(await shown(p)) && (await op(p, ".progress")) === 1, "t=" + Math.round(t0));
  await p.mouse.move(640, 300); await p.mouse.move(650, 320); await wait(350);
  ok("player: moving the pointer brings it back", await shown(p));

  // pause and resume with the button
  let pb = await box(p, "#pp");
  await p.mouse.click(pb.cx, pb.cy); await wait(120);
  const t1 = await T(p); await wait(700); const t2 = await T(p);
  ok("player: the button pauses the film (clock holds)", (await state(p)) === "paused" && t1 === t2 && t1 > 0, `${Math.round(t1)} -> ${Math.round(t2)}`);
  await wait(3000);
  ok("player: stays visible while paused", await shown(p));
  await p.screenshot({ path: path.join(out, "player-desktop-paused.png") });

  // scrub while paused: exact frames, forward and back
  const sb = await box(p, "#seek");
  const dragTo = async (f, from) => { await p.mouse.move(sb.x + sb.w * (from ?? 0.02), sb.cy); await p.mouse.down(); await p.mouse.move(sb.x + sb.w * f, sb.cy, { steps: 8 }); await p.mouse.up(); await wait(150); };
  await dragTo(0.5);
  let t = await T(p);
  const s3 = await p.evaluate(() => { const sc = document.querySelectorAll(".scene")[3], h = sc.querySelectorAll(".swap h2"); return { scene: +sc.style.opacity, first: +getComputedStyle(h[0]).opacity, second: +getComputedStyle(h[1]).opacity, bar: document.querySelector(".ev .b.v2").getBoundingClientRect().height }; });
  ok("player: dragging the scrubber to the middle shows 0:15 (scene 3, second headline, bars grown)", Math.abs(t - 15000) < 150 && s3.scene === 1 && s3.first === 0 && s3.second === 1 && s3.bar > 20 && (await state(p)) === "paused", `t=${Math.round(t)} ${JSON.stringify(s3)}`);
  ok("player: time reads 0:15 / 0:30", (await p.evaluate(() => document.querySelector("#time").textContent)) === "0:15 / 0:30");
  await p.screenshot({ path: path.join(out, "player-desktop-scrub15.png") });
  await dragTo(0.22, 0.5);
  t = await T(p);
  const s1 = await p.evaluate(() => ({ scene: +document.querySelectorAll(".scene")[1].style.opacity, n: [...document.querySelectorAll(".scene")[1].querySelectorAll(".count")].map((c) => c.textContent).join(), stat: +getComputedStyle(document.querySelectorAll(".stat")[2]).opacity, later: +document.querySelectorAll(".scene")[3].style.opacity }));
  ok("player: dragging back shows the earlier scene again (counts 8, 1,800, 885, 119)", Math.abs(t - 6600) < 150 && s1.scene === 1 && s1.n === "8,1,800,885,119" && s1.stat === 1 && s1.later === 0, `t=${Math.round(t)} ${JSON.stringify(s1)}`);
  await p.screenshot({ path: path.join(out, "player-desktop-scrubback.png") });

  // play again from there: nothing already on screen rewinds
  await p.mouse.click(pb.cx, pb.cy); await wait(900);
  const t3 = await T(p);
  const after = await p.evaluate(() => ({ stat: +getComputedStyle(document.querySelectorAll(".stat")[0]).opacity, big: +getComputedStyle(document.querySelector("h2.big")).opacity, kick: +getComputedStyle(document.querySelectorAll(".scene")[1].querySelector(".kicker")).opacity }));
  ok("player: play continues from the scrubbed spot and what was on screen stays", (await state(p)) === "playing" && t3 > 7200 && t3 < 8200 && after.stat === 1 && after.big === 1 && after.kick === 1, `t=${Math.round(t3)} ${JSON.stringify(after)}`);

  // scrub while playing: it keeps playing after the drop
  await dragTo(0.6, 0.25); await wait(600);
  t = await T(p);
  ok("player: scrubbing while it plays keeps it playing after you let go", (await state(p)) === "playing" && t > 18300 && t < 19600, "t=" + Math.round(t));
  const chips = await p.evaluate(() => [...document.querySelectorAll(".chip")].map((c) => +getComputedStyle(c).opacity).join());
  ok("player: the scene it lands in is fully drawn (six tool chips)", chips === "1,1,1,1,1,1", chips);

  // keys
  await p.keyboard.press("Space"); await wait(120);
  const k1 = await T(p); await wait(500);
  ok("player: Space pauses", (await state(p)) === "paused" && (await T(p)) === k1);
  await p.keyboard.press("ArrowLeft"); await wait(80);
  ok("player: Left arrow steps back 2 s", Math.abs((await T(p)) - (k1 - 2000)) < 5, `${Math.round(k1)} -> ${Math.round(await T(p))}`);
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await wait(80);
  ok("player: Right arrow steps forward 2 s", Math.abs((await T(p)) - (k1 + 2000)) < 5);
  await p.keyboard.press("Space"); await wait(500);
  ok("player: Space plays again", (await state(p)) === "playing" && (await T(p)) > k1 + 2300);

  // clicking the film itself
  await p.mouse.click(640, 200); await wait(120);
  ok("player: clicking the film pauses it", (await state(p)) === "paused");
  await p.mouse.click(640, 200); await wait(300);
  ok("player: clicking it again plays", (await state(p)) === "playing");

  // the end: card, buttons, replay
  await p.keyboard.press("End"); await wait(700);
  const end = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const c = document.querySelector("#controls");
    return { t: window.__time(), st: document.querySelector("#pp").dataset.state, show: c.classList.contains("show"), md: !!c.querySelector('a[href="../review-2026-md/"]'), card: document.querySelector(".scene:last-of-type .lede a")?.getAttribute("href"),
      ledeB: r(".scene:last-of-type .lede").bottom, cT: r("#controls").top, cB: r("#controls").bottom, ppT: r("#pp").top }; });
  ok("player: at the end the button turns into Replay and the end buttons show", end.t === 30000 && end.st === "ended" && end.show);
  ok("player: REVIEW.md links are still there (end card and end buttons)", end.md && end.card === "../review-2026-md/");
  ok("player: end card text, end buttons and player do not overlap (desktop)", end.ledeB < end.cT && end.cB <= end.ppT, JSON.stringify(end));
  await p.screenshot({ path: path.join(out, "player-desktop-end.png") });
  const hit = await p.evaluate(() => [...document.querySelectorAll("#controls a, #controls button")].every((el) => { const r = el.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.bottom - 2); return h === el || el.contains(h); }));
  ok("player: every end button takes a click right down to its bottom edge", hit);
  await dragTo(0.8, 1); await wait(500);
  t = await T(p);
  ok("player: scrubbing back from the end plays on from there", (await state(p)) === "playing" && t > 24000 && t < 25200 && !(await p.evaluate(() => document.querySelector("#controls").classList.contains("show"))), "t=" + Math.round(t));
  await p.keyboard.press("End"); await wait(200);
  pb = await box(p, "#pp"); await p.mouse.click(pb.cx, pb.cy); await wait(600);
  t = await T(p);
  ok("player: Replay starts over from 0:00", (await state(p)) === "playing" && t > 300 && t < 1200 && (await op(p, ".scene h1")) > 0, "t=" + Math.round(t));
  await p.close();

  // ---- the film still ends by itself ----
  p = await open(1280, 720);
  await p.evaluate(() => window.__seek(28600)); await p.mouse.move(600, 300);
  const pb2 = await box(p, "#pp"); await p.mouse.click(pb2.cx, pb2.cy); await wait(2000);
  ok("player: playing through to the end stops at 0:30 with Replay", (await T(p)) === 30000 && (await state(p)) === "ended" && (await shown(p)) && (await p.evaluate(() => document.querySelector("#time").textContent)) === "0:30 / 0:30");
  await p.close();

  // ---- phones ----
  for (const [label, w, h] of [["phone-portrait", 390, 844], ["phone-landscape", 844, 390]]) {
    p = await open(w, h, "", true);
    await wait(400);
    const st = await box(p, "#stage");
    await p.touchscreen.tap(st.cx, st.y + st.h * 0.3); await wait(200);
    const tp = await T(p);
    ok(`player (${label}): a tap on the film pauses it and shows the player`, (await state(p)) === "paused" && (await shown(p)), "t=" + Math.round(tp));
    const g = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const st = r("#stage"), pl = r("#player"), pp = r("#pp"), sk = r("#seek"), tm = r("#time"); return { pp: [pp.width, pp.height], seekW: sk.width, in: pl.left >= st.left - 1 && pl.right <= st.right + 1 && pl.bottom <= st.bottom + 1 && tm.right <= st.right, font: parseFloat(getComputedStyle(document.querySelector("#time")).fontSize) }; });
    ok(`player (${label}): button is a real touch target and the bar fits the stage`, g.pp[0] >= 38 && g.pp[1] >= 38 && g.in && g.seekW > 150 && g.font >= 12, JSON.stringify(g));
    const sk = await box(p, "#seek");
    await p.touchscreen.tap(sk.x + sk.w * 0.5, sk.cy); await wait(200);
    ok(`player (${label}): a tap on the scrubber jumps there (0:15) and stays paused`, Math.abs((await T(p)) - 15000) < 200 && (await state(p)) === "paused", "t=" + Math.round(await T(p)));
    await p.screenshot({ path: path.join(out, `player-${label}-scrub15.png`) });
    await p.touchscreen.touchStart(sk.x + sk.w * 0.5, sk.cy); await p.touchscreen.touchMove(sk.x + sk.w * 0.7, sk.cy); await p.touchscreen.touchMove(sk.x + sk.w * 1.2, sk.cy); await p.touchscreen.touchEnd(); await wait(500);
    const e = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const sc = document.querySelector(".scene:last-of-type");
      const content = [...sc.querySelectorAll(".memoji, .kicker, h1, .lede")].map((x) => x.getBoundingClientRect()); const bottom = Math.max(...content.map((x) => x.bottom)), top = Math.min(...content.map((x) => x.top));
      return { t: window.__time(), st: document.querySelector("#pp").dataset.state, top, bottom, stageT: r("#stage").top, cT: r("#controls").top, cB: r("#controls").bottom, ppT: r("#pp").top, cFont: parseFloat(getComputedStyle(document.querySelector("#controls a")).fontSize) }; });
    ok(`player (${label}): dragging the scrubber past the right edge lands on the end card`, e.t === 30000 && e.st === "ended", JSON.stringify(e));
    const pbt = await box(p, "#pp");
    await p.touchscreen.tap(pbt.cx, pbt.cy); await wait(400);            // Replay, tapped on the bar itself
    const rs = await state(p); await wait(3100);
    ok(`player (${label}): after a tap on the bar's own button it plays and the bar still fades out`, rs === "playing" && !(await shown(p)) && (await T(p)) > 3000, `${rs} t=${Math.round(await T(p))}`);
    await p.keyboard.press("End"); await wait(500);
    ok(`player (${label}): end card, end buttons and player do not overlap`, e.top >= e.stageT && e.bottom < e.cT && e.cB <= e.ppT, `card ${Math.round(e.top)}..${Math.round(e.bottom)} buttons ${Math.round(e.cT)}..${Math.round(e.cB)} player from ${Math.round(e.ppT)}`);
    await p.screenshot({ path: path.join(out, `player-${label}-end.png`) });
    await p.close();
  }

  // ---- capture build: no player, thin progress line as before ----
  p = await open(1280, 720, "capture");
  await p.evaluate(() => window.__seek(13200)); await wait(200);
  ok("capture: the player is not in the video and the thin progress line is", await p.evaluate(() => getComputedStyle(document.querySelector("#player")).display === "none" && getComputedStyle(document.querySelector(".progress")).opacity === "1" && !document.querySelector("#stage").classList.contains("paused")));
  await p.close();

  ok("no page errors", errs.length === 0, errs.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
