"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiRequest } from "../lib/api";
import type { Course } from "../lib/types";

type Props = { courses: Course[]; canSuggestAssignments: boolean };
const tasks = [
  { key: "question", title: "Асуулт асуух", description: "Сэдвээ тодруулах" },
  { key: "summary", title: "Хураангуйлах", description: "Гол санааг нэгтгэх" },
  { key: "description", title: "Тайлбар бичих", description: "Агуулга боловсруулах" },
  { key: "objectives", title: "Зорилго гаргах", description: "Суралцах үр дүн" },
  { key: "ideas", title: "Даалгавар санаачлах", description: "Шинэ санаа авах" },
];
const examples: Record<string, string> = {
  question: "Энэ хичээлийн гол ойлголтыг жишээгээр тайлбарлаж өгнө үү.",
  summary: "Энэ хичээлийн агуулгын гол санааг товч хураангуйлж өгнө үү.",
  description: "Энэ хичээлд зориулсан ойлгомжтой тайлбар боловсруулж өгнө үү.",
  objectives: "Энэ хичээлээр эзэмших 3 сургалтын зорилго санал болгоно уу.",
  ideas: "Энэ хичээлтэй холбоотой бие даалтын санаа санал болгоно уу.",
};
export default function CourseAssistant({ courses, canSuggestAssignments }: Props) {
  const [selected, setSelected] = useState("");
  const [task, setTask] = useState("question");
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [usage, setUsage] = useState<{ input_tokens?: number; output_tokens?: number; total_tokens?: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const courseId = selected || courses[0]?.id || "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !courseId || !message.trim()) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError(""); setAnswer(""); setUsage(null);
    try {
      const result = await apiRequest<{ answer: string; usage: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null }>("/api/ai/ask", {
        method: "POST", body: JSON.stringify({ courseId, task, question: message }), signal: controller.signal,
      });
      if (!controller.signal.aborted) { setAnswer(result.answer); setUsage(result.usage); }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Хариу авч чадсангүй.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const availableTasks = tasks.filter(({ key }) => key !== "ideas" || canSuggestAssignments);
  return <section className="sg-panel course-assistant">
    <header className="course-assistant-header">
      <span className="course-assistant-mark" aria-hidden="true">AI</span>
      <div>
        <span className="course-assistant-kicker">СУРГАЛТЫН ТУСЛАХ</span>
        <h2>Хичээлээ илүү сайн ойлгоход бэлэн</h2>
        <p>Хичээлээ сонгоод юу хэрэгтэйгээ бичээрэй. Туслах агуулга боловсруулахад дэмжинэ.</p>
      </div>
      <span className="course-assistant-status"><i />Бэлэн</span>
    </header>
    <form onSubmit={submit} className="course-assistant-form">
      <label className="course-assistant-course">Хичээл
        <select value={courseId} disabled={busy || !courses.length} onChange={event => { setSelected(event.target.value); setAnswer(""); setError(""); setUsage(null); }}>
        {!courses.length && <option value="">Хичээл олдсонгүй</option>}
        {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select>
      </label>
      <fieldset className="course-assistant-tasks" disabled={busy}>
        <legend>Юунд туслуулах вэ?</legend>
        <div className="course-assistant-task-list">
          {availableTasks.map(({ key, title, description }) => <button
            key={key}
            type="button"
            className={task === key ? "is-selected" : ""}
            aria-pressed={task === key}
            onClick={() => { setTask(key); setAnswer(""); setError(""); setUsage(null); }}
          >
            <strong>{title}</strong><span>{description}</span>
          </button>)}
        </div>
      </fieldset>
      <div className="course-assistant-prompt">
        <div className="course-assistant-prompt-heading">
          <label htmlFor="course-assistant-message">Асуулт эсвэл боловсруулах агуулга</label>
          <button type="button" disabled={busy} onClick={() => { setMessage(examples[task]); setAnswer(""); setError(""); setUsage(null); }}>Жишээ ашиглах</button>
        </div>
        <textarea id="course-assistant-message" required rows={5} maxLength={2000} value={message} disabled={busy} onChange={event => setMessage(event.target.value)} placeholder="Юу мэдэх эсвэл боловсруулахыг хүсэж байгаагаа дэлгэрэнгүй бичээрэй…" />
        <div className="course-assistant-actions">
          <small>{message.length}/2000 тэмдэгт</small>
          <button className="sg-button sg-primary" disabled={busy || !courseId || !message.trim()}>{busy ? "Хариулт бэлдэж байна…" : "Туслахаас асуух"}</button>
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
