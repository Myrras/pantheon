/**
 * News that can wait until the user is back at the computer: told at once while
 * they are there, else saved up and told as one message when they touch it again.
 */

import { userIdleSeconds } from "../ipc/commands";
import { logWarning } from "./log";
import { notifyAssistant } from "./notify";

/** Longer than reading something takes. */
const AWAY_SECONDS = 3 * 60;
const LOOK_MS = 5_000;

export interface News {
  title: string;
  body: string;
  /** What it is about, in the message for all of them. */
  name: string;
  /** Whether it still is news by then. */
  still?: () => boolean;
  /** What waits for them besides, said when they are back. */
  also?: () => string;
}

let saved: News[] = [];

async function isAway(): Promise<boolean> {
  try {
    return ((await userIdleSeconds()) ?? 0) >= AWAY_SECONDS;
  } catch (e) {
    logWarning("idle time", (e as Error).message ?? String(e));
    return false;
  }
}

export async function tellWhenHere(news: News): Promise<void> {
  if (saved.length === 0 && !(await isAway())) return tell(news);
  saved.push(news);
  if (saved.length === 1) setTimeout(() => void look(), LOOK_MS);
}

function tell({ title, body }: News): void {
  notifyAssistant(title, body, !document.hasFocus());
}

async function look(): Promise<void> {
  if (await isAway()) {
    setTimeout(() => void look(), LOOK_MS);
    return;
  }
  const news = saved.filter((n) => n.still?.() ?? true);
  saved = [];
  if (news.length <= 1) return news.forEach(tell);
  const names = news.map((n) => n.name).join(", ");
  const rest = news.find((n) => n.also)?.also?.();
  const body = `${rest ? `${rest}. ` : ""}${news.length} finished: ${names}`;
  tell({ title: "While you were away", body, name: names });
}
