// oxlint-disable-next-line typescript/no-require-imports -- Jest loads transformers as CommonJS.
const { transformSync } = require("esbuild");
exports.process = (source, filename) => transformSync(source, {
  loader: filename.endsWith(".tsx") ? "tsx" : "ts",
  format: "cjs", jsx: "automatic", target: "node22", sourcemap: "inline", sourcefile: filename,
});
