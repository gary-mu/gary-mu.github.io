// Stills of one REVIEW.md room late in its run (everything on screen), desktop and phone, with an overlap report
// for the room's copy. Reads review-2026-md/dist/index.html?shot. Stills go to _build/verify_out/ (gitignored).
// MD_FILE=<path to another built index.html> compares an older build (stills get the suffix -other).
// Usage: node _build/md_room_stills.js <room class, e.g. r-swap> [seconds into the room, default 11.3]
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core");
const path = require("path");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "_build", "verify_out");
const cls = process.argv[2] || "r-swap";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  for (const [label, w, h] of [["desktop", 1440, 900], ["phone", 390, 844], ["tablet", 768, 1024]]) {
    const p = await b.newPage();
    await p.setViewport({ width: w, height: h, deviceScaleFactor: label === "phone" ? 2 : 1, isMobile: w < 600, hasTouch: w < 600 });
    await p.goto("file://" + (process.env.MD_FILE || path.join(root, "review-2026-md", "dist", "index.html")) + "?shot", { waitUntil: "networkidle0" });
    await p.evaluate(() => document.fonts.ready);
    // walk the clock until the room is the visible one, then go to just before it leaves
    const span = await p.evaluate(async (cls) => {
      const vis = () => { const r = document.querySelector("." + cls); const s = getComputedStyle(r); return s.visibility !== "hidden" && +s.opacity > 0.9; };
      let a = null, z = null;
      for (let t = 0; t <= window.__total; t += 0.25) { window.__seek(t); if (vis()) { if (a === null) a = t; z = t; } }
      return [a, z];
    }, cls);
    await p.evaluate((t) => { window.__seek(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, span[0] + (+process.argv[3] || 11.3));
    await new Promise((r) => setTimeout(r, 200));
    const rep = await p.evaluate((cls) => {
      const room = document.querySelector("." + cls), R = room.getBoundingClientRect();
      const els = [...room.querySelectorAll(".copy > *, .hubc, .hubmid, .acc, .acc h4, .acc p")].filter((e) => e.getBoundingClientRect().width > 0);
      const outside = els.filter((e) => { const r = e.getBoundingClientRect(); return r.left < R.left - 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.bottom > R.bottom + 1; }).map((e) => e.className + ":" + e.textContent.trim().slice(0, 30));
      const copy = [...room.querySelectorAll(".copy > *")].map((e) => e.getBoundingClientRect()), set = room.querySelector(".set").getBoundingClientRect();
      const mid = room.querySelector(".hubmid"), mr = mid.getBoundingClientRect();
      return { outside, copyBottom: Math.round(Math.max(...copy.map((r) => r.bottom))), setTop: Math.round(set.top), setLeft: Math.round(set.left), copyRight: Math.round(Math.max(...copy.map((r) => r.right))), hubmid: [Math.round(mr.width), Math.round(mr.height), mid.scrollWidth, mid.clientWidth] };
    }, cls);
    console.log(label, "visible", span, JSON.stringify(rep));
    await p.screenshot({ path: path.join(out, `md-${cls}-${label}${process.env.MD_FILE ? "-other" : ""}.png`) });
    await p.close();
  }
  await b.close();
})();
