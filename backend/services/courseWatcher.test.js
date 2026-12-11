const { createCourseWatcher } = require("./courseWatcher");

test("Only changed, subscribed courses produce a room event from shared MongoDB state", async () => {
  let ids = ["42", "43"];
  const rows = new Map(ids.map(id => [id, { id, title: id, updatedAt: 1 }]));
  const read = jest.fn(async keys => keys.map(key => rows.get(key)));
  const emit = jest.fn();
  const watcher = createCourseWatcher({ read, readIds: () => ids, emit });
  await watcher.scan();
  expect(emit).not.toHaveBeenCalled();
  rows.set("42", { id: 42, title: "New title", updatedAt: 2 });
  await watcher.scan();
  expect(emit).toHaveBeenCalledTimes(1);
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ courseId: "42", title: "New title" }));
  await watcher.scan();
  expect(emit).toHaveBeenCalledTimes(1);
  ids = ["43"];
  rows.set("42", { id: 42, title: "Out of room", updatedAt: 3 });
  await watcher.scan();
  expect(read).toHaveBeenLastCalledWith(["43"]);
  expect(emit).toHaveBeenCalledTimes(1);
});
test("Stopping or losing all rooms clears the timer and unnecessary database queries", async () => {
  jest.useFakeTimers();
  try {
    const read = jest.fn(async () => []);
    const watcher = createCourseWatcher({ read, readIds: () => ["42"], emit: jest.fn() });
    watcher.start();
    await jest.advanceTimersByTimeAsync(1501);
    expect(read).toHaveBeenCalledTimes(2);
    watcher.stop();
    await jest.advanceTimersByTimeAsync(3000);
    expect(read).toHaveBeenCalledTimes(2);
  } finally { jest.useRealTimers(); }
});
