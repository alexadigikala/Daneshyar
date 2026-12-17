import { Headphones, ClipboardCheck, Download } from "lucide-react";
import { ModuleId, ModuleLaunchPreset } from "../../types/study";

export interface LabModuleProps {
  onLaunchModule: (target: ModuleId, preset: ModuleLaunchPreset) => void;
}

export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(digits);
}

export interface LabSliderRowProps {
  label: string;
  symbol: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

export function LabSliderRow({
  label,
  symbol,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: LabSliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">
          {label}{" "}
          <span className="font-mono text-slate-400" dir="ltr">
            ({symbol})
          </span>
        </span>
        <span
          className="font-mono font-bold text-[#0F4C81] tabular-nums"
          dir="ltr"
        >
          {fmt(value, step < 0.05 ? 2 : step < 1 ? 1 : 0)} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#0F4C81] cursor-pointer"
      />
    </div>
  );
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
) {
  const csvLines = [
    headers.join(","),
    ...rows.map((r) => r.map((cell) => String(cell)).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function LabActionFooter({
  topic,
  textbook,
  podcastLabel,
  examLabel,
  onLaunchModule,
  onExportCsv,
}: {
  topic: string;
  textbook: string;
  podcastLabel: string;
  examLabel: string;
  onLaunchModule: LabModuleProps["onLaunchModule"];
  onExportCsv?: () => void;
}) {
  return (
    <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() =>
          onLaunchModule("podcast", {
            key: Date.now(),
            topic,
            textbook,
          })
        }
        className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
      >
        <Headphones className="w-3.5 h-3.5 shrink-0" />
        <span>{podcastLabel}</span>
      </button>
      <button
        type="button"
        onClick={() =>
          onLaunchModule("exam", {
            key: Date.now(),
            topic,
            textbook,
          })
        }
        className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
      >
        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{examLabel}</span>
      </button>
      {onExportCsv && (
        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
          title="دانلود جدول داده‌های آزمایش"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>جدول داده‌ها</span>
        </button>
      )}
    </div>
  );
}
