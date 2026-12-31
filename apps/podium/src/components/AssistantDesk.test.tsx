import { act, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => undefined)),
}));

import type { JobSummary } from "../ipc/jobs";
import { useAssistantStore } from "../state/assistantStore";
import { useJobStore } from "../state/jobStore";
import { AssistantDesk, useAssistantDesk } from "./AssistantDesk";
import { asking, job } from "./jobs/testJobs";

const setJobs = (...list: JobSummary[]) =>
  useJobStore.setState({
    jobs: Object.fromEntries(list.map((j) => [j.id, j])),
    order: list.map((j) => j.id),
  });

describe("useAssistantDesk", () => {
  beforeEach(() => {
    useAssistantStore.setState({ enabled: true, sweeping: false });
    setJobs();
  });
  const now = () => renderHook(() => useAssistantDesk()).result.current;

  it("reads the paper with nothing to do, and is off when it is", () => {
    expect(now()).toEqual({ state: "idle", line: "Reading the paper" });
    useAssistantStore.setState({ sweeping: true });
    expect(now().state).toBe("checking");
    useAssistantStore.setState({ enabled: false });
    expect(now()).toEqual({ state: "off", line: "Off" });
  });

  it("works on the jobs without a project, from the moment they are given", () => {
    const { result } = renderHook(() => useAssistantDesk());
    const own = { project: undefined };
    act(() => setJobs(job({ ...own, state: "starting", agent: undefined })));
    expect(result.current).toEqual({
      state: "working",
      line: "Reading a new job",
    });
    act(() => setJobs(job(own)));
    expect(result.current.line).toBe("Working on a job");
    act(() => setJobs(job(own), job({ ...own, id: "job-2" })));
    expect(result.current.line).toBe("Working on 2 jobs");
    // One that waits for the user is not work, and a room's job is not its own.
    act(() => setJobs(asking(own), job({ id: "job-2" })));
    expect(result.current.state).toBe("idle");
  });

  it("shows a job that was typed while it is off", () => {
    useAssistantStore.setState({ enabled: false });
    setJobs(job({ project: undefined }));
    expect(now().state).toBe("working");
  });
});

describe("AssistantDesk", () => {
  it("holds a paper only when idle and letters only during the check", () => {
    const { container, rerender } = render(<AssistantDesk state="idle" />);
    const paper = () => container.querySelector('[class*="paper"]');
    const typing = () => container.querySelector('[data-state="working"] > i');
    expect(paper()).not.toBeNull();
    expect(typing()).toBeNull();
    rerender(<AssistantDesk state="checking" />);
    expect(paper()).toBeNull();
    expect(
      screen.getByRole("img", { name: "Checking Slack and Teams" }),
    ).toBeInTheDocument();
    rerender(<AssistantDesk state="working" />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(typing()).not.toBeNull();
    rerender(<AssistantDesk state="off" />);
    expect(paper()).toBeNull();
  });

  it("shows the line it is given", () => {
    render(<AssistantDesk state="off" line="Off" />);
    expect(screen.getByText("Off")).toBeInTheDocument();
  });
});
