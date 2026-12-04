const { registerStudent } = require("./courseService");

describe("registerStudent — mock repository", () => {
  let repository;
  beforeEach(() => {
    repository = {
      findById: jest.fn().mockResolvedValue({ id: "course01", status: "open", students: [] }),
      addStudent: jest.fn().mockResolvedValue(true),
    };
  });

  test("Нээлттэй хичээлд оюутан бүртгэнэ", async () => {
    await expect(registerStudent(repository, "course01", "student01"))
      .resolves.toEqual({ success: true, courseId: "course01", studentId: "student01" });
    expect(repository.findById).toHaveBeenCalledWith("course01");
    expect(repository.addStudent).toHaveBeenCalledTimes(1);
    expect(repository.addStudent).toHaveBeenCalledWith("course01", "student01");
  });

  test("Бүртгэл хаалттай бол addStudent дуудагдахгүй", async () => {
    repository.findById.mockResolvedValue({ id: "course01", status: "closed" });
    await expect(registerStudent(repository, "course01", "student01"))
      .rejects.toThrow("Бүртгэл хаагдсан байна");
    expect(repository.addStudent).not.toHaveBeenCalled();
  });

  test("Хичээл олдоогүй бол addStudent дуудагдахгүй", async () => {
    repository.findById.mockResolvedValue(null);
    await expect(registerStudent(repository, "missing", "student01"))
      .rejects.toThrow("Хичээл олдсонгүй");
    expect(repository.addStudent).not.toHaveBeenCalled();
  });

  test("Оюутан аль хэдийн бүртгэлтэй бол давхар бүртгэхгүй", async () => {
    repository.findById.mockResolvedValue({
      id: "course01", status: "open", students: ["student01"],
    });
    await expect(registerStudent(repository, "course01", "student01"))
      .rejects.toThrow("Оюутан аль хэдийн бүртгэлтэй байна");
    expect(repository.addStudent).not.toHaveBeenCalled();
  });

  test("Бусад оюутан бүртгэлтэй байсан ч шинэ оюутныг бүртгэнэ", async () => {
    repository.findById.mockResolvedValue({
      id: "course01", status: "open", students: ["student02"],
    });
    await expect(registerStudent(repository, "course01", "student01"))
      .resolves.toEqual({ success: true, courseId: "course01", studentId: "student01" });
    expect(repository.addStudent).toHaveBeenCalledWith("course01", "student01");
  });

  test("Хичээл хайхад алдаа гарвал бүртгэхгүй", async () => {
    repository.findById.mockRejectedValue(new Error("Repository унших алдаа"));
    await expect(registerStudent(repository, "course01", "student01"))
      .rejects.toThrow("Repository унших алдаа");
    expect(repository.addStudent).not.toHaveBeenCalled();
  });

  test("Бүртгэл хадгалахад алдаа гарвал амжилттай хариу өгөхгүй", async () => {
    repository.addStudent.mockRejectedValue(new Error("Бүртгэл хадгалах алдаа"));
    await expect(registerStudent(repository, "course01", "student01"))
      .rejects.toThrow("Бүртгэл хадгалах алдаа");
  });
});
