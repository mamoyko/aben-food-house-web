"use client";

import { motion } from "motion/react";

export default function Switch({
  checked,
  onChange,
  label,
  disabled,
  name,
}: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  name?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50 ${checked ? "bg-leaf" : "bg-line"}`}
    >
      {name && <input type="hidden" name={name} value={checked ? "on" : ""} />}
      <motion.span layout className={`size-6 rounded-full bg-white shadow ${checked ? "ml-auto" : ""}`} />
    </button>
  );
}
