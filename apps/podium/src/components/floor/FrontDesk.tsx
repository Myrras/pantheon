/**
 * The front desk: the assistant's reading corner, pinned to the bottom-right of
 * the map (it does not pan or zoom). It says in a bubble what it is doing, or
 * asks the longest waiting question of a job without a project. The lamp turns
 * it on and off, the clock opens the routines and the side table the history.
 * Beside it stand the helpers on the jobs without a project, and a figure per
 * job from the rooms that needs the user; a result is only at its own desk,
 * unless its project is closed. The line under it starts a job. The side table
 * and the queue's +N open popovers (`FrontDeskPopovers`, anchored on
 * `data-desk`).
 */

import { useEffect, useRef, type FocusEvent } from "react";

import type { JobSummary } from "../../ipc/jobs";
import type { ProcessId } from "../../ipc/types";
import { formatRelativeTime } from "../../lib/dateFormat";
import { roomOf, useRooms } from "../../lib/floor/rooms";
import { personSheet } from "../../lib/floor/sprites";
import {
  askerOf,
  asksYou,
  atDesk,
  groupJobs,
  needsLine,
  resultsLine,
  SEND_MARK,
  toSend,
  unsent,
} from "../../lib/jobs";
import { useKeepFocus } from "../../lib/useKeepFocus";
import { useAssistantStore } from "../../state/assistantStore";
import { useFloorStore } from "../../state/floorStore";
import { useJobStore } from "../../state/jobStore";
import { AssistantDesk, HOUSE_COLOR, useAssistantDesk } from "../AssistantDesk";
import { PowerIcon } from "../icons";
import { JobComposer } from "../jobs/JobComposer";
import { JobQuestion, QuestionAnnouncer } from "../jobs/JobQuestion";
import { RoutinesButton } from "../routines/RoutinesButton";
import { Bot, MiniBot } from "./Bot";
import { TrayButton } from "./FrontDeskTray";
import { PaperFlight } from "./PaperFlight";
import { ReadingCorner } from "./ReadingCorner";
import styles from "./FrontDesk.module.css";

const MAX_QUEUE = 6;

