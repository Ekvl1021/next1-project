const entry = require("./app");
const app = entry.expressApp || entry;
const { read } = require("./store");
const server = app.get("httpServer");
const port = Number(process.env.PORT || 3002);
if (require.main === module) {
  require("./config/db")().then(async () => {
    const User = require("./models/User");
    await User.init();
    const accountCount = await User.countDocuments();
    if (accountCount === 0) {
      const accounts = await read("users.json");
      await User.insertMany(accounts);
      console.log("MongoDB accounts seeded from data/users.json");
    }
    await require("./models/Assessment").Submission.init();
    await require("./models/Student").init();
    await require("./models/Counter").init();
    await require("./models/Counter").updateOne({ _id: "students" }, { $setOnInsert: { value: 0 } }, { upsert: true });
    server.listen(port, "0.0.0.0", () => console.log(`API + Socket.IO: http://localhost:${port}; Swagger: http://localhost:${port}/api-docs/`));
  }).catch(async (error) => {
    console.error("Startup failed:", error.message);
    await require("mongoose").disconnect();
    process.exitCode = 1;
  });
}
// Vercel needs the HTTP server to receive WebSocket upgrade requests.
module.exports = process.env.VERCEL ? server : app;
