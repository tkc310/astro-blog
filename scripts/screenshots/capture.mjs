// 手元で動かしたサイト（make preview と同じ astro preview。Workers の静的アセットと Worker を workerd で動かす）の
// 主なページのスクリーンショットを撮る。CI の Screenshots ワークフローが、プロジェクトの外に入れた Playwright で動かす。
// 使い方: node capture.mjs <サイトの URL> <出力先>
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "playwright";

const [baseArg, outArg] = process.argv.slice(2);
const base = (baseArg ?? "http://localhost:4321").replace(/\/$/, "");
const OUT = outArg ?? "screenshots";

const pages = [
  { name: "top", path: "/" },
  { name: "about", path: "/about" },
  { name: "article", path: process.env.SCREENSHOT_ARTICLE ?? "/articles/w2oz-j1lm" },
  { name: "category", path: process.env.SCREENSHOT_CATEGORY ?? "/articles/categories/tech" },
  { name: "404", path: "/this-page-does-not-exist" },
  // 管理画面（ADR-0022）。ログイン前の画面まで動くこと、CSP に止められる読み込みが無いことを確かめる。
  { name: "admin", path: "/admin", admin: true },
];

const viewports = [
  { name: "pc", width: 1280, height: 800 },
  { name: "sp", width: 390, height: 844 },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const failures = [];

// 白地だけなので（ADR-0016）、OS の設定は light で撮る。
for (const viewport of viewports) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => failures.push(`${viewport.name}: ${error.message}`));
  // CSP の違反は pageerror にならず、コンソールのエラーにだけ出る。
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text()))
      failures.push(`${viewport.name} ${page.url()}: ${message.text()}`);
  });
  for (const target of pages) {
    const response = await page.goto(`${base}${target.path}`, { waitUntil: "networkidle" });
    if (target.admin) {
      if (!response?.headers()["content-security-policy"])
        failures.push(
          `${viewport.name}: ${target.path} に Content-Security-Policy のヘッダーがありません`,
        );
      // Sveltia CMS がログインの画面を描くまで待つ（本体・翻訳・フォントを読み終えたしるし）。
      await page
        .getByRole("button", { name: /GitHub/ })
        .first()
        .waitFor({ timeout: 30_000 })
        .catch(() => failures.push(`${viewport.name}: 管理画面のログインのボタンが出ませんでした`));
    }
    await page.screenshot({
      path: join(OUT, `${target.name}-${viewport.name}.png`),
      fullPage: true,
    });
    // 本文の画像を押すと拡大の popover が開き、画像を押すと閉じること（src/lib/markdown/image-zoom.ts）。
    if (target.name === "article") {
      const trigger = page.locator(".zoom-trigger").first();
      if ((await trigger.count()) === 0) {
        failures.push(`${viewport.name}: ${target.path} に拡大できる画像がありません`);
      } else {
        await trigger.click();
        const dialog = page.locator(".zoom-dialog:popover-open");
        const opened = await dialog
          .locator("img")
          .evaluate((img) => img.decode().then(() => true))
          .catch(() => false);
        if (!opened) failures.push(`${viewport.name}: 画像の拡大が開きませんでした`);
        await page.screenshot({ path: join(OUT, `zoom-${viewport.name}.png`) });
        await dialog.locator(".zoom-close").click();
        if ((await page.locator(".zoom-dialog:popover-open").count()) > 0)
          failures.push(`${viewport.name}: 画像の拡大が閉じませんでした`);
      }
    }
  }
  await context.close();
}

// 水面（ADR-0025）: WebGL のコンテキストが失われて戻ったあとも、タップで波紋が立つこと。
// iOS はアプリを裏に回すとコンテキストを失う。webglcontextlost で preventDefault しないと戻らない。
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => failures.push(`水面: ${error.message}`));
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  // 水面のうち文字の無いところ（サイト名・ナビ・カテゴリより右下）を押す。
  const tap = () => page.mouse.click(330, 230);
  /** 水面の範囲で、白でない画素の割合。 */
  const rippled = async () => {
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 340 } });
    return page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      let colored = 0;
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i] + data[i + 1] + data[i + 2]) / 3 < 250) colored++;
      }
      return colored / (data.length / 4);
    }, png.toString("base64"));
  };
  await tap();
  await page.waitForTimeout(600);
  const before = await rippled();
  const restored = await page.evaluate(async () => {
    const canvas = document.querySelector("[data-water] canvas");
    const extension = canvas?.getContext("webgl")?.getExtension("WEBGL_lose_context");
    if (!canvas || !extension) return "WebGL が使えません";
    const once = (type) =>
      new Promise((resolve) => canvas.addEventListener(type, resolve, { once: true }));
    const wasLost = once("webglcontextlost");
    extension.loseContext();
    await wasLost;
    // ブラウザは webglcontextlost を配り終えてから、戻してよいか（preventDefault したか）を記録する。
    // それより先に restoreContext を呼ぶと、直したコードでも戻らないので、少し待つ。
    await new Promise((resolve) => setTimeout(resolve, 100));
    const wasRestored = once("webglcontextrestored");
    try {
      extension.restoreContext();
    } catch (error) {
      return String(error);
    }
    const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), 3000));
    return (await Promise.race([wasRestored.then(() => "ok"), timeout])) === "ok"
      ? "ok"
      : "コンテキストが戻りませんでした（webglcontextlost で preventDefault していない）";
  });
  if (restored !== "ok") {
    failures.push(`水面: ${restored}`);
  } else {
    await page.waitForTimeout(10_500);
    await tap();
    await page.waitForTimeout(600);
    const after = await rippled();
    // 波紋が立つと水面の半分ほどが色づく（波紋の無いときは文字だけで 3% ほど）。
    if (before < 0.2)
      failures.push(`水面: 最初のタップで波紋が立ちませんでした（${before.toFixed(3)}）`);
    else if (after < 0.2)
      failures.push(
        `水面: コンテキストが戻ったあと、タップで波紋が立ちませんでした（${after.toFixed(3)}）`,
      );
  }
  await page.screenshot({ path: join(OUT, "water-sp.png") });
  await context.close();
}

await browser.close();

if (failures.length > 0) {
  console.error("ページで JavaScript のエラーが出ました:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`スクリーンショットを ${OUT}/ に保存しました。`);
