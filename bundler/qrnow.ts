import { resolve, dirname } from "node:path";
import sharp from "sharp";
import type { BundlerPluginFactory } from "nitro-ui-bundler";

const root = resolve(import.meta.dirname, "..");
const qrnow: BundlerPluginFactory = ({ mode }) => ({
  name: "qrnow-host",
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
        : 192;
    const bytes = await sharp(file, { density: 288 })
      .resize(size, size, { fit: "inside" })
      .png()
      .toBuffer();
    const helper = JSON.stringify(resolve(root, "src/host/assets.tsx"));
    return {
      moduleType: "js",
      code:
        "import { asset } from " +
        helper +
        ";export default asset('" +
        bytes.toString("base64") +
        "'," +
        svg +
        ")",
    };
  },
});
export default qrnow;
