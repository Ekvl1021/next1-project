// Bridge the single-copy course data to the rooms on this server instance.
function createCourseWatcher({ read, readIds, emit, onError = () => {}, intervalMs = 1500 }) {
  const seen = new Map();
  let timer, active = false, busy = false, generation = 0;
  async function scan() {
    if (busy) return;
    const ids = readIds();
    const expectedGeneration = generation;
    for (const id of seen.keys()) if (!ids.includes(id)) seen.delete(id);
    if (!ids.length) return;
    busy = true;
    try {
      const rows = await read(ids);
      if (generation !== expectedGeneration) return;
      const liveIds = new Set(readIds());
      for (const row of rows) {
        const courseId = String(row.id);
        if (!liveIds.has(courseId)) continue;
        // Mongoose timestamps advance on every successful update to a course.
        const revision = String(row.updatedAt ?? "");
        const previous = seen.get(courseId);
        seen.set(courseId, revision);
        if (previous !== undefined && previous !== revision) {
          emit({ courseId, title: row.title, message: "Хичээлийн мэдээлэл шинэчлэгдлээ" });
        }
      }
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
    }
  }
  function start() {
    if (active) return;
    active = true;
    void scan();
    timer = setInterval(() => void scan(), intervalMs);
    timer.unref?.();
  }
  function stop() {
    if (!active) return;
    active = false;
    generation++;
    clearInterval(timer);
    seen.clear();
  }
  return { start, stop, scan, forget: id => seen.delete(String(id)) };
}
module.exports = { createCourseWatcher };
