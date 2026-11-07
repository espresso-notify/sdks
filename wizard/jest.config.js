module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts'],
  // The text copies of project templates (fixtures) hold their own package.json files; they are data, never modules.
  modulePathIgnorePatterns: ['<rootDir>/fixtures/'],
};
