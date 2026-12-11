const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env.test"), quiet: true });
const { assertTestDatabaseUri } = require("./helpers/testDatabase");
// Validate before importing the app, connecting, seeding, or deleting anything.
const uri = assertTestDatabaseUri(process.env.MONGODB_TEST_URI);
process.env.JWT_SECRET = "integration-only-secret-at-least-32-characters";
process.env.CORS_ORIGINS = "http://localhost:3001";
delete process.env.VERCEL;
const request = require("supertest");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { io: connectSocket } = require("socket.io-client");
const app = require("../app");
const Course = require("../models/Course");
const User = require("../models/User");
const Selection = require("../models/CourseSelection");
const server = app.get("httpServer");
const io = app.get("io");
let base;
const clients = new Set();
const token = (role, id) => jwt.sign({ sub: String(id), username: role, role }, process.env.JWT_SECRET, { expiresIn: "5m" });
const admin = token("admin", 1), student = token("student", 2);
const auth = (method, route, bearer = admin) => request(server)[method](route).set("Authorization", `Bearer ${bearer}`);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function once(emitter, event) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { emitter.off(event, handler); reject(new Error(`Timed out: ${event}`)); }, 3000);
    const handler = data => { clearTimeout(timeout); resolve(data); };
    emitter.once(event, handler);
  });
}
async function join(courseId, bearer) {
  const client = connectSocket(base, { transports: ["websocket"], auth: { token: bearer }, reconnection: false, autoConnect: false });
  clients.add(client);
  const connected = once(client, "connect");
  client.connect();
  await connected;
  const joined = await client.timeout(3000).emitWithAck("joinCourse", String(courseId));
  expect(joined).toEqual({ ok: true });
  expect(io.sockets.sockets.get(client.id).rooms.has(`course-${courseId}`)).toBe(true);
  return client;
}

beforeAll(async () => {
  // MongoDB driver runtime detection needs an explicit OS adapter inside Jest.
  // https://jira.mongodb.org/browse/NODE-7832
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000, runtimeAdapters: { os: require("node:os") } });
  await Promise.all([Course.init(), User.init(), Selection.init()]);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(async () => {
  assertTestDatabaseUri(uri);
  await Promise.all([Course.deleteMany({}), User.deleteMany({}), Selection.deleteMany({})]);
  await User.create([
    { id: 1, username: "admin", role: "admin", passwordHash: bcrypt.hashSync("TestAdmin123!", 4) },
    { id: 2, username: "student", role: "student", passwordHash: bcrypt.hashSync("TestStudent123!", 4) },
  ]);
  await Course.create([42, 43].map(id => ({ id, title: `Тестийн хичээл ${id}`, teacher: "teacher", schedule: "Monday 10:20", room: `TEST-${id}` })));
});
afterEach(async () => {
  for (const client of clients) { client.removeAllListeners(); client.disconnect(); }
  clients.clear();
  // A round trip lets Engine.IO process close packets before the next test.
  await delay(30);
});
afterAll(async () => {
  for (const client of clients) client.disconnect();
  await new Promise(resolve => io.close(resolve));
  if (mongoose.connection.readyState === 1) {
    assertTestDatabaseUri(uri);
    if (mongoose.connection.name !== "university_test") throw new Error("Refusing cleanup outside university_test");
    await Promise.all([Course.deleteMany({}), User.deleteMany({}), Selection.deleteMany({})]);
  }
  await mongoose.disconnect();
  expect(server.listening).toBe(false);
  expect(io.engine.clientsCount).toBe(0);
});

