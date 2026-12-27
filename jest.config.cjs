module.exports = {
  setupFilesAfterEnv: ["<rootDir>/tests/ui/setup.ts"],
  roots: ["<rootDir>/tests/ui"],
  testMatch: ["**/*.smoke.tsx"],
  transform: { "^.+\\.[jt]sx?$": "<rootDir>/tests/ui/transform.cjs" },
  transformIgnorePatterns: ["node_modules/(?!(@react-navigation|nanoid|use-latest-callback)/)"],
  moduleNameMapper: {
    "\\.(svg|png|webp|jpg)\\.qrnow$": "<rootDir>/tests/ui/svg.cjs",
    "^nitro-ui-renderer(/hybrids)?$": "<rootDir>/tests/ui/renderer.tsx",
    "^nitro-ui-navigation$": "<rootDir>/tests/ui/navigation.tsx",
    "^nitro-links$": "<rootDir>/tests/ui/store.ts",
    "^app-librarystore$": "<rootDir>/tests/ui/store.ts",
  },
};
