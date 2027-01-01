import { build } from "esbuild";
import {
  mkdir,
  copyFile,
  readFile,
  writeFile,
  readdir,
} from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { LOGO_EXT, WORDMARK_META } from "./ui/bankAssets";

const out = "build/web";
await mkdir(out, { recursive: true });
await build({
  entryPoints: ["web/App.tsx"],
  outfile: out + "/app.js",
  bundle: true,
  minify: true,
  jsx: "automatic",
  platform: "browser",
  target: "safari16",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".webp": "dataurl" },
  plugins: [
    {
      name: "winkfold",
      setup(builder) {
        builder.onResolve({ filter: /\.webp\.qrnow$/ }, (args) => ({
          path: resolve(args.resolveDir, args.path.replace(/\.qrnow$/, "")),
        }));
      },
    },
  ],
});
const files = [
  "app.js",
  "index.html",
  "app.css",
  "manifest.webmanifest",
  "sql-wasm.wasm",
];
for (const file of files.slice(1)) {
  await copyFile(
    file.endsWith(".wasm") ? "node_modules/sql.js/dist/" + file : "web/" + file,
    out + "/" + file,
  );
}
for (const group of ["branding", "icons"]) {
  await mkdir(out + "/" + group, { recursive: true });
  for (const name of await readdir("src/assets/" + group)) {
    if (!name.endsWith(".svg")) {
      continue;
    }
    const path = group + "/" + name;
    await copyFile("src/assets/" + path, out + "/" + path);
    files.push(path);
  }
}
await mkdir(out + "/banks/logos", { recursive: true });
for (const [id, ext] of Object.entries(LOGO_EXT)) {
  const path = `banks/logos/${id}.${ext}`;
  await copyFile(`src/assets/${path}`, `${out}/${path}`);
  files.push(path);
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
  files.push(lightPath);
  if (meta.darkColor) {
    const darkPath = `banks/wordmarks/${id}-dark.svg`;
    await writeFile(
      `${out}/${darkPath}`,
      rawSvg.replaceAll("currentColor", meta.darkColor),
    );
    files.push(darkPath);
  }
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
  files.push(file);
}
const shell = ["/", ...files.map((name) => "/" + name)];
const worker = await readFile("web/sw.js", "utf8");
const hash = createHash("sha256").update(worker).update(JSON.stringify(shell));
for (const file of files) {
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
        const upstream = new URL("https://sedekah.je/api/institutions");
        for (const key of [
          "category",
          "mode",
          "page",
          "limit",
          "search",
          "state",
        ]) {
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
      if (!shell.includes(url.pathname) && url.pathname !== "/sw.js") {
        return new Response(null, { status: 404 });
      }
      const file = Bun.file(
        out + (url.pathname === "/" ? "/index.html" : url.pathname),
      );
      return new Response(request.method === "HEAD" ? null : file, {
        headers: {
          "Content-Type": file.type,
          "Cache-Control": "no-cache",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy":
            "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'",
        },
      });
    },
  });
  console.log(server.url.href);
}
