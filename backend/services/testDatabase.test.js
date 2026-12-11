const { assertTestDatabaseUri } = require("../tests/helpers/testDatabase");
describe("Integration database хамгаалалт", () => {
  test("Локал university_test сан зөвшөөрнө", () => {
    const uri = "mongodb://127.0.0.1:27119/university_test";
    expect(assertTestDatabaseUri(uri)).toBe(uri);
  });
  test.each([
    undefined,
    "mongodb://127.0.0.1:27017/universityDb",
    "mongodb+srv://cluster.example/university_test",
    "mongodb://production.example/university_test",
    "mongodb://127.0.0.1:27017/university_test_other",
    "mongodb://127.0.0.1:27017/university_test?replicaSet=production",
  ])("Тестийн бус URI-г холбогдохоос өмнө хориглоно: %s", uri => {
    expect(() => assertTestDatabaseUri(uri)).toThrow();
  });
});
