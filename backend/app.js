require("dotenv").config();
const express = require("express");
const http = require("node:http");
const { Server } = require("socket.io");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { read, write } = require("./store");
const { authenticateToken } = require("./middlewares/auth");
const { authorizeRoles } = require("./middlewares/authorize");
const { createCourseWatcher } = require("./services/courseWatcher");
const logger = require("./middlewares/logger");
const { validateCourse } = require("./middlewares/validateCourse");
const { errorHandler } = require("./middlewares/errorHandler");
const courseController = require("./controllers/course-controller");
const departmentController = require("./controllers/department-controller");
const roomController = require("./controllers/room-controller");
const teacherController = require("./controllers/teacher-controller");
const { validateResourceId } = require("./middlewares/validateResourceId");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");
const path = require("node:path");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET to a random value at least 32 characters long.");
}
const app = express();
const origins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || "http://localhost:3001")
  .split(",").map((origin) => origin.trim()).filter(Boolean);
app.use(cors({
  origin: origins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
const server = http.createServer(app);
const deployed = Boolean(process.env.VERCEL);
const io = new Server(server, {
  cors: { origin: origins, methods: ["GET", "POST"] },
  ...(deployed ? {
    transports: ["websocket"],
    allowRequest: (req, done) => done(null, !req.headers.origin || origins.includes(req.headers.origin)),
  } : {}),
});
if (deployed) {
  // Poll only actively viewed courses, on each instance with socket subscribers.
  // An HTTP update and its subscribed browsers can be on different Vercel instances.
  const Course = require("./models/Course");
  const connectDB = require("./config/db");
  const watcher = createCourseWatcher({
    read: async ids => {
      await connectDB();
      return Course.find({ id: { $in: ids.map(Number) } })
        .select("-_id id title updatedAt").maxTimeMS(4000).lean();
    },
    readIds: () => [...io.sockets.adapter.rooms.keys()]
      .filter(room => /^course-[1-9]\d*$/.test(room)).map(room => room.slice(7)),
    emit: event => io.to(`course-${event.courseId}`).emit("courseUpdated", event),
    onError: () => console.warn("Course live updates temporarily unavailable"),
  });
  io.use((socket, next) => {
    try {
      const payload = jwt.verify(socket.handshake.auth?.token || "", process.env.JWT_SECRET);
      if (!["admin", "teacher", "student"].includes(payload.role)) throw new Error();
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });
  io.sockets.adapter.on("create-room", room => {
    if (room.startsWith("course-")) watcher.start();
  });
  io.sockets.adapter.on("delete-room", room => {
    if (room.startsWith("course-")) watcher.forget(room.slice(7));
    if (![...io.sockets.adapter.rooms.keys()].some(name => name.startsWith("course-"))) watcher.stop();
  });
  server.on("close", () => watcher.stop());
}
io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  socket.on("joinCourse", (courseId, acknowledge) => {
    // Accept a course identifier only, never an arbitrary room name or object.
    if (!["string", "number"].includes(typeof courseId)
        || !/^[1-9]\d{0,15}$/.test(String(courseId))
        || !Number.isSafeInteger(Number(courseId))
        || (socket.rooms.size >= 9 && !socket.rooms.has(`course-${courseId}`))) {
      if (typeof acknowledge === "function") acknowledge({ ok: false });
      return;
    }
    socket.join(`course-${courseId}`);
    if (typeof acknowledge === "function") acknowledge({ ok: true });
  });
  // A newly joined or reconnected tab can have missed a room broadcast.
  // Let the course page reconcile its authorized catalogue over this same socket.
  let lastCatalogueSync = 0;
  socket.on("syncCourses", async (acknowledge) => {
    if (typeof acknowledge !== "function") return;
    const now = Date.now();
    if (now - lastCatalogueSync < 2000) return acknowledge({ ok: false });
    lastCatalogueSync = now;
    try {
      const payload = jwt.verify(socket.handshake.auth?.token || "", process.env.JWT_SECRET);
      if (!["admin", "teacher", "student"].includes(payload.role)) return acknowledge({ ok: false });
      if (deployed) await require("./config/db")();
      const filter = payload.role === "teacher" ? { teacher: payload.username } : {};
      const rows = await require("./models/Course").find(filter).sort({ id: 1 })
        .select("-_id id updatedAt").maxTimeMS(3000).lean();
      acknowledge({ ok: true, revisions: rows.map(course => [String(course.id), course.updatedAt?.toISOString() ?? ""]) });
    } catch {
      acknowledge({ ok: false });
    }
  });
  socket.on("disconnect", () => console.log("Socket disconnected:", socket.id));
});
app.set("io", io);
app.set("httpServer", server);

app.use("/api/assessments", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "32kb" }));
app.use(logger);
const publicUser = ({ id, username, role }) => ({ id, username, role });
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const validText = (value) => typeof value === "string" && value.trim().length > 0;

