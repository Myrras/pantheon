// Runs in the app's window: imports each step and sends back what it returns.
/* global document, location, setTimeout */
import userEvent from "@testing-library/user-event";

// Its window is behind the user's own: without this nothing counts as seen.
document.hasFocus = () => true;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The first element for `selector` that says `text`; waits for it. */
async function find(selector, text = "", within = 10_000) {
  for (const end = Date.now() + within; Date.now() < end; await sleep(50)) {
    for (const found of document.querySelectorAll(selector)) {
      const says = `${found.ariaLabel ?? ""} ${found.textContent}`;
      if (says.includes(text)) return found;
    }
  }
  throw new Error(`no ${selector} with "${text}"`);
}

import.meta.hot.on("drive:run", async ({ at }) => {
  const result = {};
  try {
    const step = await import(/* @vite-ignore */ `/.podium/drive/step.js?at=${at}`);
    // A step for the job line over other apps says so: `export const quick = true`.
    if (!!step.quick !== location.search.includes("quick")) return;
    result.value = await step.default({ user: userEvent.setup(), find, sleep });
  } catch (error) {
    result.error = String(error?.message ?? error).slice(0, 4000);
  }
  import.meta.hot.send("drive:done", result);
});
