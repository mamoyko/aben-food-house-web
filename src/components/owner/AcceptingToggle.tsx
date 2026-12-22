"use client";

import { useOptimistic, useTransition } from "react";
import { setAcceptingOrders } from "@/app/actions";
import Switch from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";

export default function AcceptingToggle({ accepting }: { accepting: boolean }) {
  const [on, setOn] = useOptimistic(accepting);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className={`flex items-center gap-2.5 rounded-full border py-1 pr-1 pl-3.5 text-sm font-semibold transition-colors ${on ? "border-leaf/30 bg-leaf-soft text-leaf" : "border-red-200 bg-red-50 text-red-700"}`}>
      <span className={`size-2 rounded-full ${on ? "animate-pulse bg-leaf" : "bg-red-600"}`} />
      <span className="hidden sm:inline">{on ? "Taking orders" : "Orders paused"}</span>
      <span className="sm:hidden">{on ? "Open" : "Paused"}</span>
      <Switch
        checked={on}
        disabled={pending}
        label="Take online orders"
        onChange={(v) =>
          start(async () => {
            setOn(v);
            const fd = new FormData();
            fd.set("accepting", v ? "1" : "0");
            await setAcceptingOrders(fd);
            toast(v ? "Online orders are open" : "Online orders are paused");
          })
        }
      />
    </div>
  );
}
