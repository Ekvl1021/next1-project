const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const { createAiRouter } = require("../routes/aiRoutes");
const { askAI, askCourseAssistant } = require("./aiService");
process.env.JWT_SECRET = "ai-unit-test-secret-at-least-thirty-two-characters";
const bearer = role => `Bearer ${jwt.sign({ sub: "1", username: role, role }, process.env.JWT_SECRET)}`;
let app, findCourse, makeClient, create, getConfig, recordUsage;
beforeEach(() => {
  create = jest.fn().mockResolvedValue({
    status: "completed",
    output_text: "Веб систем хичээлийн гол сэдэв нь HTTP хүсэлт, REST API, өгөгдөл солилцох аргууд болон сервер-үйлчлүүлэгчийн архитектур юм. Эдгээр ойлголтыг практик жишээ, API чиглүүлэгч, алдааны зохицуулалт дээр суурилан судална.",
  });
  findCourse = jest.fn().mockResolvedValue({ id: 42, title: "Веб систем", teacher: "teacher", credits: 3 });
  makeClient = jest.fn().mockReturnValue({ responses: { create } });
  getConfig = jest.fn().mockReturnValue({ key: "test-private-key", model: "test-model" });
  recordUsage = jest.fn();
  app = express(); app.use(express.json()); app.use("/api/ai", createAiRouter({ findCourse, makeClient, getConfig, recordUsage }));
});
const send = (role = "admin", body = { courseId: "42", task: "summary", message: "Хураангуйлна уу" }) =>
  request(app).post("/api/ai/ask").set("Authorization", bearer(role)).send(body);

test("AI route нэвтрэлт шаарддаг", async () => {
  expect((await request(app).post("/api/ai/ask").send({})).status).toBe(401);
  expect(makeClient).not.toHaveBeenCalled();
});
test("Хичээлийн context-оор AI хариулт авна; key хариунд орохгүй", async () => {
  const response = await send(); expect(response.status).toBe(200);
  expect(response.body).toEqual({
    answer: "Веб систем хичээлийн гол сэдэв нь HTTP хүсэлт, REST API, өгөгдөл солилцох аргууд болон сервер-үйлчлүүлэгчийн архитектур юм. Эдгээр ойлголтыг практик жишээ, API чиглүүлэгч, алдааны зохицуулалт дээр суурилан судална.",
    usage: null,
    courseId: "42",
    task: "summary",
  });
  expect(findCourse).toHaveBeenCalledWith(42);
  expect(JSON.stringify(response.body)).not.toContain("test-private-key");
  const input = create.mock.calls[0][0];
  expect(input).toMatchObject({ model: "test-model", store: false, max_output_tokens: 500 });
  expect(input).not.toHaveProperty("tools");
  expect(JSON.parse(input.input).course.title).toBe("Веб систем");
});
test.each([
  ["Буруу courseId", { courseId: "bad", message: "Асуулт" }],
  ["Хоосон мессеж", { courseId: "42", message: " " }],
  ["2000 тэмдэгтээс урт мессеж", { courseId: "42", message: "x".repeat(2001) }],
  ["Course устгах task", { courseId: "42", message: "Асуулт", task: "deleteCourse" }],
  ["Прототипын task нэр", { courseId: "42", message: "Асуулт", task: "toString" }],
])("Буруу оролт: %s — API дуудахгүй", async (_caseName, body) => {
  expect((await send("admin", body)).status).toBe(400);
  expect(create).not.toHaveBeenCalled();
});
test("Түлхүүр/model байхгүй бол 503; provider дуудахгүй", async () => {
  getConfig.mockReturnValue({}); expect((await send()).status).toBe(503);
  expect(makeClient).not.toHaveBeenCalled();
});
test("Хичээл олдоогүй бол 404", async () => {
  findCourse.mockResolvedValue(null); expect((await send()).status).toBe(404);
  expect(create).not.toHaveBeenCalled();
});
test("Багш бусдын хичээлийн context ашиглахгүй", async () => {
  findCourse.mockResolvedValue({ id: 42, title: "Хичээл", teacher: "other-teacher" });
  expect((await send("teacher")).status).toBe(403); expect(create).not.toHaveBeenCalled();
});
test("Оюутанд багшийн даалгаврын санаа үүсгэх эрх өгөхгүй", async () => {
  expect((await send("student", { courseId: "42", task: "ideas", message: "Санаа өг" })).status).toBe(403);
  expect(create).not.toHaveBeenCalled();
});
test.each([[429, 429], [401, 502], [500, 502]])("Provider-ийн алдаа (%s) түлхүүр эсвэл дотоод текст задруулахгүй", async (upstream, status) => {
  create.mockRejectedValue(Object.assign(new Error("test-private-key sensitive provider message"), { status: upstream }));
  const response = await send(); expect(response.status).toBe(status);
  expect(JSON.stringify(response.body)).not.toContain("test-private-key");
  expect(JSON.stringify(response.body)).not.toContain("sensitive provider message");
});
test("Provider timeout-д 504", async () => {
  create.mockRejectedValue(Object.assign(new Error("timeout"), { name: "APIConnectionTimeoutError" }));
  expect((await send()).status).toBe(504);
});
test("Хоосон эсвэл тасарсан хариуг амжилттай гэж үзэхгүй", async () => {
  create.mockResolvedValue({ status: "incomplete", output_text: "Дутуу" });
  expect((await send()).status).toBe(502);
  create.mockResolvedValue({ output_text: " " }); expect((await send()).status).toBe(502);
});
test("Бүх task-д зөвхөн Responses API ашиглана; database write хэрэгсэлгүй", async () => {
  const client = { responses: { create } };
  await askCourseAssistant({ client, model: "test-model", task: "objectives", message: "Зорилго", course: { id: 42 } });
  expect(create.mock.calls[0][0].instructions).toContain("Database, бүртгэл, дүн, хуваарийг өөрчлөх эрхгүй");
});


