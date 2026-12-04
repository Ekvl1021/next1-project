"use client";

import { useEffect, useEffectEvent } from "react";
import { io } from "socket.io-client";

export type CourseUpdatedEvent = {
  courseId: string;
  title: string;
  message: string;
};

type Props = {
  courseId: string | number;
  onUpdate?: (data: CourseUpdatedEvent) => void;
};

export default function CourseLiveUpdates({ courseId, onUpdate }: Props) {
  const handleUpdate = useEffectEvent((data: CourseUpdatedEvent) => {
    console.log("Хичээлийн шууд шинэчлэлт:", data);
    onUpdate?.(data);
  });

  useEffect(() => {
    const id = String(courseId);
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL;
    if (!url || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return;

    const socket = io(url, { transports: ["websocket"] });
    socket.on("connect", () => socket.emit("joinCourse", id));
    socket.on("courseUpdated", (data: CourseUpdatedEvent) => {
      if (data && String(data.courseId) === id) handleUpdate(data);
    });
    socket.on("connect_error", (error) => {
      console.warn("Шууд шинэчлэлтэд холбогдож чадсангүй:", error.message);
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [courseId]);

  return null;
}
