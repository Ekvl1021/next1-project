module.exports = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/services/**/*.test.js"],
  clearMocks: true,
  collectCoverageFrom: ["services/courseService.js"],
};
