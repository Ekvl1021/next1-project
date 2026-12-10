const express = require("express");
const OpenAI = require("openai");
const Course = require("../models/Course");
const { authenticateToken } = require("../middlewares/auth");
const { askCourseAssistant, tasks, staffOnlyTasks } = require("../services/aiService");
const { createAiRateLimiter } = require("../services/aiRateLimiter");
const { authorizeRoles } = require("../middlewares/authorize");

function createAiRouter({ findCourse, makeClient, getConfig, consume = createAiRateLimiter(), recordUsage = entry => console.info("AI token usage", entry) } = {}) {
  const router = express.Router();
  router.use(authenticateToken, authorizeRoles("admin", "teacher", "student"));
  const lookup = findCourse || ((id) => Course.findOne({ id })
    .select("-_id id code title teacher schedule room credits year semester category sessions").lean());
  const config = getConfig || (() => ({ key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL }));
  const clientFactory = makeClient || (apiKey => new OpenAI({ apiKey, timeout: 20000, maxRetries: 0 }));
  router.post("/ask", async (req, res, next) => {
    const { courseId, task = "question" } = req.body || {};
    const message = req.body?.question ?? req.body?.message;
    if (typeof courseId !== "string" || !/^[1-9]\d*$/.test(courseId) || !Number.isSafeInteger(Number(courseId))
        || typeof task !== "string" || !Object.hasOwn(tasks, task)
        || typeof message !== "string" || !message.trim() || message.length > 2000) {
      return res.status(400).json({ message: "Хичээл, үйлдэл болон 1–2000 тэмдэгттэй асуулт оруулна уу." });
    }
    if (staffOnlyTasks.has(task) && !["admin", "teacher"].includes(req.user.role)) {
      const message = task === "lessonPlan"
        ? "Хичээлийн төлөвлөгөөг багш болон админ ашиглана."
        : "Даалгаврын санааг багш болон админ ашиглана.";
      return res.status(403).json({ message });
    }
    const { key, model } = config();
    if (!key?.trim() || !model?.trim()) {
      return res.status(503).json({ message: "AI туслахын серверийн тохиргоо хийгдээгүй байна." });
    }
    let course;
    try { course = await lookup(Number(courseId)); } catch (error) { return next(error); }
    if (!course) return res.status(404).json({ message: "Хичээл олдсонгүй." });
    if (req.user.role === "teacher" && course.teacher !== req.user.username) {
      return res.status(403).json({ message: "Багш зөвхөн өөрийн хичээлийн мэдээллийг ашиглана." });
    }
    const quota = consume(req.user.id);
    if (!quota.allowed) {
      return res.set("Retry-After", String(quota.retryAfter)).status(429)
        .json({ message: "Нэг минутанд 5 хүртэл AI хүсэлт илгээнэ. Түр хүлээгээд дахин оролдоно уу." });
    }
    try {
      const { answer, usage } = await askCourseAssistant({ client: clientFactory(key), model, task, message: message.trim(), course, role: req.user.role });
      if (usage) recordUsage({ userId: req.user.id, model, ...usage });
      return res.json({ answer, usage, courseId, task });
    } catch (error) {
      // Never expose provider error messages, headers, credentials or request context.
      if (error.status === 429) return res.status(429).json({ message: "AI үйлчилгээний хүсэлтийн хязгаарт хүрсэн. Дараа дахин оролдоно уу." });
      if (error.name === "APIConnectionTimeoutError") return res.status(504).json({ message: "AI хариу хүлээх хугацаа дууслаа. Дахин оролдоно уу." });
      return res.status(502).json({ message: "AI үйлчилгээнээс хариу авч чадсангүй. Дахин оролдоно уу." });
    }
  });
  return router;
}
module.exports = createAiRouter();
module.exports.createAiRouter = createAiRouter;
