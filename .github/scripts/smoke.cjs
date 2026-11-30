// Phone smoke test: open a site like an Android phone, tap and swipe around,
// take screenshots, and collect any JavaScript errors.
// Usage: node smoke.cjs <url> <outdir> [mode]   mode = "look" (just a screenshot) | "test" (interact)
// Writes <outdir>/report.json and PNGs.
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");

const [url, outdir, mode = "test"] = process.argv.slice(2);
fs.mkdirSync(outdir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("Page error: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("Console error: " + m.text()); });
  page.on("requestfailed", (r) => errors.push("Failed to load: " + r.url() + " (" + (r.failure() || {}).errorText + ")"));

  const shots = [];
  const snap = async (name, label) => {
    const file = path.join(outdir, name + ".png");
    await page.screenshot({ path: file });
    shots.push({ file, label });
  };

  let loadError = null;
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
  } catch (e) {
    loadError = e.message;
    errors.push("Page did not finish loading: " + e.message);
  }
  await page.waitForTimeout(2500);
  await snap("1-start", "Just opened");

  const steps = [];
  if (mode === "test" && !loadError) {
    const vp = page.viewportSize();
    const cx = vp.width / 2, cy = vp.height / 2;
    // Real finger input through the browser (same events a phone sends: touch + pointer)
    const cdp = await context.newCDPSession(page);
    const drag = async (x1, y1, x2, y2) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
      for (let i = 1; i <= 10; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + (x2 - x1) * i / 10, y: y1 + (y2 - y1) * i / 10 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(900);
    };

    await page.touchscreen.tap(cx, cy); steps.push("tap centre"); await page.waitForTimeout(700);
    await drag(cx - 80, cy, cx + 80, cy); steps.push("swipe right across centre");
    await snap("2-after-swipe", "After a swipe right");
    await drag(cx, cy - 80, cx, cy + 80); steps.push("swipe down across centre");
    await drag(cx + 60, cy + 40, cx - 60, cy + 20); steps.push("swipe left, lower");
    await drag(cx - 40, cy + 60, cx - 40, cy - 60); steps.push("swipe up, left side");
    await snap("3-after-4-swipes", "After 4 swipes");

    // Tap the first few visible buttons, if any
    const buttons = await page.$$("button:visible, [role=button]:visible, a.btn:visible");
    for (const b of buttons.slice(0, 3)) {
      const label = ((await b.innerText().catch(() => "")) || "").trim().slice(0, 30) || "(unlabelled)";
      try { await b.tap({ timeout: 2000 }); steps.push(`tap button "${label}"`); await page.waitForTimeout(700); } catch (_) {}
    }
    if (buttons.length) await snap("4-after-buttons", "After tapping buttons");
  }

  // Desktop view too (laptop-sized browser window)
  try {
    const desk = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    const dpage = await desk.newPage();
    dpage.on("pageerror", (e) => errors.push("Desktop page error: " + e.message));
    await dpage.goto(url, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
    await dpage.waitForTimeout(2500);
    const file = path.join(outdir, "9-desktop.png");
    await dpage.screenshot({ path: file });
    shots.push({ file, label: "Desktop" });
    await desk.close();
  } catch (e) {
    errors.push("Desktop screenshot failed: " + e.message);
  }

  fs.writeFileSync(path.join(outdir, "report.json"), JSON.stringify({ url, mode, steps, errors: [...new Set(errors)].slice(0, 30), shots }, null, 1));
  await browser.close();
})().catch((e) => {
  fs.writeFileSync(path.join(outdir, "report.json"), JSON.stringify({ url, mode, steps: [], errors: ["Smoke test crashed: " + e.message], shots: [] }));
  process.exit(0);
});
