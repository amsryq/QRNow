module.exports = {
  setupFilesAfterEnv: ["<rootDir>/tests/ui/setup.ts"],
  roots: ["<rootDir>/tests/ui"],
  testMatch: ["**/*.smoke.tsx"],
  transform: { "^.+\\.[jt]sx?$": "<rootDir>/tests/ui/transform.cjs" },
  transformIgnorePatterns: ["node_modules/(?!(@react-navigation|nanoid|use-latest-callback)/)"],
  moduleNameMapper: {
    "\\.(svg|png|webp|jpg)\\.qrnow$": "<rootDir>/tests/ui/mocks/svg.cjs",
    "^nitro-ui-renderer(/hybrids)?$": "<rootDir>/tests/ui/mocks/renderer.tsx",
    "^nitro-ui-navigation$": "<rootDir>/tests/ui/mocks/navigation.tsx",
    "^nitro-links$": "<rootDir>/tests/ui/mocks/store.ts",
    "^app-librarystore$": "<rootDir>/tests/ui/mocks/store.ts",
  },
};
