"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiRequest } from "../lib/api";
import type { Course } from "../lib/types";

type Props = { courses: Course[]; canSuggestAssignments: boolean };
const MAX_QUESTION_LENGTH = 2000;
const tasks = {
  question: { title: "Асуулт асуух", description: "Сэдвээ тодруулах", label: "Асуултаа бичих", example: "Энэ хичээлийн гол ойлголтыг жишээгээр тайлбарлаж өгнө үү." },
  lessonPlan: { title: "Хичээлийн төлөвлөгөө", description: "Багшид зориулсан ноорог", label: "Сэдэв, хичээлийн хугацааг бичих", example: "HTTP ба WebSocket сэдвээр 45 минутын хичээлийн төлөвлөгөө гаргана уу." },
  summary: { title: "Хураангуйлах", description: "Материалын гол санааг нэгтгэх", label: "Материалаа хуулж оруулах эсвэл хичээлээ хураангуйлуулах", example: "Энэ хичээлийн агуулгын гол санааг товч хураангуйлж өгнө үү." },
  quiz: { title: "Тестийн асуулт гаргах", description: "Материалаас асуулт бэлтгэх", label: "Асуулт гаргах материалаа хуулж оруулах", example: "HTTP хүсэлтээр клиент серверээс өгөгдөл авна. WebSocket холболт нээлттэй байх үед клиент болон сервер аль аль нь мэдээлэл илгээж чадна." },
  translate: { title: "Монгол руу орчуулах", description: "Англи материалыг орчуулах", label: "Англи эхээ хуулж оруулах", example: "WebSocket enables real-time, bidirectional communication between a browser and a server." },
  recommend: { title: "Сурах материал санал болгох", description: "Сэдэв, түвшиндээ тааруулах", label: "Сонирхож буй сэдэв, түвшнээ бичих", example: "WebSocket анхлан сурахад ямар материал үзэж, ямар дасгал хийх вэ?" },
  description: { title: "Тайлбар бичих", description: "Агуулга боловсруулах", label: "Ямар тайлбар хэрэгтэйгээ бичих", example: "Энэ хичээлд зориулсан ойлгомжтой тайлбар боловсруулж өгнө үү." },
  objectives: { title: "Зорилго гаргах", description: "Суралцах үр дүн", label: "Сургалтын сэдэв, чиглэлээ бичих", example: "Энэ хичээлээр эзэмших 3 сургалтын зорилго санал болгоно уу." },
  ideas: { title: "Даалгавар санаачлах", description: "Шинэ санаа авах", label: "Даалгаврын сэдвээ бичих", example: "Энэ хичээлтэй холбоотой бие даалтын санаа санал болгоно уу." },
} as const;

type Task = keyof typeof tasks;
function isTeacherTask(task: Task) {
  return task === "lessonPlan" || task === "ideas";
}

export default function CourseAssistant({ courses, canSuggestAssignments }: Props) {
  const [selected, setSelected] = useState("");
  const [selectedTask, setTask] = useState<Task>("question");
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [usage, setUsage] = useState<{ input_tokens?: number; output_tokens?: number; total_tokens?: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const courseId = courses.some(course => course.id === selected) ? selected : courses[0]?.id || "";
  const task = !canSuggestAssignments && isTeacherTask(selectedTask) ? "question" : selectedTask;
  const currentTask = tasks[task];
  const availableTasks = (Object.keys(tasks) as Task[]).filter(key => !isTeacherTask(key) || canSuggestAssignments);
  const canSubmit = !!courseId && !!message.trim() && message.length <= MAX_QUESTION_LENGTH && !busy;

  function clearResult() {
    setAnswer(""); setError(""); setUsage(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); clearResult();
    try {
      const result = await apiRequest<{ answer: string; usage: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null }>("/api/ai/ask", {
        method: "POST", body: JSON.stringify({ courseId, task, question: message }), signal: controller.signal,
      });
      if (!controller.signal.aborted) { setAnswer(result.answer); setUsage(result.usage); }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Хариу авч чадсангүй.");
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <section className="sg-panel course-assistant">
    <header className="course-assistant-header">
      <span className="course-assistant-mark" aria-hidden="true">AI</span>
      <div>
        <span className="course-assistant-kicker">СУРГАЛТЫН ТУСЛАХ</span>
        <h2>Хичээлээ илүү сайн ойлгоход бэлэн</h2>
        <p>Хичээлээ сонгоод хийх үйлдлээ сонгоорой. Туслахын гаргасан хариуг ашиглахаасаа өмнө нягтлаарай.</p>
      </div>
    </header>
    <form onSubmit={submit} className="course-assistant-form">
      <label className="course-assistant-course">Хичээл
        <select value={courseId} disabled={busy || !courses.length} onChange={event => { setSelected(event.target.value); clearResult(); }}>
        {!courses.length && <option value="">Хичээл олдсонгүй</option>}
        {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select>
      </label>
      <fieldset className="course-assistant-tasks" disabled={busy}>
        <legend>Юунд туслуулах вэ?</legend>
        <div className="course-assistant-task-list">
          {availableTasks.map(key => <button
            key={key}
            type="button"
            className={task === key ? "is-selected" : ""}
            aria-pressed={task === key}
            onClick={() => { if (key !== task) { setTask(key); setMessage(""); clearResult(); } }}
          >
            <strong>{key === "quiz" && !canSuggestAssignments ? "Дадлагын асуулт гаргах" : tasks[key].title}</strong><span>{tasks[key].description}</span>
          </button>)}
        </div>
      </fieldset>
      <div className="course-assistant-prompt">
        <div className="course-assistant-prompt-heading">
          <label htmlFor="course-assistant-message">{currentTask.label}</label>
          <button type="button" disabled={busy} onClick={() => { setMessage(currentTask.example); clearResult(); }}>Жишээ ашиглах</button>
        </div>
        <textarea id="course-assistant-message" aria-describedby="course-assistant-privacy" required rows={5} maxLength={MAX_QUESTION_LENGTH} value={message} disabled={busy} onChange={event => setMessage(event.target.value)} placeholder={currentTask.label + "…"} />
        <small id="course-assistant-privacy">Илгээсэн бичвэрийг OpenAI боловсруулна. Оюутны нэр, дүн болон бусад хувийн мэдээллийг бүү оруулаарай.</small>
        <div className="course-assistant-actions">
          <small>{message.length}/{MAX_QUESTION_LENGTH} тэмдэгт</small>
          <button className="sg-button sg-primary" disabled={!canSubmit}>{busy ? "Хариулт бэлдэж байна…" : "Туслахаас асуух"}</button>
        </div>
      </div>
    </form>
    {!courses.length && <p className="course-assistant-empty" role="status">Асуулт илгээхийн тулд эхлээд бүртгэлтэй хичээл шаардлагатай.</p>}
    {busy && <p className="course-assistant-loading" role="status"><i />AI хариулт бэлдэж байна…</p>}
    {error && <p className="sg-error" role="alert">{error}</p>}
    {answer && <section className="course-assistant-answer" aria-live="polite">
      <div className="course-assistant-answer-heading"><div><span>ХАРИУЛТ</span><h3>Туслахын хариулт</h3></div>{usage?.total_tokens !== undefined && <small>{usage.total_tokens} token</small>}</div>
      <div className="course-assistant-answer-copy">{answer}</div>
      <p>AI-ийн хариулт алдаатай байж болно. Чухал мэдээллийг баталгаажуулж, санал болгосон агуулгыг нягтлаарай.</p>
    </section>}
  </section>;
}
