function assertTestDatabaseUri(uri) {
  let url;
  try { url = new URL(uri); } catch { throw new Error("Set MONGODB_TEST_URI to a local university_test database"); }
  if (url.protocol !== "mongodb:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      || url.pathname !== "/university_test" || url.searchParams.has("replicaSet")) {
    throw new Error("Integration tests require a local MongoDB database named university_test; production/Atlas connections are refused");
  }
  return uri;
}
module.exports = { assertTestDatabaseUri };
