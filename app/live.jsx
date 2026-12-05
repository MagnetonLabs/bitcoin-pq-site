"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
// Re-render an open dashboard when a GitHub event has changed live status.
export default function LiveRefresh({ version, every = 30000 }) {
  const router = useRouter();
  const seen = useRef(version);
  useEffect(() => {
    seen.current = version;
  }, [version]);
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/live");
        if (!r.ok) return;
        const { version: latest } = await r.json();
        if (latest && latest !== seen.current) {
          seen.current = latest;
          router.refresh();
        }
      } catch {}
    };
    const timer = setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, every]);
  return null;
}
