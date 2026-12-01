import { useSyncExternalStore } from "react";
import { useUser } from "@clerk/nextjs";
import { activePlan, FREE_SPEAKING_PER_DAY } from "@/lib/plans";

const key = "klab-speaking-day";
const signals = new EventTarget();
const memory = new Map<string, string>();

const today = () => new Date().toLocaleDateString("en-CA");

function read(storageKey: string) {
  let value = memory.get(storageKey);
  if (value === undefined) {
    try { value = localStorage.getItem(storageKey) ?? ""; } catch { /* Kept for this visit only. */ }
  }
  const [day, count] = (value ?? "").split(":");
  return day === today() ? Math.max(0, Number(count) || 0) : 0;
}

function subscribe(callback: () => void) {
  let timer: number;
  function schedule() {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()));
  }
  function refresh() {
    window.clearTimeout(timer);
    callback();
    schedule();
  }
  schedule();
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("storage", callback);
  signals.addEventListener("change", callback);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("storage", callback);
    signals.removeEventListener("change", callback);
  };
}

function countAttempt(storageKey: string) {
  const value = `${today()}:${read(storageKey) + 1}`;
  try { localStorage.setItem(storageKey, value); memory.delete(storageKey); }
  catch { memory.set(storageKey, value); }
  signals.dispatchEvent(new Event("change"));
}

const useGuest = () => undefined;
const useClerkUser = () => useUser().user;
const useAccount = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? useClerkUser : useGuest;

export function useSpeakingQuota() {
  const user = useAccount();
  const storageKey = `${key}:${user?.id ?? "guest"}`;
  const used = useSyncExternalStore(subscribe, () => read(storageKey), () => 0);
  return {
    left: activePlan(user?.publicMetadata).plan === "free" ? Math.max(0, FREE_SPEAKING_PER_DAY - used) : null,
    recordAttempt: () => countAttempt(storageKey),
  };
}
