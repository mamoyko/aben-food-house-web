"use client";

import { useActionState, useState } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { login, type LoginState } from "@/app/actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [show, setShow] = useState(false);
  return (
    <motion.form
      action={action}
      key={state.at ?? "form"}
      initial={false}
      animate={state.error ? { x: [0, -8, 8, -4, 4, 0] } : {}}
      transition={{ duration: 0.4 }}
      className="card animate-fade-up space-y-4 p-6 [animation-delay:80ms]"
    >
      <div>
        <label className="label" htmlFor="password">Password</label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
          <input id="password" type={show ? "text" : "password"} name="password" required autoFocus className="input px-11" autoComplete="current-password" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-soft hover:text-ink">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      {state.error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
      <button className="btn-primary w-full py-3.5" disabled={pending}>
        {pending && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </motion.form>
  );
}