test("askAI: mock client зөв асуултаар дуудагдана", async () => {
  const mockAI = { answer: jest.fn().mockResolvedValue("REST API нь HTTP протоколын дагуу URL болон HTTP аргуудыг ашиглан серверээс өгөгдөл авдаг, илгээдэг интерфэйс юм.") };
  await expect(askAI(mockAI, "REST API гэж юу вэ?")).resolves.toBe("REST API нь HTTP протоколын дагуу URL болон HTTP аргуудыг ашиглан серверээс өгөгдөл авдаг, илгээдэг интерфэйс юм.");
  expect(mockAI.answer).toHaveBeenCalledWith("REST API гэж юу вэ?");
});
test("askAI: хоосон асуултыг provider руу илгээхгүй", async () => {
  const mockAI = { answer: jest.fn() };
  await expect(askAI(mockAI, " ")).rejects.toThrow("Асуулт хоосон байна");
  await expect(askAI(mockAI, "x".repeat(2001))).rejects.toThrow("Асуулт хэт урт байна");
  expect(mockAI.answer).not.toHaveBeenCalled();
});
test("question талбарыг frontend-ээс авч хязгаар дотор API руу дамжуулна", async () => {
  const response = await send("student", { courseId: "42", question: "REST API гэж юу вэ?" });
  expect(response.status).toBe(200);
  expect(JSON.parse(create.mock.calls[0][0].input).question).toBe("REST API гэж юу вэ?");
});
test("Usage зөвхөн token тоонуудыг буцааж бүртгэнэ; key, асуулт log-д орохгүй", async () => {
  create.mockResolvedValue({ status: "completed", output_text: "REST API-д GET нь өгөгдөл авах, POST нь шинээр үүсгэх, PATCH нь хэсэгчлэн засах, DELETE нь устгах HTTP арга юм.", usage: {
    input_tokens: 12, output_tokens: 7, total_tokens: 19, secret: "test-private-key",
  } });
  const response = await send();
  expect(response.body.usage).toEqual({ input_tokens: 12, output_tokens: 7, total_tokens: 19 });
  expect(recordUsage).toHaveBeenCalledWith({ userId: "1", model: "test-model", input_tokens: 12, output_tokens: 7, total_tokens: 19 });
  expect(JSON.stringify(recordUsage.mock.calls)).not.toContain("test-private-key");
  expect(JSON.stringify(recordUsage.mock.calls)).not.toContain("Хураангуйлна уу");
});
test("Нэг хэрэглэгчийн зургаа дахь хүсэлт 429; API дахин дуудагдахгүй", async () => {
  for (let i = 0; i < 5; i++) expect((await send()).status).toBe(200);
  const response = await send(); expect(response.status).toBe(429);
  expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
  expect(create).toHaveBeenCalledTimes(5);
  const other = jwt.sign({ sub: "2", username: "other", role: "student" }, process.env.JWT_SECRET);
  expect((await request(app).post("/api/ai/ask").set("Authorization", `Bearer ${other}`).send({ courseId: "42", question: "Асуулт" })).status).toBe(200);
});

