"use client";

import { useEffect, useEffectEvent } from "react";
import { io } from "socket.io-client";

export type CourseUpdatedEvent = {
  courseId: string;
  title: string;
  message: string;
};

type Props = {
  courseId?: string | number;
  courseIds?: (string | number)[];
  onUpdate?: (data: CourseUpdatedEvent) => void;
  onRevisions?: (revisions: [string, string][]) => void;
  onSyncUnavailable?: () => void;
};

export default function CourseLiveUpdates({ courseId, courseIds, onUpdate, onRevisions, onSyncUnavailable }: Props) {
  const syncEnabled = Boolean(onRevisions);
  const handleUnavailable = useEffectEvent(() => onSyncUnavailable?.());
  const handleRevisions = useEffectEvent((revisions: [string, string][]) => onRevisions?.(revisions));
  const handleUpdate = useEffectEvent((data: CourseUpdatedEvent) => {
    console.log("Хичээлийн шууд шинэчлэлт:", data);
    onUpdate?.(data);
  });

  const roomKey = JSON.stringify([...new Set((courseIds ?? (courseId === undefined ? [] : [courseId])).map(String))].sort());

  useEffect(() => {
    const ids = (JSON.parse(roomKey) as string[]).filter(id => /^[A-Za-z0-9_-]{1,100}$/.test(id));
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3002";
    if (ids.length === 0 && !syncEnabled) return;

    const socket = io(url, {
      transports: ["websocket"],
      auth: callback => callback({ token: localStorage.getItem("surgaal-token") }),
    });
    let waiting = false;
    let active = true;
    function sync() {
      if (!syncEnabled || waiting) return;
      if (!socket.connected) { handleUnavailable(); return; }
      waiting = true;
      socket.timeout(4000).emit("syncCourses", (error: Error | null, result?: { ok: boolean; revisions?: [string, string][] }) => {
        waiting = false;
        if (!active) return;
        if (!error && result?.ok && Array.isArray(result.revisions)) handleRevisions(result.revisions);
        else handleUnavailable();
      });
    }
    socket.on("connect", () => {
      ids.forEach(id => socket.emit("joinCourse", id));
      sync();
    });
    const timer = syncEnabled ? window.setInterval(sync, 5000) : undefined;
    window.addEventListener("focus", sync);
    socket.on("courseUpdated", (data: CourseUpdatedEvent) => {
      if (data && ids.includes(String(data.courseId))) handleUpdate(data);
    });
    socket.on("connect_error", (error) => {
      console.warn("Шууд шинэчлэлтэд холбогдож чадсангүй:", error.message);
    });
    return () => {
      active = false;
      window.removeEventListener("focus", sync);
      if (timer !== undefined) window.clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [roomKey, syncEnabled]);

  return null;
}
