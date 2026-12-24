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
    const tg = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            ready?: () => void;
            expand?: () => void;
            setHeaderColor?: (color: string) => void;
          };
        };
      }
    ).Telegram?.WebApp;
    if (tg) {
      tg.ready?.();
      tg.expand?.();
      tg.setHeaderColor?.("#0F4C81");
    }
  } catch {
    // Ignore outside Telegram Mini App context
  }
  try {
    initAutoPWAUpdates();
  } catch (err) {
    console.warn("PWA init error:", err);
  }
}, 0);
