export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "PHP";
export const TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "Asia/Manila";

export function peso(cents: number): string {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: CURRENCY }).format(cents / 100);
}

export function localTime(iso: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export const STATUSES = ["new", "preparing", "ready", "completed", "cancelled"] as const;
export type OrderStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "New",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Paid & done",
  cancelled: "Cancelled",
};
