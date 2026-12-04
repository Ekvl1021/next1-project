"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiRequest } from "../lib/api";
import type { Course } from "../lib/types";

type Props = { courses: Course[]; canSuggestAssignments: boolean };
const tasks = [
  ["question", "Хичээлийн талаар асуух"],
  ["summary", "Мэдээллийг хураангуйлах"],
  ["description", "Хичээлийн тайлбар боловсруулах"],
  ["objectives", "Сургалтын зорилго боловсруулах"],
  ["ideas", "Даалгаврын санаа авах"],
];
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
  return <section className="sg-panel course-assistant">
    <h2>Хичээлийн AI туслах</h2>
    <p>Хичээлээ сонгож, асуулт асуух эсвэл агуулгын эхний хувилбар боловсруулаарай. Туслах бүртгэл, дүн, хуваарийг өөрчлөхгүй.</p>
    <form onSubmit={submit} className="course-assistant-form">
      <label>Хичээл<select value={courseId} disabled={busy || !courses.length} onChange={event => { setSelected(event.target.value); setAnswer(""); setError(""); }}>
        {!courses.length && <option value="">Хичээл олдсонгүй</option>}
        {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
      </select></label>
      <label>Тусламжийн төрөл<select value={task} disabled={busy} onChange={event => { setTask(event.target.value); setAnswer(""); }}>
        {tasks.filter(([key]) => key !== "ideas" || canSuggestAssignments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="course-assistant-wide">Асуулт эсвэл боловсруулах агуулга<textarea required rows={6} maxLength={2000} value={message} disabled={busy} onChange={event => setMessage(event.target.value)} placeholder="Жишээ: Энэ хичээлийн мэдээллийг товч хураангуйлж өгнө үү." /></label>
      <div className="course-assistant-actions"><small>{message.length}/2000</small><button className="sg-button sg-primary" disabled={busy || !courseId || !message.trim()}>{busy ? "Хариулт бэлдэж байна…" : "Илгээх"}</button></div>
    </form>
    {busy && <p role="status">AI хариулт бэлдэж байна…</p>}
    {error && <p className="sg-error" role="alert">{error}</p>}
    {answer && <section className="course-assistant-answer" aria-live="polite"><h3>Туслахын хариулт</h3><div>{answer}</div>{usage?.total_tokens !== undefined && <p>Token хэрэглээ: {usage.total_tokens}</p>}<small>AI-ийн хариулт алдаатай байж болно. Чухал мэдээллийг баталгаажуулж, санал болгосон агуулгыг нягтлаарай.</small></section>}
  </section>;
}