// Vercel imports this app without running the standalone startup below.
// Await one shared connection before routes issue database queries.
if (process.env.VERCEL) {
  app.use((req, res, next) => {
    if (!/^\/(?:api(?:\/|$)|auth(?:\/|$)|students|teachers|courses|departments|rooms)/.test(req.path)
        || req.path.startsWith("/api-docs")) return next();
    require("./config/db")().then(() => next()).catch(next);
  });
}

app.post(["/auth/register", "/api/auth/register"], (_req, res) => {
  res.status(403).json({ message: "Public registration is disabled. Accounts are managed in MongoDB." });
});

app.post(["/auth/login", "/api/auth/login"], asyncRoute(async (req, res) => {
  const { username, password } = req.body || {};
  if (!validText(username) || !validText(password)) return res.status(400).json({ message: "Username and password are required" });
  const User = require("./models/User");
  const user = await User.findOne({ username: username.trim() }).collation({ locale: "en", strength: 2 });
  if (!user) return res.status(401).json({ message: "Invalid username or password" });
  if (!(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ message: "Invalid username or password" });
  const token = jwt.sign(
    { sub: String(user.id), username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1m" }
  );
  return res.json({ token, user: publicUser(user) });
}));

app.use(["/students", "/api/students"], require("./routes/student-routes"));
app.get(["/teachers", "/api/teachers"], authenticateToken, asyncRoute(teacherController.getTeachers));
app.post(["/teachers", "/api/teachers"], authenticateToken, authorizeRoles("admin"), asyncRoute(teacherController.createTeacher));
app.get(["/teachers/:id", "/api/teachers/:id"], authenticateToken, validateResourceId, asyncRoute(teacherController.getTeacherById));
app.put(["/teachers/:id", "/api/teachers/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(teacherController.updateTeacher));
app.patch(["/teachers/:id", "/api/teachers/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(teacherController.updateTeacher));
app.delete(["/teachers/:id", "/api/teachers/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(teacherController.deleteTeacher));
app.get(["/courses", "/api/courses"], authenticateToken, asyncRoute(courseController.getCourses));
app.get("/api/rooms", authenticateToken, asyncRoute(roomController.getRooms));
app.post("/api/rooms", authenticateToken, authorizeRoles("admin"), asyncRoute(roomController.createRoom));
app.get("/api/rooms/:id", authenticateToken, validateResourceId, asyncRoute(roomController.getRoomById));
app.put("/api/rooms/:id", authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(roomController.updateRoom));
app.patch("/api/rooms/:id", authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(roomController.updateRoom));
app.delete("/api/rooms/:id", authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(roomController.deleteRoom));
app.get(["/me/courses", "/api/me/courses"], authenticateToken, authorizeRoles("student"), asyncRoute(async (req, res) => {
  const user = await require("./models/User").findOne({ id: Number(req.user.id), role: "student" }).lean();
  if (!user) return res.status(404).json({ message: "Student account not found" });
  res.json({ courseIds: user.courseIds || [] });
}));
app.put(["/me/courses", "/api/me/courses"], authenticateToken, authorizeRoles("student"), asyncRoute(async (req, res) => {
  const { courseIds } = req.body || {};
  if (!Array.isArray(courseIds) || courseIds.some((id) =>
    typeof id !== "string" || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))
  )) {
    return res.status(400).json({ message: "courseIds must be an array of course IDs" });
  }
  const uniqueIds = [...new Set(courseIds)];
  const Course = require("./models/Course");
  const existingCourses = await Course.find({ id: { $in: uniqueIds.map(Number) } }).select("id").lean();
  if (existingCourses.length !== uniqueIds.length ||
      existingCourses.some((course) => !Number.isSafeInteger(Number(course.id)))) {
    return res.status(400).json({ message: "One or more selected courses do not exist" });
  }
  const User = require("./models/User");
  const user = await User.findOneAndUpdate(
    { id: Number(req.user.id), role: "student" },
    { $set: { courseIds: uniqueIds } },
    { new: true }
  );
  if (!user) return res.status(404).json({ message: "Student account not found" });
  res.json({ courseIds: uniqueIds });
}));
app.get(["/courses/:id", "/api/courses/:id"], authenticateToken, asyncRoute(courseController.getCourseById));
app.post(["/courses", "/api/courses"], authenticateToken, authorizeRoles("admin"), validateCourse, asyncRoute(courseController.createCourse));
app.put(["/courses/:id", "/api/courses/:id"], authenticateToken, authorizeRoles("admin"), validateCourse, asyncRoute(courseController.updateCourse));
app.patch(["/courses/:id", "/api/courses/:id"], authenticateToken, authorizeRoles("admin"), validateCourse, asyncRoute(courseController.updateCourse));
app.delete(["/courses/:id", "/api/courses/:id"], authenticateToken, authorizeRoles("admin"), asyncRoute(courseController.deleteCourse));

app.get(["/departments", "/api/departments"], authenticateToken, asyncRoute(departmentController.getDepartments));
app.post(["/departments", "/api/departments"], authenticateToken, authorizeRoles("admin"), asyncRoute(departmentController.createDepartment));
app.get(["/departments/:id", "/api/departments/:id"], authenticateToken, validateResourceId, asyncRoute(departmentController.getDepartmentById));
app.put(["/departments/:id", "/api/departments/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(departmentController.updateDepartment));
app.patch(["/departments/:id", "/api/departments/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(departmentController.updateDepartment));
app.delete(["/departments/:id", "/api/departments/:id"], authenticateToken, authorizeRoles("admin"), validateResourceId, asyncRoute(departmentController.deleteDepartment));

app.use("/api/ai", require("./routes/aiRoutes"));
app.use("/api/assessments", require("./routes/assessmentRoutes"));
app.use("/api/academic", require("./routes/academicRoutes"));
app.use("/api/planner", require("./routes/plannerRoutes"));
app.use("/api/attendance", require("./routes/attendanceRoutes"));
app.use("/api/course-selections", require("./routes/courseSelectionRoutes"));

const openapiPath = path.join(__dirname, "swagger", "openapi.yaml");
const swaggerDocument = YAML.load(openapiPath);
// Use this deployment for Try it out instead of the local development server.
swaggerDocument.servers = [{ url: "/", description: "Current API deployment" }];
app.get(["/openapi.yaml", "/api-docs/openapi.yaml"], (_req, res) => res.sendFile(openapiPath));
app.get("/", (_req, res) => res.redirect(302, "/api-docs/"));
app.get("/api-docs/openapi.json", (_req, res) => res.json(swaggerDocument));
// Explicit asset routes avoid the Vercel fallback serving HTML for JS/CSS URLs.
const swaggerAssets = {
  "swagger-ui.css": require.resolve("swagger-ui-dist/swagger-ui.css"),
  "swagger-ui-bundle.js": require.resolve("swagger-ui-dist/swagger-ui-bundle.js"),
  "swagger-ui-standalone-preset.js": require.resolve("swagger-ui-dist/swagger-ui-standalone-preset.js"),
  "favicon-16x16.png": require.resolve("swagger-ui-dist/favicon-16x16.png"),
  "favicon-32x32.png": require.resolve("swagger-ui-dist/favicon-32x32.png"),
};
for (const [asset, assetPath] of Object.entries(swaggerAssets)) {
  app.get(`/api-docs/${asset}`, (_req, res) => res.sendFile(assetPath));
}
app.get("/api-docs/swagger-ui-init.js", (_req, res) => {
  res.type("application/javascript").send(`window.onload = function () {
    window.ui = SwaggerUIBundle({url: '/api-docs/openapi.json', dom_id: '#swagger-ui',
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
      layout: 'StandaloneLayout', docExpansion: 'none', filter: true});
  };`);
});
app.use("/api-docs", swaggerUi.setup(swaggerDocument, {
  docExpansion: "none",
  tagsSorter: "alpha",
  operationsSorter: "alpha",
  filter: true,
}));
app.get("/api/demo-error", (_req, _res, next) => next(new Error("Жишээ серверийн алдаа")));
app.use((req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` }));
app.use(errorHandler);
// Vercel detects app.js as the entrypoint. Export the HTTP server so upgrades
// reach Socket.IO instead of falling through to Express' HTTP 404 handler.
if (deployed) {
  server.expressApp = app;
  module.exports = server;
} else {
  module.exports = app;
}
