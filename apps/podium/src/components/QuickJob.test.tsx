import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { invoke } from "@tauri-apps/api/core";
import { useDraftStore } from "../state/draftStore";
import { useJobStore } from "../state/jobStore";
import { QuickJob } from "./QuickJob";

const create = vi.fn();
const line = () => screen.getByRole("textbox", { name: "Give a job" });
const closed = () =>
  vi.mocked(invoke).mock.calls.filter(([c]) => c === "quick_close").length;

beforeEach(() => {
  useDraftStore.setState({}, true);
  useJobStore.setState({ create });
  render(<QuickJob />);
});

it("starts the job, says so and closes", async () => {
  vi.useFakeTimers();
  create.mockResolvedValue("job-1");
  fireEvent.change(line(), { target: { value: "Fix the menu" } });
  await act(async () => fireEvent.keyDown(line(), { key: "Enter" }));
  expect(create).toHaveBeenCalledWith("Fix the menu", undefined, []);
  expect(screen.getByRole("status")).toHaveTextContent("Started.");
  expect(closed()).toBe(0);
  await act(() => vi.advanceTimersByTimeAsync(900));
  expect(closed()).toBe(1);
  expect(line()).toHaveValue("");
  vi.useRealTimers();
});

it("keeps what was typed when it is put away or could not start", async () => {
  create.mockResolvedValue(null);
  fireEvent.change(line(), { target: { value: "Fix the menu" } });
  await act(async () => fireEvent.keyDown(line(), { key: "Enter" }));
  expect(closed()).toBe(0);
  fireEvent.keyDown(line(), { key: "Escape" });
  expect(closed()).toBe(1);
  line().blur();
  fireEvent.focus(window);
  expect(line()).toHaveFocus();
  expect(line()).toHaveValue("Fix the menu");
});
