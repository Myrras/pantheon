/**
 * The front desk's popovers, above the desk: what needs the user (+N) and the
 * history of finished jobs (tray). Anchored on `data-desk="<list|tray>"`; closes when the
 * anchor is gone (the Git board replaced the map).
 */

import { useEffect } from "react";

import { groupJobs } from "../../lib/jobs";
import { useFloorStore } from "../../state/floorStore";
import { useJobStore } from "../../state/jobStore";
import { Popover } from "../Popover";
import { JobBrief } from "./FrontDesk";
import { TrayList } from "./FrontDeskTray";
import styles from "./FrontDeskPopovers.module.css";

export function FrontDeskPopovers() {
  const desk = useFloorStore((s) => s.deskPopover);
  const closeDesk = useFloorStore((s) => s.closeDesk);
  const anchor = desk
    ? document.querySelector<HTMLElement>(`[data-desk="${desk}"]`)
    : null;

  useEffect(() => {
    if (desk && !anchor) closeDesk();
  }, [desk, anchor, closeDesk]);

  return (
    <>
      {desk === "list" && anchor && (
        <Popover
          key="list"
          anchor={anchor}
          title="For you"
          width={380}
          flush
          onClose={closeDesk}
        >
          {/* As in the pane: selecting text here is reading, not picking context. */}
          <div className={styles.list} data-assistant-pane="true">
            <NeedsList />
          </div>
        </Popover>
      )}
      {desk === "tray" && anchor && (
        <Popover
          key="tray"
          anchor={anchor}
          title="History"
          width={360}
          flush
          onClose={closeDesk}
        >
          <div className={styles.list}>
            <TrayList />
          </div>
        </Popover>
      )}
    </>
  );
}

/** Every job that needs the user or has a result for them. */
function NeedsList() {
  const jobs = useJobStore((s) => s.jobs);
  const order = useJobStore((s) => s.order);
  const { forYou } = groupJobs(jobs, order);
  if (forYou.length === 0)
    return <p className={styles.empty}>Nothing for you.</p>;
  return (
    <ul className={styles.jobs} role="list" aria-label="Jobs for you">
      {forYou.map((job) => (
        <li key={job.id}>
          <JobBrief job={job} inList />
        </li>
      ))}
    </ul>
  );
}
