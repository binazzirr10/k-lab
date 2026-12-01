"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { planName, type PaidPlan } from "@/lib/plans";

const PendingPlan = createContext<{
  pending: PaidPlan | null;
  setPending: (plan: PaidPlan) => void;
  sending: PaidPlan | null;
  setSending: (plan: PaidPlan | null) => void;
} | null>(null);

export function PlanRequestProvider({ initialPending, children }: { initialPending: PaidPlan | null; children: ReactNode }) {
  const [pending, setPending] = useState(initialPending);
  const [sending, setSending] = useState<PaidPlan | null>(null);
  return <PendingPlan value={{ pending, setPending, sending, setSending }}>{children}</PendingPlan>;
}

export function PlanRequest({ plan, label }: { plan: PaidPlan; label: string }) {
  const request = useContext(PendingPlan);
  const [error, setError] = useState("");
  if (!request) throw new Error("PlanRequest requires PlanRequestProvider");
  const { pending, setPending, sending, setSending } = request;

  async function send() {
    setSending(plan);
    setError("");
    try {
      const response = await fetch("/api/plan/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
      if (response.ok) return setPending(plan);
      const body: unknown = await response.json().catch(() => null);
      setError(body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось отправить заявку.");
    } catch {
      setError("Нет связи. Попробуй ещё раз.");
    } finally {
      setSending(null);
    }
  }

  return <>
    <button className="plan-action" type="button" disabled={pending === plan || sending !== null} onClick={() => void send()}>
      {pending === plan ? "Заявка отправлена" : sending === plan ? "Отправляем…" : pending ? `Сменить заявку на ${planName(plan)}` : label}
    </button>
    <p className="plan-status" role="status">{error}</p>
  </>;
}
