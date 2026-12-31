import { afterEach, beforeEach, expect, it, vi } from "vitest";

const idle = vi.hoisted(() => vi.fn());
const notifyAssistant = vi.hoisted(() => vi.fn());
vi.mock("../ipc/commands", () => ({ userIdleSeconds: idle }));
vi.mock("./notify", () => ({ notifyAssistant }));

import { tellWhenHere } from "./away";

let gone: string[] = [];
const done = (name: string, also = "") =>
  tellWhenHere({
    title: "Result ready",
    body: name,
    name,
    still: () => !gone.includes(name),
    also: () => also,
  });
const told = () => notifyAssistant.mock.calls.map(([t, b]) => `${t}: ${b}`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  gone = [];
});
afterEach(() => vi.useRealTimers());

it("tells it at once while the user is there, or when nobody can say", async () => {
  idle.mockResolvedValueOnce(20).mockResolvedValueOnce(null);
  idle.mockRejectedValueOnce(new Error("no"));
  for (const name of ["A", "B", "C"]) await done(name);
  expect(told()).toHaveLength(3);
});

it("saves it up until they are back, and says it once", async () => {
  idle.mockResolvedValue(600);
  await done("Sort the orders");
  await done("Fix the menu");
  await done("Read meanwhile");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(told()).toEqual([]);

  gone = ["Read meanwhile"];
  idle.mockResolvedValue(1);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(told()).toEqual([
    "While you were away: 2 finished: Sort the orders, Fix the menu",
  ]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(told()).toHaveLength(1);
});

it("says what else waits, and a single one as always", async () => {
  idle.mockResolvedValue(600);
  await done("A", "1 job needs you");
  await done("B");
  idle.mockResolvedValue(1);
  await vi.advanceTimersByTimeAsync(5_000);
  idle.mockResolvedValue(600);
  await done("C");
  idle.mockResolvedValue(1);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(told()).toEqual([
    "While you were away: 1 job needs you. 2 finished: A, B",
    "Result ready: C",
  ]);
});
