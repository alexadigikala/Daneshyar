import { registerSW } from "virtual:pwa-register";

export type AppUpdateState =
  | "idle"
  | "checking"
  | "up_to_date"
  | "updating";

type UpdateListener = (state: AppUpdateState) => void;

const RELOAD_GUARD_KEY = "daneshyar_last_sw_reload_ts";
const RELOAD_COOLDOWN_MS = 60_000;

let initialized = false;
let initialBuildId: string | null = null;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let reloading = false;
let lastAutoCheckAt = 0;
let currentState: AppUpdateState = "idle";
const listeners = new Set<UpdateListener>();

function emitState(state: AppUpdateState) {
  currentState = state;
  listeners.forEach((fn) => fn(state));
}

export function subscribeAppUpdateState(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function getSafeServiceWorkerContainer(): ServiceWorkerContainer | null {
  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      return navigator.serviceWorker;
    }
  } catch {
    // Sandboxed iframes or restricted mobile webviews throw SecurityError
  }
  return null;
}

function canAutoReloadNow(): boolean {
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (raw) {
      const elapsed = Date.now() - Number(raw);
      if (Number.isFinite(elapsed) && elapsed < RELOAD_COOLDOWN_MS) {
        return false;
      }
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // Ignore sessionStorage restrictions
  }
  return true;
}

function triggerReloadOnce() {
  if (reloading) return;
  if (!canAutoReloadNow()) {
    emitState("idle");
    return;
  }
  reloading = true;
  emitState("updating");
  window.setTimeout(() => {
    window.location.reload();
  }, 450);
}

async function fetchLatestBuildId(): Promise<string | null> {
  try {
    const res = await fetch(`/api/app-version?t=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return null;
    const data = (await res.json()) as { buildId?: string };
    return typeof data.buildId === "string" ? data.buildId : null;
  } catch {
    return null;
  }
}

export async function clearStaleCachesAndReload(): Promise<void> {
  try {
    const sw = getSafeServiceWorkerContainer();
    if (sw) {
      const regs = await sw.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch {
    // Ignore cleanup errors
  }
  window.location.reload();
}

export async function checkForAppUpdateNow(manual = false): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.onLine) {
    return false;
  }
  const now = Date.now();
  if (!manual && now - lastAutoCheckAt < 30_000) {
    return false;
  }
  lastAutoCheckAt = now;

  if (manual) {
    emitState("checking");
  }

  let updateTriggered = false;

  try {
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        updateTriggered = true;
        emitState("updating");
        if (updateSwFn && canAutoReloadNow()) {
          await updateSwFn(true);
        } else {
          triggerReloadOnce();
        }
        return true;
      }
    }

    // Only auto-reload on buildId changes in production or when user manually checks
    if (!import.meta.env.DEV || manual) {
      const latestBuildId = await fetchLatestBuildId();
      if (latestBuildId) {
        if (!initialBuildId) {
          initialBuildId = latestBuildId;
        } else if (latestBuildId !== initialBuildId) {
          updateTriggered = true;
          emitState("updating");
          if (swRegistration) {
            await swRegistration.update().catch(() => {});
            if (swRegistration.waiting && updateSwFn && canAutoReloadNow()) {
              await updateSwFn(true);
              return true;
            }
          }
          triggerReloadOnce();
          return true;
        }
      }
    }

    if (manual && !updateTriggered) {
      emitState("up_to_date");
      window.setTimeout(() => {
        if (currentState === "up_to_date") {
          emitState("idle");
        }
      }, 3000);
    } else if (!updateTriggered) {
      emitState("idle");
    }
  } catch {
    if (!updateTriggered) {
      emitState("idle");
    }
  }

  return updateTriggered;
}

export function initAutoPWAUpdates() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  try {
    const sw = getSafeServiceWorkerContainer();

    // Purge any legacy page/asset caches that previously trapped navigation
    if (typeof caches !== "undefined") {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (k) =>
                  k.includes("daneshyar-pages") ||
                  k.includes("daneshyar-assets") ||
                  (import.meta.env.DEV && k.includes("workbox"))
              )
              .map((k) => caches.delete(k).catch(() => false))
          )
        )
        .catch(() => {});
    }

    let hasActiveController = Boolean(sw?.controller);

    void fetchLatestBuildId().then((id) => {
      if (id && !initialBuildId) {
        initialBuildId = id;
      }
    });

    if (sw) {
      if (import.meta.env.DEV) {
        // Never keep a Service Worker registered in dev mode (prevents stale dev-sw lockouts)
        void sw
          .getRegistrations()
          .then((regs) =>
            Promise.all(regs.map((r) => r.unregister().catch(() => false)))
          )
          .catch(() => {});
      } else {
        sw.addEventListener("controllerchange", () => {
          if (hasActiveController) {
            triggerReloadOnce();
          } else {
            hasActiveController = true;
          }
        });

        updateSwFn = registerSW({
          immediate: true,
          onNeedRefresh() {
            emitState("updating");
            if (updateSwFn && canAutoReloadNow()) {
              void updateSwFn(true);
            } else {
              triggerReloadOnce();
            }
          },
          onRegisteredSW(_swUrl, registration) {
            swRegistration = registration;
            if (!registration) return;

            void registration.update().catch(() => {});

            window.setInterval(() => {
              if (document.visibilityState === "visible") {
                void checkForAppUpdateNow(false);
              }
            }, 3 * 60 * 1000);
          },
          onRegisterError(err) {
            console.warn("PWA SW registration skipped:", err);
          },
        });
      }
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        void checkForAppUpdateNow(false);
      }
    });
    window.addEventListener("online", () => {
      void checkForAppUpdateNow(false);
    });
  } catch (err) {
    console.warn("PWA updater init skipped safely:", err);
  }
}
