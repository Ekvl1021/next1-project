// Launch a disposable MongoDB, run Lab C, and always stop the test processes.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const root = path.resolve(__dirname, "..");
const localBinary = path.resolve(root, "../../.local-tools/bin/mongod");
const binary = process.env.MONGOD_BINARY || (fs.existsSync(localBinary) ? localBinary : "mongod");
let mongo, jest, directory;
async function stop(child) {
  if (!child || !child.pid || child.exitCode !== null || child.signalCode) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  await exited;
}
async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  jest?.kill(signal); mongo?.kill(signal); process.exitCode = 1;
});
(async () => {
  try {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "edura-integration-"));
    const port = await freePort();
    mongo = spawn(binary, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port)], { stdio: ["ignore", "pipe", "pipe"] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Test MongoDB startup timed out")), 20000);
      const finish = fn => value => { clearTimeout(timer); fn(value); };
      mongo.once("error", finish(reject));
      mongo.once("exit", code => finish(reject)(new Error(`Test MongoDB exited: ${code}`)));
      mongo.stdout.on("data", data => { if (data.toString().includes("Waiting for connections")) finish(resolve)(); });
      mongo.stderr.on("data", data => process.stderr.write(data));
    });
    console.log("Using disposable local university_test database (production data is not used)");
    jest = spawn(process.execPath, [require.resolve("jest/bin/jest"), "--config", "jest.integration.config.cjs", "--runInBand"], {
      cwd: root,
      env: { ...process.env, MONGODB_TEST_URI: `mongodb://127.0.0.1:${port}/university_test` },
      stdio: "inherit",
    });
    const [code] = await once(jest, "exit");
    process.exitCode = code ?? 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await stop(jest);
    await stop(mongo);
    if (directory) fs.rmSync(directory, { recursive: true, force: true });
    console.log("Temporary test database and server processes cleaned up");
  }
})();
