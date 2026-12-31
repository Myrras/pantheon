import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => undefined)),
}));
// The avatars only read a bot variant from the rooms.
vi.mock("../../lib/floor/rooms", () => ({
  useRooms: () => [],
  roomOf: () => null,
}));

import type { JobSummary } from "../../ipc/jobs";
import { useAssistantStore } from "../../state/assistantStore";
import { useFloorStore } from "../../state/floorStore";
import { useJobStore } from "../../state/jobStore";
import { asking, colleague, job, outgoing } from "../jobs/testJobs";
import { proposal } from "../routines/testRoutines";
import { FrontDesk } from "./FrontDesk";

const initialAssistant = useAssistantStore.getState();

function seed() {
  useAssistantStore.setState({ ...initialAssistant, enabled: true }, true);
}

beforeEach(() => {
  vi.clearAllMocks();
  useFloorStore.getState().reset();
});

describe("FrontDesk", () => {
  it("shows the assistant power state and toggles it", async () => {
    const setEnabled = vi.fn(() => Promise.resolve());
    seed();
    useAssistantStore.setState({ setEnabled });
    render(<FrontDesk />);
    const power = screen.getByRole("button", { name: "Assistant power" });
    expect(power).toHaveAttribute("aria-pressed", "true");
    expect(power).toHaveAttribute("title", "Turn assistant off");
    await userEvent.click(power);
    expect(setEnabled).toHaveBeenCalledWith(false);

    act(() => useAssistantStore.setState({ enabled: false }));
    expect(
      screen.getByText("Off. A job you type still runs."),
    ).toBeInTheDocument();
    expect(power).toHaveAttribute("aria-pressed", "false");
    expect(power).toHaveAttribute("title", "Turn assistant on");
    await userEvent.click(power);
    expect(setEnabled).toHaveBeenCalledWith(true);
  });

  it("shows the bot reading letters only while the Slack/Teams check runs", () => {
    seed();
    useAssistantStore.setState({ sweeping: true });
    const { container, unmount } = render(<FrontDesk />);
    expect(screen.getByText("Checking Slack & Teams")).toBeInTheDocument();
    expect(
      container.querySelector('[title="Checking Slack and Teams"]'),
    ).not.toBeNull();
    expect(container.querySelector('[data-state="working"]')).not.toBeNull();
    unmount();

    seed();
    const idle = render(<FrontDesk />);
    expect(screen.getByText("All quiet")).toBeInTheDocument();
    expect(idle.container.querySelector('[class*="paper"]')).not.toBeNull();
    expect(
      idle.container.querySelector('[title="Checking Slack and Teams"]'),
    ).toBeNull();
  });
});

