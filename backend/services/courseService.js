async function registerStudent(courseRepository, courseId, studentId) {
  const course = await courseRepository.findById(courseId);
  if (!course) throw new Error("Хичээл олдсонгүй");
  if (course.status !== "open") throw new Error("Бүртгэл хаагдсан байна");

  const students = course.students ?? [];
  if (students.some(id => String(id) === String(studentId))) {
    throw new Error("Оюутан аль хэдийн бүртгэлтэй байна");
  }

  await courseRepository.addStudent(courseId, studentId);
  return { success: true, courseId, studentId };
}

module.exports = { registerStudent };
