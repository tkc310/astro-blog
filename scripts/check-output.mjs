// ビルド結果（dist/）を検査する。CI で `make check-output` として回す（docs/improvement-loop.md）。
// 規則を足したら、ここにも検査を足す。
// Cloudflare アダプターを使うので、静的アセットは dist/client、Worker は dist/server に出る（ADR-0017）。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const DIST = "dist/client";
const SERVER = "dist/server";
const errors = [];
/** ページに出す 1 枚の画像の大きさの上限。 */
const MAX_IMAGE_BYTES = 200 * 1024;
/** 1 ページが読むクライアント JS の上限（圧縮前）。目次・見出し・コピー・水面の 4 つで足りる量（ADR-0025）。 */
const MAX_SCRIPT_BYTES = 16 * 1024;

function fail(message) {
  errors.push(message);
}

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return path.endsWith(".html") ? [path] : [];
  });
}

if (!existsSync(DIST)) {
  console.error(`${DIST}/ がありません。先に make build を実行してください。`);
  process.exit(1);
}

// 末尾スラッシュなしの URL を返すため、ページは <path>.html で出す（ADR-0006）。
for (const file of [
  "404.html",
  "index.html",
  "_redirects",
  // アイコン（Base.astro の <link rel="icon">・私について）
  "favicon.ico",
  "icon-192.png",
  "apple-touch-icon.png",
  "profile.webp",
  "profile.png",
  // SEO（rules/seo.md・docs/specs/blog-replace.md §4）
  "og.png",
  "robots.txt",
  "rss/feed.xml",
  "sitemap-index.xml",
  "llms.txt",
]) {
  if (!existsSync(join(DIST, file))) fail(`${file} がありません`);
}

// 公開済みの URL を 301 で生かす（ADR-0006）。記事一覧の 1 ページ目は /。
if (existsSync(join(DIST, "_redirects"))) {
  const rules = readFileSync(join(DIST, "_redirects"), "utf8")
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim().split(/\s+/))
    .filter((parts) => parts.length === 3);
  for (const [from, to] of [
    ["/articles", "/"],
    ["/articles/page/1", "/"],
    ["/rss/atom.xml", "/rss/feed.xml"],
    ["/rss/feed.json", "/rss/feed.xml"],
    ["/sitemap.xml", "/sitemap-index.xml"],
  ]) {
    if (!rules.some((rule) => rule[0] === from && rule[1] === to && rule[2] === "301"))
      fail(`_redirects に ${from} → ${to} の 301 がありません`);
  }
}

// 旧ブログの URL は、新しいサイトでも 200（ページがある）か 301（_redirects）で返す（ADR-0006）。
// Worker で描くページ（/about、ADR-0017）は静的なファイルを持たないので、ここで並べる。
const ON_DEMAND = new Set(["/about"]);
if (existsSync(join(DIST, "_redirects"))) {
  const redirects = readFileSync(join(DIST, "_redirects"), "utf8")
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim().split(/\s+/))
    .filter((parts) => parts.length === 3 && parts[2] === "301")
    .map(([from]) => from);
  const redirected = (path) =>
    redirects.some((from) =>
      from.endsWith("/*") ? path.startsWith(from.slice(0, -1)) : from === path,
    );
  const isFile = (path) => existsSync(path) && statSync(path).isFile();
  const served = (path) =>
    ON_DEMAND.has(path) ||
    isFile(join(DIST, path === "/" ? "index.html" : `${path}.html`)) ||
    isFile(join(DIST, path));
  const legacy = readFileSync("scripts/legacy-urls.txt", "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  for (const path of legacy) {
    if (!served(path) && !redirected(path)) fail(`旧 URL ${path} が 200 にも 301 にもなりません`);
  }

  // 301 はアセットより先に効くので、ページがある URL に 301 を残すと、そのページが見えなくなる。
  for (const from of redirects) {
    if (
      !from.includes("*") &&
      from !== "/" &&
      served(from.replace(/\/$/, "")) &&
      !ON_DEMAND.has(from)
    )
      fail(`_redirects の ${from} は、ビルドしたページを隠しています。301 の行を消してください`);
  }
}

// 私について（/about）は Worker で描く（ADR-0017）。静的な about.html があると、アセットが先に返して Worker に届かない。
if (existsSync(join(DIST, "about.html"))) {
  fail("about.html があります。私については prerender = false にして Worker で描いてください");
}

