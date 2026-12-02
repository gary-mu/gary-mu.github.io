// Stills of REVIEW.md's tl;dr sheet and the plain-text "at a glance" section. Usage: node _build/md_tldr_stills.js [--live]
const puppeteer = require(process.env.PUPPETEER_CORE || "/Users/gmu/Documents/DS projects/rto_app/_build/node_modules/puppeteer-core"), path = require("path");
(async () => {
  const root = path.join(__dirname, ".."), out = path.join(__dirname, "verify_out"), live = process.argv.includes("--live");
  const url = live ? `https://garymu.com/review-2026-md/?v=${Date.now()}` : "file://" + path.join(root, "review-2026-md", "index.html");
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  for (const [w, h] of [[402, 788], [1440, 900]]) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
    await p.goto(url, { waitUntil: "networkidle0" });
    await p.evaluate(() => document.querySelector('[data-do="preview"]').click()); await new Promise((r) => setTimeout(r, 400));
    const m = await p.evaluate(() => { const t = document.querySelector("#tldr"), s = t.querySelector(".sheet"), u = t.querySelector(".sum"); return { open: !t.hidden, sheetH: Math.round(s.getBoundingClientRect().height), sumH: Math.round(u.getBoundingClientRect().height), overflowX: document.documentElement.scrollWidth > innerWidth, sumFont: getComputedStyle(u).fontSize }; });
    console.log(`${w}x${h}`, JSON.stringify(m));
    await p.screenshot({ path: path.join(out, `md-tldr-${w}x${h}.jpg`), type: "jpeg", quality: 82 });
    await p.evaluate(() => document.querySelector('[data-do="close-tldr"]').click());
    await p.evaluate(() => { document.querySelector('[data-do="read"]').click(); }); await new Promise((r) => setTimeout(r, 400));
    await p.evaluate(() => document.querySelector("#read .sum").scrollIntoView({ block: "center" })); await new Promise((r) => setTimeout(r, 200));
    await p.screenshot({ path: path.join(out, `md-read-sum-${w}x${h}.jpg`), type: "jpeg", quality: 82 });
    await p.close();
  }
  await b.close();
})();
