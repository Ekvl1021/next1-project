const { createAiRateLimiter } = require("./aiRateLimiter");
test("Rate limit хугацаа дуусахад хүсэлт дахин зөвшөөрнө", () => {
  let time = 1000;
  const consume = createAiRateLimiter({ now: () => time, limit: 2, windowMs: 60000 });
  expect(consume("student1").allowed).toBe(true);
  expect(consume("student1").allowed).toBe(true);
  expect(consume("student1")).toEqual({ allowed: false, retryAfter: 60 });
  expect(consume("student2").allowed).toBe(true);
  time += 60000;
  expect(consume("student1").allowed).toBe(true);
});
test("Bucket тоог хязгаарлаж, хуучин bucket-уудыг цэвэрлэнэ", () => {
  let time = 0;
  const consume = createAiRateLimiter({ now: () => time, maxUsers: 1 });
  expect(consume("first").allowed).toBe(true);
  expect(consume("second").allowed).toBe(false);
  time = 60000;
  expect(consume("second").allowed).toBe(true);
});