// Worker の設定: Workers Cache が有効で、セッションの KV と Images のバインディングを作らない。
const wranglerConfig = join(SERVER, "wrangler.json");
if (!existsSync(wranglerConfig)) {
  fail(`${wranglerConfig} がありません（Cloudflare アダプターが Worker を出していません）`);
} else {
  const config = JSON.parse(readFileSync(wranglerConfig, "utf8"));
  if (config.cache?.enabled !== true)
    fail(`${wranglerConfig}: cache.enabled が true ではありません`);
  if ((config.kv_namespaces ?? []).length > 0)
    fail(`${wranglerConfig}: KV のバインディングがあります`);
  if (config.images) fail(`${wranglerConfig}: Images のバインディングがあります`);
}

const articles = join(DIST, "articles");
if (!existsSync(articles)) {
  fail("articles/ がありません");
} else {
  for (const name of readdirSync(articles)) {
    const path = join(articles, name);
    if (statSync(path).isDirectory() && existsSync(join(path, "index.html"))) {
      fail(
        `articles/${name}/index.html があります。build.format: 'file' で articles/${name}.html にしてください`,
      );
    }
  }
}

// 管理画面（Sveltia CMS、ADR-0004）は検索に出さず、ページの検査から外す。
// 本体はこのサイトから配り（ADR-0022）、外部のスクリプトもインラインのスクリプトも置かない（CSP で止まるため）。
const ADMIN = join(DIST, "admin.html");
if (!existsSync(ADMIN)) fail("admin.html がありません");
else {
  const html = readFileSync(ADMIN, "utf8");
  if (!html.includes('<meta name="robots" content="noindex"'))
    fail("admin.html: noindex がありません");
  if (!html.includes('href="/admin/config.yml"'))
    fail("admin.html: 設定（cms-config-url）がありません");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  if (scripts.length === 0) fail("admin.html: Sveltia CMS のスクリプトがありません");
  for (const [, attributes, body] of scripts) {
    const src = /\bsrc="([^"]+)"/.exec(attributes)?.[1];
    if (!src)
      fail("admin.html: インラインのスクリプトがあります（CSP の script-src 'self' で止まる）");
    else if (!src.startsWith("/")) fail(`admin.html: 外部のスクリプトを読んでいます: ${src}`);
    else if (body.trim() !== "") fail("admin.html: src のあるスクリプトに中身があります");
  }
}
if (existsSync(join(DIST, "admin", "index.html")))
  fail("admin/index.html があります。管理画面は src/pages/admin.astro（/admin）だけにしてください");
if (!existsSync(join(DIST, "admin", "config.yml"))) fail("admin/config.yml がありません");
const headers = existsSync(join(DIST, "_headers"))
  ? readFileSync(join(DIST, "_headers"), "utf8")
  : "";
const adminCsp = /^\/admin\n(?:[ \t]+.*\n)*?[ \t]+Content-Security-Policy: (.+)$/m.exec(
  headers,
)?.[1];
if (!adminCsp) fail("_headers に /admin の Content-Security-Policy がありません");
else if (!/(^|; )script-src 'self'(;|$)/.test(adminCsp))
  fail("_headers: /admin の script-src は 'self' だけにしてください");

