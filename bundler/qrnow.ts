import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import sharp from "sharp";
import type { BundlerPluginFactory } from "nitro-ui-bundler";

const FIXED_COLOR_ATTR = /\b(?:fill|stroke)="(?!none"|currentColor")[^"]+"/;

function splitHybridSvg(source: string): { fixed: string; tint: string } | null {
  if (!source.includes("currentColor") || !FIXED_COLOR_ATTR.test(source)) {
    return null;
  }
  const fixed = source.replaceAll(/\b(fill|stroke)="currentColor"/g, '$1="none"');
  const tint = source
    .replaceAll(/\b(fill|stroke)="(?!none"|currentColor")[^"]+"/g, '$1="none"')
    .replaceAll(/\b(fill|stroke)="currentColor"/g, '$1="#000000"');
  return { fixed, tint };
}

async function rasterizeWebp(
  input: string | Buffer,
  size: number,
): Promise<Buffer> {
  return sharp(input, { density: 288 })
    .resize(size, size, { fit: "inside" })
    .webp({ lossless: true })
    .toBuffer();
}

async function rasterizePngBase64(
  input: string | Buffer,
  size: number,
): Promise<string> {
  const bytes = await sharp(input, { density: 288 })
    .resize(size, size, { fit: "inside" })
    .png()
    .toBuffer();
  return bytes.toString("base64");
}

function resourceName(bytes: Buffer): string {
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  return `qrnow_${digest}`;
}

const root = resolve(import.meta.dirname, "..");
const qrnow: BundlerPluginFactory = ({ mode, platform }) => {
  const useAndroidResources =
    platform === "android" && process.argv.includes("--android-assets-dir");
  const emittedResources = new Set<string>();

  return {
    name: "qrnow-host",
    buildStart() {
      emittedResources.clear();
    },
    resolveId(id, importer) {
      if (!importer) {
        return null;
      }
      if (
        mode === "development" &&
        process.env.QRNOW_MAESTRO === "1" &&
        resolve(importer) === resolve(root, "src/index.tsx") &&
        id === "./AndroidApp"
      ) {
        return resolve(root, "tests/MaestroApp.tsx");
      }
      if (/\.(svg|jpg|png|webp)\.qrnow$/.test(id)) {
        return resolve(dirname(importer), id);
      }
      return null;
    },
    async load(id) {
      if (!id.endsWith(".qrnow")) {
        return null;
      }
      const file = id.slice(0, -6);
      this.addWatchFile(file);
      const svg = file.endsWith(".svg");
      const size =
        file.includes("Wordmark") ||
        file.includes("Logo") ||
        file.includes("wordmarks")
          ? 700
          : resolve(file, "..") === resolve(root, "src/assets/winkfold")
            ? 128
            : 192;
      const helper = JSON.stringify(resolve(root, "src/host/assets.tsx"));
      const emitDrawable = (bytes: Buffer): string => {
        const name = resourceName(bytes);
        if (!emittedResources.has(name)) {
          emittedResources.add(name);
          this.emitFile({
            type: "asset",
            fileName: `android/res/drawable-nodpi/${name}.webp`,
            source: bytes,
          });
        }
        return name;
      };
      if (svg) {
        const source = await readFile(file, "utf8");
        const layers = splitHybridSvg(source);
        if (layers) {
          if (useAndroidResources) {
            const [fixedBytes, tintBytes] = await Promise.all([
              rasterizeWebp(Buffer.from(layers.fixed), size),
              rasterizeWebp(Buffer.from(layers.tint), size),
            ]);
            const fixed = emitDrawable(fixedBytes);
            const tint = emitDrawable(tintBytes);
            return {
              moduleType: "js",
              code:
                "import { resourceAsset } from " +
                helper +
                ";export default resourceAsset('" +
                fixed +
                "',true,'" +
                tint +
                "')",
            };
          }
          const [fixed, tint] = await Promise.all([
            rasterizePngBase64(Buffer.from(layers.fixed), size),
            rasterizePngBase64(Buffer.from(layers.tint), size),
          ]);
          return {
            moduleType: "js",
            code:
              "import { asset } from " +
              helper +
              ";export default asset('" +
              fixed +
              "',true,'" +
              tint +
              "')",
          };
        }
      }
      if (useAndroidResources) {
        const name = emitDrawable(await rasterizeWebp(file, size));
        return {
          moduleType: "js",
          code:
            "import { resourceAsset } from " +
            helper +
            ";export default resourceAsset('" +
            name +
            "'," +
            svg +
            ")",
        };
      }
      const bytes = await rasterizePngBase64(file, size);
      return {
        moduleType: "js",
        code:
          "import { asset } from " +
          helper +
          ";export default asset('" +
          bytes +
          "'," +
          svg +
          ")",
      };
    },
  };
};
export default qrnow;
