"use client";

import { MotionConfig } from "motion/react";
import { ToastProvider } from "./ui/Toast";

// reducedMotion="user": animations turn into simple fades for people who ask their phone for less motion.
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 34 }}>
      <ToastProvider>{children}</ToastProvider>
    </MotionConfig>
  );
}
