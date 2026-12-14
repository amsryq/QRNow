import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  options: { typeCheck: false },
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "dist/**",
    ".nitro/**",
    "**/nitrogen/generated/**",
    "ios/Pods/**",
    "**/build/**",
    ".agent/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".continue/**",
    ".cursor/**",
    ".gemini/**",
    ".opencode/**",
    ".pi/**",
    ".roo/**",
    ".windsurf/**",
  ],
});
