module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^lucide-react-native$":
      "<rootDir>/../../node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|expo-router|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css|lucide-react-native|@gluestack-ui/.*|@react-aria/.*|@react-stately/.*|@react-types/.*|react-aria|react-stately|tailwind-variants|react-native-svg))",
  ],
  collectCoverageFrom: ["src/**/*.{ts,tsx}"],
};
