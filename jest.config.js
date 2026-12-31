/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/.test-dist'],
  testMatch: ['**/tests/**/*.test.js'],
  transform: {},
  injectGlobals: false,
  coverageProvider: 'v8',
  collectCoverageFrom: ['.test-dist/src/**/*.js'],
  coverageReporters: ['text', 'html', 'lcovonly'],
};