for (const file of htmlFiles(DIST)) {
  const html = readFileSync(file, "utf8");
  const name = relative(DIST, file);
  if (name === "admin.html" || name.startsWith("admin/")) continue;
  if (!/<html[^>]*\blang="ja"/.test(html)) fail(`${name}: <html lang="ja"> がありません`);
  if (!/<title>[^<]+<\/title>/.test(html)) fail(`${name}: <title> がありません`);
  if (!/<meta name="description" content="[^"]+"/.test(html))
    fail(`${name}: meta description がありません`);

  // どのページも canonical・OGP・Twitter Card を出す。JSON-LD は 1 つの @graph で、404 だけ出さず noindex（rules/seo.md）。
  const canonical = /<link rel="canonical" href="(https:\/\/[^"]+)"/.exec(html)?.[1];
  if (!canonical) fail(`${name}: canonical がありません`);
  else if (canonical !== new URL(canonical).origin + "/" && canonical.endsWith("/"))
    fail(`${name}: canonical の末尾にスラッシュがあります: ${canonical}`);
  for (const property of ["og:title", "og:description", "og:url", "og:image"]) {
    if (!html.includes(`<meta property="${property}" content="`))
      fail(`${name}: ${property} がありません`);
  }
  if (!html.includes('<meta name="twitter:card" content="summary_large_image"'))
    fail(`${name}: twitter:card がありません`);
  const graphs = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (name === "404.html") {
    if (graphs.length > 0) fail(`${name}: JSON-LD を出しています`);
    if (!html.includes('<meta name="robots" content="noindex"'))
      fail(`${name}: noindex がありません`);
  } else if (graphs.length !== 1) {
    fail(`${name}: JSON-LD が ${graphs.length} 個あります（1 つの @graph にまとめる）`);
  } else {
    const graph = JSON.parse(graphs[0][1]);
    if (!Array.isArray(graph["@graph"])) fail(`${name}: JSON-LD が @graph になっていません`);
  }

  // 外部へのリンクは別タブで開き、opener と参照元を渡さない（docs/specs/blog-replace.md §5）。
  for (const [tag] of html.matchAll(/<a\b[^>]*\bhref="https?:\/\/[^"]*"[^>]*>/g)) {
    if (!/\btarget="_blank"/.test(tag) || !/\brel="[^"]*\bnoopener\b[^"]*"/.test(tag))
      fail(`${name}: 外部リンクに target="_blank" と rel="noopener" がありません: ${tag}`);
  }

  // 移行した記事が microCMS の画像を読み続けないようにする（ADR-0010。契約を止めると消える）。
  if (html.includes("images.microcms-assets.io")) fail(`${name}: microCMS の画像を読んでいます`);

  // 画像は大きさを持ち、読み込みの前後でレイアウトがずれないようにする（rules/seo.md の性能）。
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag))
      fail(`${name}: 画像に width と height がありません: ${tag}`);
  }

  // サイト内の画像はビルド結果にある。リンクカードの画像は、Astro のキャッシュから本文を戻すと
  // 落とされないことがある（ビルドは astro build --force で回す）。
  // クライアント JS は許したものだけで、量を増やさない（rules/architecture.md）。
  // JS を実行しない宣言（JSON-LD・Speculation Rules）は数えない。
  let scriptBytes = 0;
  // コードブロックは、コピー用の本文を属性（data-code）に持つ。その中の <script> は数えない。
  const markup = html.replaceAll(/\bdata-code="[^"]*"/g, "");
  for (const [, attributes, body] of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\btype="(application\/ld\+json|speculationrules)"/.test(attributes)) continue;
    const src = /\bsrc="([^"]*)"/.exec(attributes)?.[1];
    if (!src) {
      scriptBytes += Buffer.byteLength(body);
    } else if (!src.startsWith("/") || src.startsWith("//")) {
      fail(`${name}: 外部のスクリプトを読んでいます: ${src}`);
    } else if (existsSync(join(DIST, src))) {
      scriptBytes += statSync(join(DIST, src)).size;
    } else {
      fail(`${name}: スクリプトがビルド結果にありません: ${src}`);
    }
  }
  if (scriptBytes > MAX_SCRIPT_BYTES)
    fail(
      `${name}: クライアント JS が ${(scriptBytes / 1024).toFixed(1)}KB あります（${MAX_SCRIPT_BYTES / 1024}KB まで）`,
    );

  for (const [tag, src] of html.matchAll(/<img\b[^>]*\bsrc="(\/(?!\/)[^"?#]*)[^>]*>/g)) {
    const file = join(DIST, decodeURIComponent(src));
    if (!existsSync(file)) {
      fail(`${name}: 画像がビルド結果にありません: ${src}`);
      continue;
    }
    // 大きな画像は LCP を遅らせる（OGP の画像をそのまま出して 9 秒になった。ADR-0021）。
    // srcset があれば、狭い画面が読む一番小さい候補を見る。
    const srcset = /\bsrcset="([^"]*)"/.exec(tag)?.[1];
    const smallest = srcset
      ? srcset
          .split(",")
          .map((candidate) => candidate.trim().split(/\s+/))
          .toSorted((a, b) => Number.parseInt(a[1]) - Number.parseInt(b[1]))[0][0]
      : src;
    const size = statSync(join(DIST, decodeURIComponent(smallest))).size;
    if (size > MAX_IMAGE_BYTES)
      fail(
        `${name}: 画像が ${Math.round(size / 1024)}KB あります（${MAX_IMAGE_BYTES / 1024}KB まで）: ${smallest}`,
      );
  }
}

if (errors.length > 0) {
  console.error(`ビルド結果の検査で ${errors.length} 件の問題が見つかりました。`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`ビルド結果の検査に通りました（HTML ${htmlFiles(DIST).length} 件）。`);
