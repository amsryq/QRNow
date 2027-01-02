import { build } from "esbuild";
import {
  mkdir,
  copyFile,
  readFile,
  writeFile,
  readdir,
  rm,
} from "node:fs/promises";
import { basename } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { LOGO_EXT, WORDMARK_META } from "../src/features/banks/assets";
import {
  DIRECTORY_QUERY_PARAMS,
  DIRECTORY_UPSTREAM_URL,
} from "../src/features/discover/directory";

const out = "build/web";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

async function resolveWebVersion(): Promise<string> {
  if (process.env.QRNOW_WEB_VERSION) {
    return process.env.QRNOW_WEB_VERSION;
  }
  try {
    const gradle = await readFile("android/app/build.gradle.kts", "utf8");
    const match = gradle.match(/qrnow\.phoneVersion"\)\.getOrElse\("([^"]+)"\)/);
    if (match?.[1]) {
      return match[1];
    }
  } catch {
    // Fall back when Gradle file is absent in standalone web builds.
  }
  return "0.1.0";
}

function resolveWebBuild(): string {
  const envCommit =
    process.env.QRNOW_WEB_BUILD ??
    process.env.SOURCE_COMMIT ??
    process.env.GITHUB_SHA;
  if (envCommit) {
    return envCommit.slice(0, 7);
  }
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "dev";
  }
}

const SVG_TAGS = new Set(["circle", "line", "path", "polyline", "rect"]);
const SVG_ROOT_ATTR_MAP: Record<string, string> = {
  viewBox: "viewBox",
  fill: "fill",
  stroke: "stroke",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
};

function parseIconSvg(file: string, source: string) {
  const match = source.trim().match(/^<svg\s+([^>]*)>([\s\S]*)<\/svg>$/);
  if (!match) {
    throw new Error(`Invalid icon SVG: ${file}`);
  }
  const root: Record<string, string> = {};
  for (const attr of match[1].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) {
    const key = SVG_ROOT_ATTR_MAP[attr[1]];
    if (!key) {
      continue;
    }
    root[key] =
      (key === "fill" || key === "stroke") && attr[2] === "#000000"
        ? "currentColor"
        : attr[2];
  }
  const elements: Array<[string, Record<string, string>]> = [];
  const leftover = match[2]
    .replaceAll(
      /<([a-zA-Z0-9]+)\s+([^>]*?)(?:\/>|><\/\1>)/g,
      (_, tag: string, rawAttrs: string) => {
        if (!SVG_TAGS.has(tag)) {
          throw new Error(`Unsupported SVG element <${tag}> in ${file}`);
        }
        const attrs: Record<string, string> = {};
        for (const attr of rawAttrs.matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) {
          attrs[attr[1]] = attr[2];
        }
        elements.push([tag, attrs]);
        return "";
      },
    )
    .trim();
  if (leftover) {
    throw new Error(`Unparsed SVG markup in ${file}: ${leftover}`);
  }
  return { ...root, elements };
}

const iconEntries: Record<string, ReturnType<typeof parseIconSvg>> = {};
for (const name of await readdir("src/assets/icons")) {
  if (!name.endsWith(".svg")) {
    continue;
  }
  const raw = await readFile(`src/assets/icons/${name}`, "utf8");
  iconEntries[name.slice(0, -4)] = parseIconSvg(name, raw);
}

const webVersion = await resolveWebVersion();
const webBuild = resolveWebBuild();

await build({
  entryPoints: ["web/App.tsx"],
  outfile: out + "/app.js",
  bundle: true,
  minify: true,
  jsx: "automatic",
  platform: "browser",
  target: "safari15",
  define: {
    "process.env.NODE_ENV": '"production"',
    __QRNOW_WEB_VERSION__: JSON.stringify(webVersion),
    __QRNOW_WEB_BUILD__: JSON.stringify(webBuild),
  },
  plugins: [
    {
      name: "icon-svgs",
      setup(builder) {
        builder.onResolve({ filter: /^virtual:icon-svgs$/ }, () => ({
          path: "virtual:icon-svgs",
          namespace: "icon-svgs",
        }));
        builder.onLoad({ filter: /.*/, namespace: "icon-svgs" }, () => ({
          contents: `export default ${JSON.stringify(iconEntries)};`,
          loader: "js",
        }));
      },
    },
    {
      name: "winkfold-static",
      setup(builder) {
        builder.onResolve({ filter: /\.webp\.qrnow$/ }, (args) => ({
          path: "/winkfold/" + basename(args.path.replace(/\.qrnow$/, "")),
          namespace: "winkfold-url",
        }));
        builder.onLoad(
          { filter: /.*/, namespace: "winkfold-url" },
          (args) => ({
            contents: `export default ${JSON.stringify(args.path)};`,
            loader: "js",
          }),
        );
      },
    },
  ],
});

await build({
  entryPoints: ["web/qrWorker.ts"],
  outfile: out + "/qr-worker.js",
  bundle: true,
  minify: true,
  platform: "browser",
  target: "safari15",
  define: { "process.env.NODE_ENV": '"production"' },
});

const shellFiles = [
  "app.js",
  "qr-worker.js",
  "index.html",
  "theme.js",
  "app.css",
  "manifest.webmanifest",
  "sql-wasm.wasm",
  "zxing_reader.wasm",
];
const wasmSources: Record<string, string> = {
  "sql-wasm.wasm": "node_modules/sql.js/dist/sql-wasm.wasm",
  "zxing_reader.wasm": "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm",
};
for (const file of shellFiles.slice(2)) {
  await copyFile(wasmSources[file] ?? "web/" + file, out + "/" + file);
}

