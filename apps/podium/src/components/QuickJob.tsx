/**
 * The job line in a small window of its own, which a shortcut opens over any
 * other app. It stays loaded: what was typed and not sent is there next time.
 */

import { useEffect, useRef, useState } from "react";

import { quickClose } from "../ipc/commands";
import { rereadTheme } from "../state/themeStore";
import { JobComposer } from "./jobs/JobComposer";
import { Toasts } from "./Toasts";
import styles from "./QuickJob.module.css";

/** Long enough to read that it started. */
const STARTED_MS = 900;

export function QuickJob() {
  const [started, setStarted] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const opened = () => {
      rereadTheme();
      ref.current?.querySelector("textarea")?.focus();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) void quickClose();
    };
    opened();
    window.addEventListener("focus", opened);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("focus", opened);
      window.removeEventListener("keydown", key);
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => {
      setStarted(false);
      void quickClose();
    }, STARTED_MS);
    return () => clearTimeout(timer);
  }, [started]);

  return (
    <main ref={ref} className={styles.quick}>
      <JobComposer autoFocus onCreated={() => setStarted(true)} />
      <p className={styles.said} role="status">
        {started
          ? "Started. You hear from it when it is done."
          : "Podium finds the project. Esc puts this away."}
      </p>
      <Toasts />
    </main>
  );
}