describe("FrontDesk jobs", () => {
  const initialJobs = useJobStore.getState();
  const answer = vi.fn(() => Promise.resolve(true));

  /** `list` newest update first, as the backend sends it. */
  function seedJobs(list: JobSummary[]) {
    useJobStore.setState(
      {
        ...initialJobs,
        jobs: Object.fromEntries(list.map((j) => [j.id, j])),
        order: list.map((j) => j.id),
        answer,
      },
      true,
    );
  }
  const ready = (over: Partial<JobSummary> = {}) =>
    job({ state: "ready", statusLine: "Pushed, checks are green", ...over });
  const queue = () => screen.getByRole("list", { name: "For you" });
  const names = () =>
    within(queue())
      .getAllByRole("button", {
        name: /: (asks you|has a result)|^Show all/,
      })
      .map((b) => b.getAttribute("aria-label"));

  beforeEach(() => seedJobs([]));

  it("keeps the job line on the desk", () => {
    seed();
    render(<FrontDesk />);
    expect(
      screen.getByRole("textbox", { name: "Give a job" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start" })).toBeInTheDocument();
  });

  it("starts a job from the line with Enter", async () => {
    seed();
    const create = vi.fn(() => Promise.resolve("job-9"));
    useJobStore.setState({ create });
    render(<FrontDesk />);
    const line = screen.getByRole("textbox", { name: "Give a job" });
    await userEvent.type(line, "Fix the sample export{Enter}");
    expect(create).toHaveBeenCalledWith("Fix the sample export", undefined, []);
    expect(line).toHaveValue("");
  });

  it("queues questions, then results, longest waiting first", () => {
    seed();
    seedJobs([
      ready({ id: "r2", title: "New result" }),
      asking({ id: "q2", title: "New question" }),
      job({ id: "w", title: "Underway" }),
      ready({ id: "r1", title: "Old result" }),
      asking({ id: "q1", title: "Old question" }),
    ]);
    render(<FrontDesk />);
    expect(names()).toEqual([
      "Old question: asks you",
      "New question: asks you",
      "Old result: has a result",
      "New result: has a result",
    ]);
  });

  it("shows a message that waits to be sent as that, not as a result", () => {
    const out = outgoing({ text: "Which **page**?" });
    seed();
    seedJobs([
      ready({ id: "r", title: "Finished", outgoing: [out] }),
      job({ id: "d", title: "Closed", state: "done", outgoing: [out] }),
      job({
        id: "q",
        title: "Underway",
        origin: colleague,
        outgoing: [{ ...out, kind: "question" }],
      }),
    ]);
    render(<FrontDesk />);
    for (const name of [
      "Finished: has an answer to send",
      "Closed: has an answer to send",
      "Underway: has a question to send, for Sanne",
    ]) {
      const fig = screen.getByRole("button", { name });
      expect(fig).toHaveTextContent("\u2709");
      const card = within(fig.parentElement!);
      expect(
        card.getByText("Waits to be sent: Which **page**?"),
      ).toBeInTheDocument();
      expect(card.getByRole("button", { name: /^Open/ })).toBeInTheDocument();
    }
  });

  it("shows six figures and opens the list from the rest", async () => {
    const onOpenList = vi.fn();
    seed();
    seedJobs(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
        ready({ id: `j${n}`, title: `Job ${n}` }),
      ),
    );
    render(<FrontDesk onOpenList={onOpenList} />);
    expect(names()).toHaveLength(7);
    expect(names()[6]).toBe("Show all 8");
    expect(within(queue()).getByText("+2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show all 8" }));
    expect(onOpenList).toHaveBeenCalledOnce();
  });

  it("keeps the button the open list hangs on when few jobs are left", () => {
    seed();
    seedJobs([ready()]);
    useFloorStore.setState({ deskPopover: "list" });
    render(<FrontDesk />);
    const button = screen.getByRole("button", { name: "Close the list" });
    expect(button).toHaveAttribute("data-desk", "list");
    expect(button).toHaveTextContent("Close");
    act(() => useFloorStore.setState({ deskPopover: null }));
    expect(button).not.toBeInTheDocument();
  });

  it("answers a question from its card", async () => {
    seed();
    seedJobs([asking()]);
    render(<FrontDesk />);
    const card = within(
      screen.getByRole("button", { name: /asks you/ }).parentElement!,
    );
    expect(card.getByText("Fix the code or the test?")).toBeInTheDocument();
    expect(card.queryByRole("button", { name: /^Open/ })).toBeNull();
    await userEvent.click(card.getByRole("button", { name: /Fix the code/ }));
    expect(answer).toHaveBeenCalledWith("job-1", "q-1", "Fix the code");
  });

  it("counts a proposed routine as a question, decided in the thread", async () => {
    seed();
    seedJobs([job({ state: "needsYou", routineDraft: proposal() })]);
    render(<FrontDesk />);
    const card = within(
      screen.getByRole("button", { name: /asks you/ }).parentElement!,
    );
    expect(card.getByText(/^Create the routine/)).toBeInTheDocument();
    await userEvent.click(
      card.getByRole("button", { name: "Read and decide" }),
    );
    expect(useFloorStore.getState().jobId).toBe("job-1");
  });

  it("shows a result's status line with Open, and opens from either", async () => {
    seed();
    seedJobs([ready()]);
    render(<FrontDesk />);
    const card = within(
      screen.getByRole("button", { name: /has a result/ }).parentElement!,
    );
    expect(card.getByText("Pushed, checks are green")).toBeInTheDocument();
    await userEvent.click(
      card.getByRole("button", { name: "Open Fix the sample export" }),
    );
    expect(useFloorStore.getState().jobId).toBe("job-1");

    act(() => useFloorStore.getState().closeJob());
    await userEvent.click(screen.getByRole("button", { name: /has a result/ }));
    expect(useFloorStore.getState().jobId).toBe("job-1");
  });

  it("opens a figure with the keyboard and tabs into its card", async () => {
    const user = userEvent.setup();
    seed();
    seedJobs([ready()]);
    render(<FrontDesk />);
    const fig = screen.getByRole("button", { name: /has a result/ });
    fig.focus();
    await user.keyboard("{Enter}");
    expect(useFloorStore.getState().jobId).toBe("job-1");
    await user.tab();
    expect(
      screen.getByRole("button", { name: "Open Fix the sample export" }),
    ).toHaveFocus();
  });

  it("keeps the keyboard at the desk when the answered figure leaves", async () => {
    seed();
    seedJobs([asking()]);
    render(<FrontDesk />);
    const fig = screen.getByRole("button", { name: /asks you/ });
    const desk = screen.getByRole("region", { name: "Front desk" });
    act(() => fig.focus());
    await act(async () => seedJobs([job()]));
    expect(desk).toHaveFocus();
  });

  it("names a colleague under their figure and in the card", () => {
    seed();
    seedJobs([asking({ origin: colleague })]);
    render(<FrontDesk />);
    const fig = screen.getByRole("button", {
      name: "Fix the sample export: asks you, for Sanne",
    });
    expect(within(fig).getByText("Sanne")).toBeInTheDocument();
    expect(screen.getByText(/^For Sanne/)).toBeInTheDocument();
  });

  it("rings the agent's desk, if the job has one", () => {
    seed();
    seedJobs([
      ready({ id: "a", title: "A", agent: { name: "Ada", processId: "p-9" } }),
      ready({ id: "b", title: "B" }),
    ]);
    render(<FrontDesk />);
    fireEvent.mouseEnter(
      screen.getByRole("button", { name: /^A:/ }).parentElement!,
    );
    expect(useFloorStore.getState().hoverDesk).toBe("p-9");
    // Gone from under the pointer: no mouse leave comes.
    act(() => seedJobs([ready({ id: "b", title: "B" })]));
    expect(useFloorStore.getState().hoverDesk).toBeNull();
  });

  it("rings no desk for a job without an agent", () => {
    seed();
    seedJobs([ready({ id: "b", title: "B" })]);
    render(<FrontDesk />);
    fireEvent.mouseEnter(
      screen.getByRole("button", { name: /^B:/ }).parentElement!,
    );
    expect(useFloorStore.getState().hoverDesk).toBeNull();
  });

  it("says how many jobs need you", () => {
    seed();
    seedJobs([asking()]);
    render(<FrontDesk />);
    expect(screen.getByText("1 job needs you")).toBeInTheDocument();
    act(() => seedJobs([asking(), asking({ id: "b" })]));
    expect(screen.getByText("2 jobs need you")).toBeInTheDocument();
    act(() => seedJobs([job()]));
    expect(screen.getByText("1 job underway in the rooms")).toBeInTheDocument();
  });

  it("counts results apart, and leaves each at its own desk", async () => {
    seed();
    const project = { id: "proj-1", root: "/tmp/webshop", name: "Webshop" };
    seedJobs([
      ready({ id: "new", title: "Later", project }),
      ready({ id: "old", title: "First", project }),
    ]);
    render(<FrontDesk />);
    expect(screen.queryByText(/needs? you/)).toBeNull();
    expect(screen.queryByRole("list", { name: "For you" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "2 results to read" }),
    );
    expect(useFloorStore.getState().jobId).toBe("old");
  });

  describe("jobs without a project", () => {
    const own = { project: undefined };
    const rows = () =>
      within(screen.getByRole("list", { name: "At the front desk" }));

    it("shows each with what its helper does, and opens its thread", async () => {
      seed();
      seedJobs([
        job({ ...own, id: "a", title: "Look it up", origin: colleague }),
        job({
          ...own,
          id: "b",
          title: "Just given",
          state: "starting",
          agent: undefined,
          statusLine: "",
        }),
        job({ id: "c", title: "In a room" }),
      ]);
      render(<FrontDesk />);
      expect(screen.getByText("Working on 2 jobs")).toBeInTheDocument();
      expect(
        rows().getByText("For Sanne: Reading the files"),
      ).toBeInTheDocument();
      expect(rows().getByText("Finding the right project")).toBeInTheDocument();
      expect(rows().queryByText("In a room")).toBeNull();
      await userEvent.click(rows().getByRole("button", { name: /Look it up/ }));
      expect(useFloorStore.getState().jobId).toBe("a");
    });

    it("asks the longest waiting question itself, answered on the spot", async () => {
      seed();
      seedJobs([
        ready({ ...own, id: "r", title: "Found it" }),
        asking({ ...own, id: "new", title: "Asked later" }),
        asking({ ...own, id: "old", title: "Asked first" }),
      ]);
      render(<FrontDesk />);
      // Not a second time as a figure.
      expect(screen.queryByRole("list", { name: "For you" })).toBeNull();
      expect(screen.getAllByText("Fix the code or the test?")).toHaveLength(1);
      expect(
        rows()
          .getAllByRole("listitem")
          .map((li) => li.textContent?.includes("Asked first")),
      ).toEqual([true, false, false]);
      await userEvent.click(
        screen.getByRole("button", { name: /^Fix the code/ }),
      );
      expect(answer).toHaveBeenCalledWith("old", "q-1", "Fix the code");
      // Its title above the question leads to the thread.
      await userEvent.click(
        screen.getByRole("button", { name: "Asked first" }),
      );
      expect(useFloorStore.getState().jobId).toBe("old");
    });

    it("leaves the list when it is done", () => {
      seed();
      seedJobs([job({ ...own, state: "done" })]);
      render(<FrontDesk />);
      expect(
        screen.queryByRole("list", { name: "At the front desk" }),
      ).toBeNull();
    });
  });

  it("announces a new question once, and keeps the announcer mounted before it", () => {
    seed();
    seedJobs([job()]);
    render(<FrontDesk />);
    const said = () =>
      screen
        .queryAllByRole("status")
        .filter((el) => el.textContent?.includes("asks:"));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(said()).toHaveLength(0);
    act(() => seedJobs([asking()]));
    expect(said()).toHaveLength(1);
  });
});
