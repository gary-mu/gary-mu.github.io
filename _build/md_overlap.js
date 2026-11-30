// REVIEW.md layout check: for every room, late in its run, does any line of the copy text sit on top of a
// prop (cards, charts, memoji, tags), run off the screen, or land on a floor of nearly the same colour? Prints one row per room and one column per screen size: "ok <gap>" is
// the smallest vertical gap in px between text and the nearest prop below it, "OVER <px>" is the tallest overlap.
// Two things are part of the design and are not counted: on wide screens the opening memoji stands in front of
// the foot of the title, and a line may touch the floor edge by a few pixels.
// Reads review-2026-md/dist/index.html (run build.py first), ./index.html with --built, the live page with
// --live, or MD_FILE=<another built index.html>.
// --small 10 also lists, per room, the text drawn smaller than 10 px (font size times any scale above it).
// Usage: node _build/md_overlap.js [--built | --live] [--sizes 768x1024,390x844] [--rooms swap,mcp] [--stills | --all-stills] [--small 10]
//        (stills go to _build/verify_out/md-ov-<room>-<size>.png; --stills keeps only the rooms with a problem)
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core");
const path = require("path");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "_build", "verify_out");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const sizes = arg("--sizes", "390x844,390x664,375x548,430x740,360x640,600x960,744x1133,768x1024,820x1180,1024x1366,800x1000,1000x1200,1024x768,1440x900").split(",").map((s) => s.split("x").map(Number));
const stills = process.argv.includes("--stills"), allStills = process.argv.includes("--all-stills");
const ROOMS = [["open", 6], ["what", 8.5], ["job", 10.5], ["ruler", 12], ["playbook", 11.5], ["proto", 11], ["leave", 11], ["rigor", 12.5], ["swap", 12.5], ["mcp", 12.5], ["people", 10.5], ["outro", 9.5]];
const only = arg("--rooms", "") ? arg("--rooms", "").split(",") : null;
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  const table = {}; let bad = 0;
  for (const [w, h] of sizes) {
    const p = await b.newPage();
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 600, hasTouch: w < 600 });
    const live = process.argv.includes("--live"), built = process.argv.includes("--built");
    await p.goto(live ? `https://garymu.com/review-2026-md/?shot&v=${Date.now()}` : "file://" + (process.env.MD_FILE || path.join(root, "review-2026-md", built ? "" : "dist", "index.html")) + "?shot", { waitUntil: "networkidle0" });
    await p.evaluate(() => document.fonts.ready);
    let clock = 0;
    for (const [id, dur] of ROOMS) {
      const end = clock + dur; clock = end;
      if (only && !only.includes(id)) continue;
      await p.evaluate((t) => { window.__seek(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, end - 0.85);   // the next room starts sliding over this one 0.8 s before the end
      await new Promise((r) => setTimeout(r, 120));
      const res = await p.evaluate((id) => {
        const room = document.querySelector(".r-" + id); if (!room) return { err: "no room" };
        const vis = (e) => { const s = getComputedStyle(e); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05; };
        // text: one rect per rendered line of the copy (and the opening title)
        const lines = [];
        room.querySelectorAll(".copy > *, .title b, .title i, .title .kick, .quote > *").forEach((el) => {
          if (!vis(el)) return;
          const r = document.createRange(); r.selectNodeContents(el);
          [...r.getClientRects()].forEach((q) => { if (q.width > 2 && q.height > 2) lines.push({ l: q.left, r: q.right, t: q.top, b: q.bottom, who: (el.className || el.tagName) + ":" + el.textContent.trim().slice(0, 24) }); });
        });
        // props: painted boxes inside sets, the memoji and stickers
        const props = [];
        room.querySelectorAll(".set *, .who, .sticker, .shadow").forEach((el) => {
          if (!vis(el) || el.closest(".copy")) return;
          const s = getComputedStyle(el), q = el.getBoundingClientRect();
          if (q.width < 3 || q.height < 3) return;
          const painted = el.tagName === "IMG" || el.tagName === "svg" || (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || s.backgroundImage !== "none" || (!el.children.length && el.textContent.trim());
          if (!painted || el.classList.contains("shadow")) return;
          props.push({ l: q.left, r: q.right, t: q.top, b: q.bottom, who: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || el.tagName) + ":" + (el.textContent || "").trim().slice(0, 18) });
        });
        let over = 0, pair = "", gap = Infinity;
        const W = innerWidth, H = innerHeight; let off = "";
        lines.forEach((a) => {
          if (a.l < -1 || a.r > W + 1 || a.t < -1 || a.b > H + 1) off = a.who;
          props.forEach((c) => {
            const x = Math.min(a.r, c.r) - Math.max(a.l, c.l), y = Math.min(a.b, c.b) - Math.max(a.t, c.t);
            const byDesign = W / H > 0.8 && /^(B|I|kick)/.test(a.who) && /who c/.test(c.who);   // wide screens: the memoji stands in front of the title's foot
            if (x > 2 && y > 2) { if (!byDesign && y > over) { over = y; pair = a.who + " × " + c.who; } }
            else if (x > 2 && c.t >= a.b) gap = Math.min(gap, c.t - a.b);
          });
        });
        // text on the floor: copy lines whose box dips below the wall/floor boundary
        // text on the floor only matters when it is hard to read there: light text on a light floor
        const fl = room.querySelector(".floor"), ft = fl ? fl.getBoundingClientRect().top : H;
        const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
        const cp = room.querySelector(".copy"), ink = cp ? lum(getComputedStyle(cp).color) : 0, flr = fl ? lum(getComputedStyle(fl).backgroundColor) : 0;
        const lowContrast = Math.abs(ink - flr) < 0.35;
        const onFloor = lowContrast ? Math.max(0, ...lines.filter((a) => /say|md/.test(a.who)).map((a) => a.b - ft)) : 0;
        const small = [];
        room.querySelectorAll("*").forEach((el) => {
          if (!vis(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) return;
          const q = el.getBoundingClientRect(); if (q.width < 2 || !el.offsetWidth) return;
          let sc = 1, n = el; while (n && n !== room) { const t = getComputedStyle(n).transform; if (t && t !== "none") { const m = t.match(/matrix\(([^,]+),\s*([^,]+)/); if (m) sc *= Math.hypot(+m[1], +m[2]); } n = n.parentElement; }
          const px = parseFloat(getComputedStyle(el).fontSize) * sc;
          small.push({ px: +px.toFixed(1), who: (typeof el.className === "string" ? el.className : el.tagName) + ":" + el.textContent.trim().slice(0, 22) });
        });
        small.sort((a, b) => a.px - b.px);
        return { small: small.slice(0, 60), over: Math.round(over), pair, gap: gap === Infinity ? null : Math.round(gap), off, onFloor: Math.round(onFloor), lines: lines.length, props: props.length };
      }, id);
      const cell = res.err ? res.err : res.over > 2 ? `OVER ${res.over}` : res.off ? "OFF" : res.onFloor > 8 ? `floor ${res.onFloor}` : `ok ${res.gap === null ? "-" : res.gap}`;
      if (/OVER|OFF|floor/.test(cell)) { bad++; if (res.pair) (table.__notes = table.__notes || []).push(`${id} @ ${w}x${h}: ${cell}  ${res.pair || res.off}`); }
      (table[id] = table[id] || {})[`${w}x${h}`] = cell;
      if (process.argv.includes("--small")) { const lim = +arg("--small", 10) || 10; const seen = new Set(); (table.__small = table.__small || []).push(`${id} @ ${w}x${h}: ` + res.small.filter((x) => x.px < lim && !seen.has(x.who.split(":")[0] + x.px) && seen.add(x.who.split(":")[0] + x.px)).map((x) => `${x.px} ${x.who}`).join(" | ")); }
      if (allStills || (stills && /OVER|OFF|floor/.test(cell))) await p.screenshot({ path: path.join(out, `md-ov-${id}-${w}x${h}.png`) });
    }
    await p.close();
  }
  const cols = sizes.map(([w, h]) => `${w}x${h}`), pad = (s, n) => String(s).padEnd(n);
  console.log(pad("room", 10) + cols.map((c) => pad(c, 11)).join(""));
  for (const [id] of ROOMS) if (table[id]) console.log(pad(id, 10) + cols.map((c) => pad(table[id][c], 11)).join(""));
  (table.__notes || []).forEach((n) => console.log("  " + n));
  (table.__small || []).forEach((n) => console.log("  small text: " + n));
  console.log(`\n${bad} problem cell(s)`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