export function FrontDesk({ onOpenList }: { onOpenList?: () => void }) {
  const jobs = useJobStore((s) => s.jobs);
  const order = useJobStore((s) => s.order);
  const { state, line } = useAssistantDesk();
  const desk = useFloorStore((s) => s.deskPopover);
  const enabled = useAssistantStore((s) => s.enabled);
  const openJob = useFloorStore((s) => s.openJob);
  const botRef = useRef<HTMLDivElement>(null);
  // An answered figure or question leaves: the keyboard stays at the desk.
  const [surfaceRef] = useKeepFocus();
  const { asking, results, forYou, underway } = groupJobs(jobs, order);
  const queue = [
    ...asking.filter((job) => !atDesk(job)),
    ...results.filter((job) => job.project && !job.project.id),
  ];
  const own = [...forYou, ...underway].filter(atDesk);
  // One question at a time, the longest waiting first.
  const asked = own.find(asksYou);
  const inRooms = underway.filter((job) => !atDesk(job)).length;
  const elsewhere =
    forYou.length === 0 &&
    inRooms > 0 &&
    `${inRooms} ${inRooms === 1 ? "job" : "jobs"} underway in the rooms`;
  const says =
    state === "off"
      ? "Off. A job you type still runs."
      : state === "idle"
        ? forYou.length === 0 && !elsewhere && "All quiet"
        : line;
  const more =
    queue.length > MAX_QUEUE ? `Show all ${forYou.length}` : "Close the list";
  const listed = queue.length > MAX_QUEUE || desk === "list";

  return (
    <>
      <div
        ref={surfaceRef}
        className={styles.fd}
        role="region"
        aria-label="Front desk"
        tabIndex={-1}
        data-pop={desk ?? undefined}
      >
        <div className={styles.nook}>
          <div className={`${styles.speech} on-paper`}>
            <div className={styles.said}>
              {asked ? (
                <>
                  <button
                    type="button"
                    className={`${styles.about} ghost`}
                    onClick={() => openJob(asked.id)}
                  >
                    {asked.title}
                  </button>
                  <JobQuestion
                    job={asked}
                    onOpenTerminal={() => openJob(asked.id, "terminal")}
                    onOpenThread={() => openJob(asked.id)}
                  />
                </>
              ) : (
                <>
                  {says && <p>{says}</p>}
                  {asking.length > 0 && (
                    <p className={styles.news} data-need>
                      {needsLine(asking.length)}
                    </p>
                  )}
                  {results.length > 0 && (
                    <button
                      type="button"
                      className={`${styles.about} ${styles.read} ghost`}
                      title={`Open ${results[0].title}`}
                      onClick={() => openJob(results[0].id)}
                    >
                      {resultsLine(results.length)}
                    </button>
                  )}
                  {elsewhere && <p className={styles.news}>{elsewhere}</p>}
                </>
              )}
            </div>
          </div>
          <div className={styles.scene}>
            <ReadingCorner
              lit={enabled}
              desk={state === "working" || state === "checking"}
            >
              <div ref={botRef}>
                <AssistantDesk
                  state={state}
                  size="calc(var(--u) * 16)"
                  seated
                />
              </div>
            </ReadingCorner>
            <button
              type="button"
              className={styles.lamp}
              aria-label="Assistant power"
              title={enabled ? "Turn assistant off" : "Turn assistant on"}
              aria-pressed={enabled}
              onClick={() =>
                void useAssistantStore.getState().setEnabled(!enabled)
              }
            >
              <PowerIcon size={12} />
            </button>
            <div className={styles.clock}>
              <RoutinesButton />
            </div>
            <div className={styles.table}>
              <TrayButton />
            </div>
          </div>
          <div className={styles.line}>
            <JobComposer pill />
          </div>
        </div>
        {(own.length > 0 || queue.length > 0 || listed) && (
          <div className={styles.visitors}>
            {own.length > 0 && (
              <ul
                className={styles.helpers}
                role="list"
                aria-label="At the front desk"
              >
                {own.map((job) => (
                  <HelperRow key={job.id} job={job} />
                ))}
              </ul>
            )}
            {(queue.length > 0 || listed) && (
              <ul className={styles.queue} role="list" aria-label="For you">
                {queue.slice(0, MAX_QUEUE).map((job) => (
                  <JobFigure key={job.id} job={job} />
                ))}
                {/* The open list hangs on it, so it stays while that is open. */}
                {listed && (
                  <li className={styles.moreItem}>
                    <button
                      type="button"
                      className={styles.more}
                      aria-label={more}
                      title={more}
                      data-desk="list"
                      aria-expanded={desk === "list"}
                      onClick={onOpenList}
                    >
                      {queue.length > MAX_QUEUE
                        ? `+${queue.length - MAX_QUEUE}`
                        : "Close"}
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
        {/* Mounted before a question arrives, so it is said once, here. */}
        {order.map((id) =>
          jobs[id] ? <QuestionAnnouncer key={id} job={jobs[id]} /> : null,
        )}
      </div>
      <PaperFlight from={botRef} />
    </>
  );
}

/** A job without a project and the helper on it. */
function HelperRow({ job }: { job: JobSummary }) {
  const openJob = useFloorStore((s) => s.openJob);
  const asker = askerOf(job);
  const message = toSend(job);
  const mark = asksYou(job)
    ? "?"
    : message
      ? SEND_MARK
      : job.state === "ready"
        ? "✓"
        : null;
  const doing = asksYou(job)
    ? "Asks you something"
    : message
      ? `Has ${message}`
      : job.statusLine ||
        (job.state === "ready"
          ? "Has a result"
          : job.agent
            ? "Getting started"
            : "Finding the right project");
  return (
    <li data-kind={mark === "✓" ? "result" : mark ? "question" : undefined}>
      <button
        type="button"
        className={styles.helper}
        onClick={() => openJob(job.id)}
      >
        <span className={styles.stand} data-waits={!!mark || undefined}>
          <MiniBot color={job.agent?.color ?? HOUSE_COLOR} seed={job.id} />
          {mark && (
            <span className={styles.mark} aria-hidden="true">
              {mark}
            </span>
          )}
        </span>
        <span className={styles.tag}>
          <span className={styles.what}>{job.title}</span>
          <span className={styles.doing}>
            <span>{asker ? `For ${asker}: ${doing}` : doing}</span>
            <span className={styles.age} title={job.updatedAt}>
              {formatRelativeTime(job.updatedAt, new Date(), { compact: true })}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

/** Rings the agent's desk on the map while its figure is hovered or focused. */
function useRing(pid: ProcessId | null | undefined) {
  // A figure that leaves while hovered (answered) drops its ring.
  useEffect(
    () => () => {
      const floor = useFloorStore.getState();
      if (pid && floor.hoverDesk === pid) floor.setHoverDesk(null);
    },
    [pid],
  );
  const ring = (on: boolean) => {
    const floor = useFloorStore.getState();
    if (!pid) return;
    if (on) floor.setHoverDesk(pid);
    else if (floor.hoverDesk === pid) floor.setHoverDesk(null);
  };
  return {
    onMouseEnter: () => ring(true),
    onMouseLeave: () => ring(false),
    onFocus: () => ring(true),
    onBlur: (e: FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null))
        ring(false);
    },
  };
}

/** A job's question to the user, its message to send, or its result: the figure's card and the +N list. */
export function JobBrief({
  job,
  inList = false,
}: {
  job: JobSummary;
  /** The list has no figure to click, so a question needs Open too. */
  inList?: boolean;
}) {
  const openJob = useFloorStore((s) => s.openJob);
  const asks = !!asksYou(job);
  const message = toSend(job) && unsent(job);
  const text = message ? `Waits to be sent: ${message.text}` : job.statusLine;
  const asker = askerOf(job);
  const meta = [
    job.routine && `Routine ${job.routine.name}`,
    asker && `For ${asker}`,
    job.project?.name,
    job.agent?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className={styles.l1}>
        <span className={`${styles.who} ${styles.title}`} title={job.title}>
          {job.title}
        </span>
        <span className={styles.age} title={job.updatedAt}>
          {formatRelativeTime(job.updatedAt, new Date(), { compact: true })}
        </span>
      </div>
      {meta && <div className={styles.l2}>{meta}</div>}
      {asks ? (
        <div className={styles.ask}>
          <JobQuestion
            job={job}
            onOpenTerminal={() => openJob(job.id, "terminal")}
            onOpenThread={() => openJob(job.id)}
          />
        </div>
      ) : (
        text && <p className={styles.text}>{text}</p>
      )}
      {(!asks || (inList && !job.routineDraft)) && (
        <div className={styles.acts}>
          <button
            type="button"
            aria-label={`Open ${job.title}`}
            onClick={() => openJob(job.id)}
          >
            Open
          </button>
        </div>
      )}
    </>
  );
}

/** One job that needs the user; its card shows on hover or keyboard focus (CSS). */
function JobFigure({ job }: { job: JobSummary }) {
  const rooms = useRooms();
  const openJob = useFloorStore((s) => s.openJob);
  const pid = job.agent?.processId;
  const ring = useRing(pid);
  const asks = !!asksYou(job);
  const message = toSend(job);
  const sender = askerOf(job);
  const kind = asks ? "question" : message ? "message" : "result";
  return (
    <li className={styles.q} data-kind={kind} {...ring}>
      <button
        type="button"
        className={styles.fig}
        aria-label={`${job.title}: ${asks ? "asks you" : `has ${message ?? "a result"}`}${sender ? `, for ${sender}` : ""}`}
        onClick={() => openJob(job.id)}
      >
        <span className={styles.pad}>
          {sender ? (
            <span
              className={styles.person}
              style={{ backgroundImage: personSheet() }}
              aria-hidden="true"
            />
          ) : (
            <Bot
              color={job.agent?.color ?? null}
              state={kind === "result" ? "working" : "needs"}
              seed={pid ?? job.id}
              size={32}
              variant={pid ? (roomOf(pid, rooms)?.variants[pid] ?? 0) : 0}
            />
          )}
          <span className={styles.mark} aria-hidden="true">
            {asks ? "?" : message ? SEND_MARK : "✓"}
          </span>
        </span>
        {sender && <span className={styles.sender}>{sender}</span>}
      </button>
      <div className={styles.card}>
        <div className={styles.cardIn}>
          <JobBrief job={job} />
        </div>
      </div>
    </li>
  );
}