test("REST: JWT-тай GET /api/courses нь database-ийн жагсаалт буцаана", async () => {
  const response = await auth("get", "/api/courses");
  expect(response.status).toBe(200);
  expect(Array.isArray(response.body)).toBe(true);
  expect(response.body.map(course => course.id)).toEqual(["42", "43"]);
  expect(response.headers["cache-control"]).toBe("private, no-store");
});
test("Middleware: token байхгүй, буруу болон хугацаа дууссан үед 401", async () => {
  expect((await request(app).get("/api/courses")).status).toBe(401);
  expect((await auth("get", "/api/courses", "invalid")).status).toBe(401);
  const expired = jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: -1 });
  expect((await auth("get", "/api/courses", expired)).status).toBe(401);
});
test("Login: seed хэрэглэгчийн password шалгаж token буцаана", async () => {
  const response = await request(app).post("/api/auth/login").send({ username: "admin", password: "TestAdmin123!" });
  expect(response.status).toBe(200);
  expect(jwt.verify(response.body.token, process.env.JWT_SECRET).role).toBe("admin");
});
test("Persistence: PATCH хадгалагдаж дараагийн GET-д харагдана", async () => {
  const response = await auth("patch", "/api/courses/42").send({ title: "Шинэ нэр" });
  expect(response.status).toBe(200);
  expect((await Course.findOne({ id: 42 })).title).toBe("Шинэ нэр");
  expect((await auth("get", "/api/courses/42")).body.title).toBe("Шинэ нэр");
});
test("Validation ба эрх: буруу өгөгдөл, student update database өөрчлөхгүй", async () => {
  expect((await auth("patch", "/api/courses/42").send({ title: "" })).status).toBe(400);
  expect((await auth("patch", "/api/courses/42", student).send({ title: "Хориотой" })).status).toBe(403);
  expect((await Course.findOne({ id: 42 })).title).toBe("Тестийн хичээл 42");
});
test("Socket.IO: ижил room-ийн хоёр клиент update авна, өөр room авахгүй", async () => {
  const first = await join(42), second = await join(42), other = await join(43);
  const wrongRoom = jest.fn(); other.on("courseUpdated", wrongRoom);
  const received = Promise.all([once(first, "courseUpdated"), once(second, "courseUpdated")]);
  expect((await auth("patch", "/api/courses/42").send({ title: "Шууд шинэ нэр" })).status).toBe(200);
  const events = await received;
  for (const event of events) expect(event).toEqual({ courseId: "42", title: "Шууд шинэ нэр", message: "Хичээлийн мэдээлэл шинэчлэгдлээ" });
  expect((await Course.findOne({ id: 42 })).title).toBe("Шууд шинэ нэр");
  await delay(150); expect(wrongRoom).not.toHaveBeenCalled();
});
test("Socket.IO: хоцорсон өөрчлөлт хоёр браузерын session-д WebSocket-оор илэрнэ", async () => {
  const oldCourses = (await auth("get", "/api/courses")).body;
  const first = await join(43, admin);
  const second = await join(43, student);
  const anonymous = await join(43);
  expect(await anonymous.timeout(3000).emitWithAck("syncCourses")).toEqual({ ok: false });
  const patch = await auth("patch", "/api/courses/42").send({ title: "Шинэ хувилбар" });
  expect(patch.status).toBe(200);
  expect(patch.body.updatedAt).not.toBe(oldCourses[0].updatedAt);
  const [a, b] = await Promise.all([first, second].map(client => client.timeout(3000).emitWithAck("syncCourses")));
  expect(a).toEqual(b);
  expect(a).toEqual({ ok: true, revisions: [["42", patch.body.updatedAt], ["43", oldCourses[1].updatedAt]] });
});

test("Socket.IO: амжилтгүй update event илгээхгүй", async () => {
  const client = await join(42), received = jest.fn(); client.on("courseUpdated", received);
  expect((await auth("patch", "/api/courses/42").send({ title: "" })).status).toBe(400);
  expect((await auth("patch", "/api/courses/9999").send({ title: "Байхгүй" })).status).toBe(404);
  await delay(150); expect(received).not.toHaveBeenCalled();
});
test("Socket.IO: disconnect хийхэд room болон connection цэвэрлэгдэнэ", async () => {
  const client = await join(42), id = client.id;
  const disconnected = once(io.sockets.sockets.get(id), "disconnect");
  client.disconnect(); await disconnected;
  expect(io.sockets.sockets.has(id)).toBe(false);
  expect(io.sockets.adapter.rooms.has("course-42")).toBe(false);
});
test("Зэрэгцээ 10 хүсэлт: database unique index-ээр нэг л сонголт үүснэ", async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, () => auth("post", "/api/course-selections", student).send({ courseId: "42" })));
  // Existing API is idempotent: repeated requests return the same selection.
  expect(responses.map(response => response.status)).toEqual(Array(10).fill(201));
  expect(new Set(responses.map(response => response.body.id)).size).toBe(1);
  expect(await Selection.countDocuments({ studentId: "2", courseId: "42" })).toBe(1);
  await expect(Selection.create({ studentId: "2", courseId: "42" })).rejects.toMatchObject({ code: 11000 });
});