test.each([
  ["teacher", "lessonPlan", "хичээлийн төлөвлөгөөний ноорог"],
  ["admin", "lessonPlan", "хичээлийн төлөвлөгөөний ноорог"],
  ["teacher", "quiz", "багш хянаж ашиглах шалгалтын ноорог"],
  ["student", "quiz", "оюутны бие даан давтах дасгал"],
  ["teacher", "translate", "монгол хэл рүү орчуул"],
  ["student", "translate", "монгол хэл рүү орчуул"],
  ["student", "recommend", "сурах материал санал болго"],
  ["teacher", "recommend", "сурах материал санал болго"],
])("%s: %s сонголтыг тусгай заавраар гүйцэтгэнэ", async (role, task, instruction) => {
  const question = "JavaScript runs in the browser.";
  const response = await send(role, { courseId: "42", task, question });
  expect(response.status).toBe(200);
  expect(response.body.task).toBe(task);
  const request = create.mock.calls[0][0];
  expect(request.instructions).toContain(instruction);
  expect(request.store).toBe(false);
  const payload = JSON.parse(request.input);
  expect(payload.question).toBe(question);
  if (task === "translate" || task === "quiz") expect(payload).not.toHaveProperty("course");
});

test("Оюутан багшийн хичээлийн төлөвлөгөөг ашиглахгүй", async () => {
  expect((await send("student", { courseId: "42", task: "lessonPlan", question: "Төлөвлөгөө гарга" })).status).toBe(403);
  expect(findCourse).not.toHaveBeenCalled();
  expect(makeClient).not.toHaveBeenCalled();
});

test("Шинэ сонголтын хувьд багшийн хичээлд хандах эрх хэвээр үйлчилнэ", async () => {
  findCourse.mockResolvedValue({ id: 42, title: "Хичээл", teacher: "other-teacher" });
  expect((await send("teacher", { courseId: "42", task: "lessonPlan", question: "Төлөвлөгөө гарга" })).status).toBe(403);
  expect(create).not.toHaveBeenCalled();
});

test("Хураангуйлал эх материалыг дамжуулна, хичээлийн багшийн нэр болон нэмэлт хувийн талбарыг дамжуулахгүй", async () => {
  findCourse.mockResolvedValue({ id: 42, title: "Веб систем", teacher: "teacher", email: "private@example.com", credits: 3 });
  expect((await send("student", { courseId: "42", task: "summary", question: "A browser renders HTML." })).status).toBe(200);
  const request = create.mock.calls[0][0];
  expect(request.instructions).toContain("оруулсан эх материалыг");
  expect(JSON.parse(request.input)).toEqual({
    course: { title: "Веб систем", credits: 3 },
    question: "A browser renders HTML.",
  });
});
