import React from "react";
import ReactDOM from "react-dom/client";

import "./styles/global.css";

// The job line over other apps loads without the rest of Podium.
const quick = new URLSearchParams(window.location.search).has("quick");
const loading = quick
  ? import("./components/QuickJob").then((m) => m.QuickJob)
  : import("./App").then((m) => m.default);

void loading.then((Root) =>
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>,
  ),
);
