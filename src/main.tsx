import { createRoot } from "react-dom/client";
import "@fontsource-variable/vazirmatn";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { initAutoPWAUpdates } from "./utils/pwaUpdater.ts";
import "./index.css";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
  (window as unknown as { __DANESHYAR_MOUNTED__?: boolean }).__DANESHYAR_MOUNTED__ =
    true;
}

window.setTimeout(() => {
  try {
    initAutoPWAUpdates();
  } catch (err) {
    console.warn("PWA init error:", err);
  }
}, 0);
