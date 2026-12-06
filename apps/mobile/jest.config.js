module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|expo-router|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css|@gluestack-ui/.*|@react-aria/.*|@react-stately/.*|@react-types/.*|react-aria|react-stately|tailwind-variants|react-native-svg))",
  ],
  collectCoverageFrom: ["src/**/*.{ts,tsx}"],
};
