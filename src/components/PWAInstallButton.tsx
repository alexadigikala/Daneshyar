import { useEffect, useState } from "react";
import {
  Download,
  Smartphone,
  Share,
  X,
  WifiOff,
  RefreshCw,
  Check,
  Copy,
  Link2,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";
import {
  AppUpdateState,
  checkForAppUpdateNow,
  subscribeAppUpdateState,
} from "../utils/pwaUpdater";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const pwaLiveUrl =
    typeof window !== "undefined" ? window.location.origin : "";

  const handleCopyUrl = async () => {
    if (!pwaLiveUrl || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(pwaLiveUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 border border-[#0F4C81]/25 rounded-lg hover:bg-[#0F4C81]/15 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>نصب نسخه وب‌اپ (موبایل / سیستم)</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
          <span>
            {isIOS
              ? "نصب روی آیفون (iOS)"
              : "نصب روی گوشی و کامپیوتر"}
          </span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                نصب دانش‌یار روی آیفون، اندروید و کامپیوتر
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="بستن راهنما"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-slate-700">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-[#0F4C81]" />
                  <span>کاربران آیفون و آیپد (Safari):</span>
                </p>
                <p>
                  ۱. لینک برنامه را در مرورگر <strong>Safari</strong> باز کنید.
                  <br />
                  ۲. دکمه <strong>Share</strong> (مربع و فلش رو به بالا) را بزنید.
                  <br />
                  ۳. گزینه <strong>Add to Home Screen</strong> را انتخاب کنید تا مثل یک اپ واقعی روی صفحه آیفون نصب شود.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-slate-900">
                  کاربران اندروید، ویندوز و مک (Chrome / Edge):
                </p>
                <p>
                  از منوی مرورگر گزینه <strong>Install app</strong> یا{" "}
                  <strong>Add to Home screen</strong> را انتخاب کنید تا نسخه وب‌اپ مستقل اجرا شود و همه‌چیز خودکار آپدیت بماند.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <p className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#0F4C81]" />
                  <span>لینک مستقیم نصب نسخه وب‌اپ (PWA):</span>
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={pwaLiveUrl}
                    className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-white border border-slate-200 rounded-md text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F4C81] bg-white border border-[#0F4C81]/30 rounded-md hover:bg-[#0F4C81]/5 cursor-pointer shrink-0"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>کپی لینک</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function PWAUpdateCheckButton() {
  const [updateState, setUpdateState] = useState<AppUpdateState>("idle");

  useEffect(() => {
    return subscribeAppUpdateState(setUpdateState);
  }, []);

  return (
    <button
      type="button"
      disabled={updateState === "checking" || updateState === "updating"}
      onClick={() => void checkForAppUpdateNow(true)}
      className="w-full px-2 py-1.5 text-[11px] text-slate-500 hover:text-[#0F4C81] flex items-center gap-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
    >
      {updateState === "checking" || updateState === "updating" ? (
        <RefreshCw className="w-3.5 h-3.5 text-[#0F4C81] animate-spin shrink-0" />
      ) : updateState === "up_to_date" ? (
        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      ) : (
        <RefreshCw className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      )}
      <span>
        {updateState === "updating"
          ? "در حال اعمال نسخه جدید..."
          : updateState === "checking"
          ? "در حال بررسی بروزرسانی..."
          : updateState === "up_to_date"
          ? "برنامه کاملاً به‌روز است"
          : "آپدیت خودکار فعال · بررسی نسخه"}
      </span>
    </button>
  );
}

export function PWAUpdateBanner() {
  const [updateState, setUpdateState] = useState<AppUpdateState>("idle");

  useEffect(() => {
    return subscribeAppUpdateState(setUpdateState);
  }, []);

  if (updateState !== "updating") return null;

  return (
    <div className="no-print fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-xs font-semibold text-white shadow-md">
      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
      <span>نسخه جدید دانش‌یار دریافت شد؛ در حال بروزرسانی خودکار...</span>
    </div>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md">
      <WifiOff className="w-3.5 h-3.5" />
      <span>حالت آفلاین — دسترسی به جزوه‌ها و آرشیو ذخیره‌شده فعال است</span>
    </div>
  );
}
