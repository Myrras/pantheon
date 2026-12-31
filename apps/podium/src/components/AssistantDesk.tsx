/**
 * The assistant's body: the house bot (fixed grey, headset) and what it is
 * doing. It types while it has jobs of its own, goes through letters during the
 * Slack/Teams check, reads the paper when it has nothing to do and sleeps when
 * it is off. Reused on the Floor's front desk.
 */

import type { CSSProperties, ReactNode } from "react";

import { newspaperSheet, noteSheet } from "../lib/floor/sprites";
import { atDesk, groupJobs } from "../lib/jobs";
import { useAssistantStore } from "../state/assistantStore";
import { useJobStore } from "../state/jobStore";
import { Bot } from "./floor/Bot";
import styles from "./AssistantDesk.module.css";

export type AssistantDeskState = "working" | "checking" | "idle" | "off";

/** Body colour no agent palette uses. */
export const HOUSE_COLOR = "#c9d1d9";
/** The headset design in `lib/floor/sprites.ts`. */
const HEADSET = 6;

/** What the assistant is doing, and that in words. A job typed while it is off still runs. */
export function useAssistantDesk(): {
  state: AssistantDeskState;
  line: string;
} {
  const enabled = useAssistantStore((s) => s.enabled);
  const sweeping = useAssistantStore((s) => s.sweeping);
  const jobs = useJobStore((s) => s.jobs);
  const order = useJobStore((s) => s.order);
  const own = groupJobs(jobs, order).underway.filter(atDesk);
  if (own.length > 0)
    return {
      state: "working",
      line:
        own.length > 1
          ? `Working on ${own.length} jobs`
          : own[0].agent
            ? "Working on a job"
            : "Reading a new job",
    };
  if (!enabled) return { state: "off", line: "Off" };
  if (sweeping) return { state: "checking", line: "Checking Slack & Teams" };
  return { state: "idle", line: "Reading the paper" };
}

export function AssistantDesk({
  state,
  line,
  size = "48px",
  seated = false,
  children,
}: {
  state: AssistantDeskState;
  /** Left out when the host shows it itself (the front desk). */
  line?: string;
  /** A CSS length. */
  size?: string;
  /** In a chair: without its own desk. */
  seated?: boolean;
  /** Shown above the line (the pane's title). */
  children?: ReactNode;
}) {
  const busy = state === "working" || state === "checking";
  return (
    <span
      className={styles.desk}
      data-state={state}
      data-seated={seated || undefined}
      style={{ "--h": size } as CSSProperties}
    >
      <span className={styles.body}>
        {/* "needs" keeps the bot in colour; the CSS picks the frame. */}
        <Bot
          color={HOUSE_COLOR}
          state={busy ? "working" : "needs"}
          seed="assistant"
          size={size}
          variant={HEADSET}
        />
        {state === "idle" && (
          <span className={styles.paper} aria-hidden="true">
            <i style={{ backgroundImage: newspaperSheet(HOUSE_COLOR) }} />
          </span>
        )}
        {state === "checking" && (
          <span
            className={styles.letters}
            role="img"
            aria-label="Checking Slack and Teams"
            title="Checking Slack and Teams"
          >
            <i style={{ backgroundImage: noteSheet() }} />
            <i style={{ backgroundImage: noteSheet() }} />
          </span>
        )}
      </span>
      {(children || line) && (
        <span className={styles.text}>
          {children}
          {line && <span className={styles.line}>{line}</span>}
        </span>
      )}
    </span>
  );
}