await mkdir(out + "/branding", { recursive: true });
for (const name of await readdir("src/assets/branding")) {
  if (!name.endsWith(".svg")) {
    continue;
  }
  const path = "branding/" + name;
  await copyFile("src/assets/" + path, out + "/" + path);
  shellFiles.push(path);
}

const markSvg = (await readFile("src/assets/branding/mark.svg", "utf8")).replace(
  'fill="#2156D8"',
  'fill="#FFFFFF"',
);
const whiteMark = Buffer.from(markSvg);
const brandBg = "#2156D8";
for (const size of [180, 192, 512]) {
  const file = "icon-" + size + ".png";
  // Match Android launcher proportions: 40/72 (~55.6%) white mark centered on #2156D8.
  const markSize = Math.round(size * (40 / 72));
  const padStart = Math.floor((size - markSize) / 2);
  const padEnd = size - markSize - padStart;
  await sharp(whiteMark, { density: 1400 })
    .resize(markSize, markSize)
    .extend({
      top: padStart,
      bottom: padEnd,
      left: padStart,
      right: padEnd,
      background: brandBg,
    })
    .flatten({ background: brandBg })
    .png()
    .toFile(out + "/" + file);
  shellFiles.push(file);
}

// Static assets cached lazily by the Service Worker on first fetch.
const lazyFiles: Array<string> = [];
await mkdir(out + "/winkfold", { recursive: true });
for (const name of await readdir("src/assets/winkfold")) {
  if (!name.endsWith(".webp")) {
    continue;
  }
  const path = "winkfold/" + name;
  await copyFile("src/assets/" + path, out + "/" + path);
  lazyFiles.push(path);
}

await mkdir(out + "/banks/logos", { recursive: true });
for (const [id, ext] of Object.entries(LOGO_EXT)) {
  const path = `banks/logos/${id}.${ext}`;
  await copyFile(`src/assets/${path}`, `${out}/${path}`);
  lazyFiles.push(path);
}

await mkdir(out + "/banks/wordmarks", { recursive: true });
for (const [id, meta] of Object.entries(WORDMARK_META)) {
  if (!meta) {
    continue;
  }
  const rawSvg = await readFile(`src/assets/banks/wordmarks/${id}.svg`, "utf8");
  const lightPath = `banks/wordmarks/${id}.svg`;
  const lightSvg = meta.lightColor
    ? rawSvg.replaceAll("currentColor", meta.lightColor)
    : rawSvg;
  await writeFile(`${out}/${lightPath}`, lightSvg);
  lazyFiles.push(lightPath);
  if (meta.darkColor) {
    const darkPath = `banks/wordmarks/${id}-dark.svg`;
    await writeFile(
      `${out}/${darkPath}`,
      rawSvg.replaceAll("currentColor", meta.darkColor),
    );
    lazyFiles.push(darkPath);
  }
}

const shell = ["/", ...shellFiles.map((name) => "/" + name)];
await copyFile("web/landing/index.html", out + "/landing.html");
await copyFile("web/landing/demo.mp4", out + "/landing-demo.mp4");
const allowedPaths = new Set([
  ...shell,
  "/sw.js",
  "/landing.html",
  "/landing-demo.mp4",
  ...lazyFiles.map((name) => "/" + name),
]);
const worker = await readFile("web/sw.js", "utf8");
const hash = createHash("sha256").update(worker).update(JSON.stringify(shell));
for (const file of shellFiles) {
  hash.update(await readFile(out + "/" + file));
}
await writeFile(
  out + "/sw.js",
  'self.qrnow={CACHE:"qrnow-' +
    hash.digest("hex") +
    '", SHELL:' +
    JSON.stringify(shell) +
    "};\n" +
    worker,
);
console.log("Built " + out);

if (process.argv.includes("--serve")) {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: Number(process.env.PORT ?? 4173),
    async fetch(request) {
      const url = new URL(request.url);
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response(null, { status: 405 });
      }
      if (url.pathname === "/api/institutions") {
        const upstream = new URL(DIRECTORY_UPSTREAM_URL);
        for (const key of DIRECTORY_QUERY_PARAMS) {
          const value = url.searchParams.get(key);
          if (value) {
            upstream.searchParams.set(key, value);
          }
        }
        try {
          const response = await fetch(upstream, {
            redirect: "error",
            signal: AbortSignal.any([
              request.signal,
              AbortSignal.timeout(20_000),
            ]),
            headers: { "Cache-Control": "no-store, no-cache" },
          });
          const headers = new Headers({
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          });
          const retry = response.headers.get("Retry-After");
          if (retry) {
            headers.set("Retry-After", retry);
          }
          return new Response(response.body, {
            status: response.status,
            headers,
          });
        } catch {
          return new Response(null, { status: 502 });
        }
      }
      if (!allowedPaths.has(url.pathname)) {
        return new Response(null, { status: 404 });
      }
      const file = Bun.file(
        out + (url.pathname === "/" ? "/index.html" : url.pathname),
      );
      const ua = request.headers.get("user-agent") ?? "";
      const needsLegacyWasmCsp = /OS 1[0-5]_|Version\/1[0-5]\./.test(ua);
      const csp = needsLegacyWasmCsp
        ? "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'"
        : "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'";
      return new Response(request.method === "HEAD" ? null : file, {
        headers: {
          "Content-Type": file.type,
          "Cache-Control": "no-cache",
          Vary: "User-Agent",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": csp,
        },
      });
    },
  });
  console.log(server.url.href);
}
