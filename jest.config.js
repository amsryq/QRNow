module.exports = {
  preset: "@react-native/jest-preset",
  setupFilesAfterEnv: ["<rootDir>/tests/ui/setup.ts"],
  roots: ["<rootDir>/tests/ui"],
  testMatch: ["**/*.smoke.tsx"],
  haste: {
    defaultPlatform: "android",
    platforms: ["android", "ios", "native"],
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native|@lodev09|@react-navigation|@react-native-community|use-latest-callback|use-sync-external-store|nanoid|color|query-string|decode-uri-component|split-on-first|filter-obj|escape-string-regexp))",
  ],
  moduleNameMapper: { "\\.svg$": "<rootDir>/tests/ui/svg.js" },
};
