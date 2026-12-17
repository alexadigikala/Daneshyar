import { useEffect, useRef, useState } from "react";
import {
  GitBranch,
  Loader2,
  Download,
  RotateCcw,
  FileSpreadsheet,
  AlertTriangle,
  ArrowLeftRight,
  Compass,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Sparkles,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ConceptBranchNode,
  ConceptMapData,
  ModuleLaunchPreset,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { exportElementToPdf } from "../utils/pdfExporter";

interface ConceptMapBuilderProps {
  initialData?: ConceptMapData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveItem: (title: string, subtitle: string, data: ConceptMapData) => void;
}

const SAMPLE_MAPS = [
  {
    topic: "فصل ۷ و ۸: کار، انرژی جنبشی و پایستگی انرژی مکانیکی",
    book: "فیزیک پایه ۱ هالیدی",
  },
  {
    topic: "روش‌های انتگرال‌گیری (تغییر متغیر، جز به جز، کسرهای جزئی و مثلثاتی)",
    book: "حساب دیفرانسیل و انتگرال توماس",
  },
  {
    topic: "تحلیل گره، تحلیل مش، قضیه تونن، نورتن و انتقال توان بیشینه",
    book: "مبانی مدارهای الکتریکی سادیکو",
  },
  {
    topic: "معادلات دیفرانسیل مرتبه اول و دوم خطی با ضرایب ثابت و تبدیل لاپلاس",
    book: "معادلات دیفرانسیل معمولی بویس و دیپریما",
  },
];

const CATEGORY_META: Record<
  ConceptBranchNode["category"],
  { label: string; badgeText: string; stroke: string; surface: string }
> = {
  definition: {
    label: "مفهوم و تعریف",
    badgeText: "text-[#0F4C81]",
    stroke: "#0F4C81",
    surface: "bg-[#0F4C81]/5 border-[#0F4C81]/20",
  },
  law: {
    label: "قانون و قضیه",
    badgeText: "text-emerald-800",
    stroke: "#059669",
    surface: "bg-emerald-50/60 border-emerald-200/80",
  },
  formula: {
    label: "روابط و فرمول‌ها",
    badgeText: "text-sky-800",
    stroke: "#0284C7",
    surface: "bg-sky-50/60 border-sky-200/80",
  },
  method: {
    label: "روش حل مسئله",
    badgeText: "text-indigo-800",
    stroke: "#4338CA",
    surface: "bg-indigo-50/50 border-indigo-200/80",
  },
  warning: {
    label: "نکته و دام امتحانی",
    badgeText: "text-amber-800",
    stroke: "#D97706",
    surface: "bg-amber-50/60 border-amber-200/80",
  },
};

function InteractiveConceptGraph({
  data,
  selectedBranchId,
  onSelectBranch,
}: {
  data: ConceptMapData;
  selectedBranchId: string | null;
  onSelectBranch: (id: string) => void;
}) {
  const branches = data.branches || [];
  const half = Math.ceil(branches.length / 2);
  const rightCol = branches.slice(0, half);
  const leftCol = branches.slice(half);

  const W = 920;
  const rowGap = 112;
  const maxRows = Math.max(rightCol.length, leftCol.length, 1);
  const H = Math.max(300, maxRows * rowGap + 70);
  const cx = W / 2;
  const cy = H / 2;

  const boxW = 248;
  const boxH = 74;
  const rightX = W - boxW - 22;
  const leftX = 22;

  const getY = (idx: number, count: number) => {
    const totalH = (count - 1) * rowGap;
    return cy - totalH / 2 + idx * rowGap;
  };

  const truncate = (s: string, max = 30) =>
    s.length > max ? `${s.slice(0, max - 1)}…` : s;

  return (
    <div className="bg-[#0B192C] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-3 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <span className="font-bold text-white">
          نمای گرافیکی ارتباط شاخه‌های فصل
        </span>
        <span className="text-slate-400">
          روی هر شاخه کلیک کنید تا جزئیات و فرمول‌هایش برجسته شود
        </span>
      </div>

      <div dir="ltr" className="min-w-[680px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none">
          {/* Bezier Connections — Right Column */}
          {rightCol.map((b, idx) => {
            const by = getY(idx, rightCol.length);
            const meta = CATEGORY_META[b.category] || CATEGORY_META.definition;
            const isSel = selectedBranchId === b.id;
            const x1 = cx + 98;
            const x2 = rightX;
            const mid = (x1 + x2) / 2;
            return (
              <path
                key={`e-r-${b.id}`}
                d={`M ${x1} ${cy} C ${mid} ${cy}, ${mid} ${by}, ${x2} ${by}`}
                fill="none"
                stroke={isSel ? "#38bdf8" : meta.stroke}
                strokeWidth={isSel ? "3" : "2"}
                opacity={isSel ? "1" : "0.7"}
              />
            );
          })}

          {/* Bezier Connections — Left Column */}
          {leftCol.map((b, idx) => {
            const by = getY(idx, leftCol.length);
            const meta = CATEGORY_META[b.category] || CATEGORY_META.definition;
            const isSel = selectedBranchId === b.id;
            const x1 = cx - 98;
            const x2 = leftX + boxW;
            const mid = (x1 + x2) / 2;
            return (
              <path
                key={`e-l-${b.id}`}
                d={`M ${x1} ${cy} C ${mid} ${cy}, ${mid} ${by}, ${x2} ${by}`}
                fill="none"
                stroke={isSel ? "#38bdf8" : meta.stroke}
                strokeWidth={isSel ? "3" : "2"}
                opacity={isSel ? "1" : "0.7"}
              />
            );
          })}

          {/* Central Hub */}
          <g>
            <rect
              x={cx - 102}
              y={cy - 44}
              width="204"
              height="88"
              rx="16"
              fill="#0F4C81"
              stroke="#7dd3fc"
              strokeWidth="2.2"
            />
            <text
              x={cx}
              y={cy - 10}
              fill="#bae6fd"
              fontSize="11"
              textAnchor="middle"
              fontFamily="Vazirmatn, sans-serif"
            >
              هسته محوری فصل
            </text>
            <text
              x={cx}
              y={cy + 14}
              fill="#ffffff"
              fontSize="13.5"
              fontWeight="700"
              textAnchor="middle"
              fontFamily="Vazirmatn, sans-serif"
            >
              {truncate(data.centralConcept || data.title, 26)}
            </text>
          </g>

          {/* Right Branch Nodes */}
          {rightCol.map((b, idx) => {
            const by = getY(idx, rightCol.length);
            const meta = CATEGORY_META[b.category] || CATEGORY_META.definition;
            const isSel = selectedBranchId === b.id;
            return (
              <g
                key={`n-r-${b.id}`}
                onClick={() => onSelectBranch(b.id)}
                className="cursor-pointer"
              >
                <rect
                  x={rightX}
                  y={by - boxH / 2}
                  width={boxW}
                  height={boxH}
                  rx="12"
                  fill={isSel ? "#132c47" : "#07111E"}
                  stroke={isSel ? "#38bdf8" : meta.stroke}
                  strokeWidth={isSel ? "2.4" : "1.5"}
                />
                <text
                  x={rightX + boxW - 14}
                  y={by - 10}
                  fill="#94a3b8"
                  fontSize="10.5"
                  textAnchor="end"
                  fontFamily="Vazirmatn, sans-serif"
                >
                  {meta.label} · {b.children?.length || 0} زیرمفهوم
                </text>
                <text
                  x={rightX + boxW - 14}
                  y={by + 15}
                  fill="#f8fafc"
                  fontSize="13"
                  fontWeight="700"
                  textAnchor="end"
                  fontFamily="Vazirmatn, sans-serif"
                >
                  {truncate(b.title, 28)}
                </text>
              </g>
            );
          })}

          {/* Left Branch Nodes */}
          {leftCol.map((b, idx) => {
            const by = getY(idx, leftCol.length);
            const meta = CATEGORY_META[b.category] || CATEGORY_META.definition;
            const isSel = selectedBranchId === b.id;
            return (
              <g
                key={`n-l-${b.id}`}
                onClick={() => onSelectBranch(b.id)}
                className="cursor-pointer"
              >
                <rect
                  x={leftX}
                  y={by - boxH / 2}
                  width={boxW}
                  height={boxH}
                  rx="12"
                  fill={isSel ? "#132c47" : "#07111E"}
                  stroke={isSel ? "#38bdf8" : meta.stroke}
                  strokeWidth={isSel ? "2.4" : "1.5"}
                />
                <text
                  x={leftX + boxW - 14}
                  y={by - 10}
                  fill="#94a3b8"
                  fontSize="10.5"
                  textAnchor="end"
                  fontFamily="Vazirmatn, sans-serif"
                >
                  {meta.label} · {b.children?.length || 0} زیرمفهوم
                </text>
                <text
                  x={leftX + boxW - 14}
                  y={by + 15}
                  fill="#f8fafc"
                  fontSize="13"
                  fontWeight="700"
                  textAnchor="end"
                  fontFamily="Vazirmatn, sans-serif"
                >
                  {truncate(b.title, 28)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ConceptMapBuilder({
  initialData,
  launchPreset,
  onSaveItem,
}: ConceptMapBuilderProps) {
  const [topic, setTopic] = useState("");
  const [textbook, setTextbook] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [mapData, setMapData] = useState<ConceptMapData | null>(
    initialData || null
  );
  const [viewMode, setViewMode] = useState<"map" | "cheatsheet">("map");
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [collapsedBranches, setCollapsedBranches] = useState<
    Record<string, boolean>
  >({});

  const [isGenerating, setIsGenerating] = useState(false);
  const [exportingMode, setExportingMode] = useState<
    null | "cheatsheet" | "full_map"
  >(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cheatSheetPdfRef = useRef<HTMLDivElement>(null);
  const fullMapPdfRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialData) {
      setMapData(initialData);
      setSelectedBranchId(initialData.branches?.[0]?.id || null);
      setCollapsedBranches({});
      setViewMode("map");
    }
  }, [initialData]);

  useEffect(() => {
    if (launchPreset) {
      setTopic(launchPreset.topic);
      setTextbook(launchPreset.textbook);
      if (launchPreset.extraNotes) {
        setSourceText(launchPreset.extraNotes);
      }
      setMapData(null);
      setErrorMsg(null);
    }
  }, [launchPreset]);

  const handleGenerate = async () => {
    const attachedFiles =
      media.images?.map((item) => ({
        base64: item.base64,
        mimeType: item.mimeType,
      })) || [];

    if (!topic.trim() && !sourceText.trim() && attachedFiles.length === 0) {
      setErrorMsg(
        "لطفاً عنوان فصل، متن جزوه یا فایل پی‌دی‌اف/عکس اسلایدهای استاد را وارد کنید."
      );
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/ai/concept-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          textbook: textbook.trim(),
          sourceText: sourceText.trim(),
          academicLevel,
          images: attachedFiles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در تولید نقشه مفهومی");
      }

      const typed = data as ConceptMapData;
      setMapData(typed);
      setSelectedBranchId(typed.branches?.[0]?.id || null);
      setCollapsedBranches({});
      setViewMode("map");
      onSaveItem(
        typed.title || topic.trim() || "نقشه مفهومی و برگه فرمول",
        `${typed.courseName || textbook.trim() || "درس دانشگاهی"} · ${
          typed.branches?.length || 0
        } شاخه مفهومی`,
        typed
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور هوشمند"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportPdf = async (mode: "cheatsheet" | "full_map") => {
    if (!mapData || exportingMode) return;
    const target =
      mode === "cheatsheet" ? cheatSheetPdfRef.current : fullMapPdfRef.current;
    if (!target) return;

    setExportingMode(mode);
    setExportProgress("در حال آماده‌سازی صفحه چاپی...");
    setErrorMsg(null);
    try {
      const cleanName = (mapData.title || "concept-map").slice(0, 42);
      const suffix =
        mode === "cheatsheet" ? "برگه-فرمول-شب-امتحان" : "نقشه-مفهومی-کامل";
      await exportElementToPdf({
        element: target,
        fileName: `${cleanName}-${suffix}`,
        headerTitle:
          mode === "cheatsheet"
            ? `برگه فرمول شب امتحان · ${mapData.title}`
            : `نقشه مفهومی · ${mapData.title}`,
        headerSubtitle: mapData.textbookRef || mapData.courseName || "دانش‌یار",
        onProgress: (cur, tot) => {
          setExportProgress(`در حال صفحه‌بندی بخش ${cur} از ${tot}...`);
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ساخت فایل پی‌دی‌اف"
      );
    } finally {
      setExportingMode(null);
      setExportProgress(null);
    }
  };

  const handleSelectGraphBranch = (id: string) => {
    setSelectedBranchId(id);
    setCollapsedBranches((prev) => ({ ...prev, [id]: false }));
    const el = document.getElementById(`concept-branch-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const totalFormulasCount = (mapData?.cheatSheetGroups || []).reduce(
    (sum, g) => sum + (g.items?.length || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Input Form */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              نقشه مفهومی فصل و برگه خلاصه فرمول شب امتحان
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              فایل پی‌دی‌اف اسلاید استاد، عکس جزوه یا نام فصل را بدهید تا کل ارتباطات فصل و یک برگه فرمول‌نامه فشرده چاپی برایتان ساخته شود.
            </p>
          </div>
          {mapData && (
            <button
              type="button"
              onClick={() => {
                setMapData(null);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ساخت نقشه جدید</span>
            </button>
          )}
        </div>

        {!mapData && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  عنوان فصل یا مبحث
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="مثلاً: کار و انرژی، روش‌های انتگرال‌گیری یا تحلیل گره و مش"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نام درس یا کتاب مرجع (اختیاری)
                </label>
                <input
                  type="text"
                  value={textbook}
                  onChange={(e) => setTextbook(e.target.value)}
                  placeholder="مثلاً: فیزیک ۱ هالیدی، ریاضی ۱ توماس یا مدار سادیکو"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  مقطع تحصیلی
                </label>
                <select
                  value={academicLevel}
                  onChange={(e) =>
                    setAcademicLevel(e.target.value as AcademicLevel)
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="کارشناسی">کارشناسی</option>
                  <option value="کارشناسی ارشد">کارشناسی ارشد</option>
                  <option value="دکتری و پژوهش">دکتری و پژوهش</option>
                  <option value="کنکور ارشد / المپیاد">
                    کنکور ارشد / المپیاد
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                متن جزوه یا سرفصل‌های دلخواه (اختیاری — می‌توانید مستقیم فایل پی‌دی‌اف آپلود کنید)
              </label>
              <textarea
                rows={3}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="متن جزوه یا فهرست نکات استاد را اینجا بگذارید یا با دکمه پایین، فایل پی‌دی‌اف اسلایدها و جزوه را مستقیم بارگذاری کنید..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] leading-relaxed"
              />
            </div>

            <MultimodalComposer
              media={media}
              onMediaChange={setMedia}
              onTranscriptReceived={(text) =>
                setTopic((prev) => (prev ? `${prev} ${text}` : text))
              }
              onSourceTextImported={(text) =>
                setSourceText((prev) => (prev ? `${prev}\n\n${text}` : text))
              }
              disabled={isGenerating}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>نمونه سریع:</span>
                {SAMPLE_MAPS.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setTopic(s.topic);
                      setTextbook(s.book);
                    }}
                    className="text-[#0F4C81] hover:underline cursor-pointer"
                  >
                    {s.topic.split("(")[0].trim()}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال ترسیم نقشه مفهومی و برگه فرمول...</span>
                  </>
                ) : (
                  <>
                    <GitBranch className="w-4 h-4" />
                    <span>تولید نقشه مفهومی + برگه فرمول</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {errorMsg && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Empty State */}
      {!mapData && !isGenerating && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2.5">
          <Sparkles className="w-6 h-6 text-[#0F4C81] mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            کل فصل را در یک نگاه ببینید و برگه فرمول شب امتحان را چاپ کنید
          </p>
          <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
            این بخش مفاهیم پراکنده جزوه یا فایل پی‌دی‌اف اسلاید استاد را به یک درخت ارتباطی شفاف، جدول تصمیم‌گیری سریع سر جلسه و یک برگه خلاصه فرمول استاندارد چاپی تبدیل می‌کند.
          </p>
        </div>
      )}

      {/* Results View */}
      {mapData && (
        <div className="space-y-6">
          {/* Header Bar + Mode Switcher + Direct PDF Downloads */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{mapData.courseName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{mapData.textbookRef}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0F4C81] tabular-nums">
                    {mapData.branches?.length || 0} شاخه مفهومی ·{" "}
                    {totalFormulasCount} فرمول و رابطه کلیدی
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  {mapData.title}
                </h3>
                {mapData.centralSummary && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {mapData.centralSummary}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(exportingMode)}
                  onClick={() => void handleExportPdf("cheatsheet")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingMode === "cheatsheet" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  )}
                  <span>دانلود PDF برگه فرمول شب امتحان</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingMode)}
                  onClick={() => void handleExportPdf("full_map")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F4C81] bg-white border border-[#0F4C81]/30 rounded-lg hover:bg-[#0F4C81]/5 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingMode === "full_map" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>دانلود PDF نقشه کامل</span>
                </button>
              </div>
            </div>

            {exportingMode && exportProgress && (
              <div className="flex items-center gap-2.5 text-xs text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-xl px-4 py-2.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{exportProgress}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === "map"
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>نقشه مفهومی و درخت ارتباطات</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cheatsheet")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === "cheatsheet"
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>برگه خلاصه فرمول شب امتحان</span>
              </button>
            </div>
          </section>

          {/* VIEW 1: INTERACTIVE CONCEPT MAP & TREE */}
          {viewMode === "map" && (
            <div className="space-y-6">
              <InteractiveConceptGraph
                data={mapData}
                selectedBranchId={selectedBranchId}
                onSelectBranch={handleSelectGraphBranch}
              />

              {/* Expandable Branch Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {(mapData.branches || []).map((branch, idx) => {
                  const meta =
                    CATEGORY_META[branch.category] || CATEGORY_META.definition;
                  const isSelected = selectedBranchId === branch.id;
                  const isCollapsed = Boolean(collapsedBranches[branch.id]);

                  return (
                    <article
                      key={branch.id || idx}
                      id={`concept-branch-${branch.id}`}
                      className={`bg-white rounded-2xl border p-5 sm:p-6 space-y-4 transition-colors ${
                        isSelected
                          ? "border-[#0F4C81] ring-1 ring-[#0F4C81]/20"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className={`font-bold ${meta.badgeText}`}>
                              {meta.label}
                            </span>
                            {branch.subtitle && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-500 truncate">
                                  {branch.subtitle}
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-slate-900">
                            {idx + 1}. {branch.title}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedBranches((prev) => ({
                              ...prev,
                              [branch.id]: !prev[branch.id],
                            }))
                          }
                          aria-label="باز یا بسته کردن زیرشاخه‌ها"
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                        >
                          {isCollapsed ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronUp className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="text-sm text-slate-700 leading-relaxed">
                        <AcademicMarkdown content={branch.keyIdea} />
                      </div>

                      {branch.formulaLatex && (
                        <div className={`p-3.5 rounded-xl border ${meta.surface}`}>
                          <AcademicMarkdown
                            content={branch.formulaLatex}
                            displayMath
                          />
                        </div>
                      )}

                      {branch.whenToUse && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          <span className="font-bold text-slate-800 ml-1">
                            کاربرد در امتحان:
                          </span>
                          <AcademicMarkdown content={branch.whenToUse} inline />
                        </p>
                      )}

                      {!isCollapsed &&
                        branch.children &&
                        branch.children.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 space-y-3">
                            {branch.children.map((child, cIdx) => (
                              <div
                                key={cIdx}
                                className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5"
                              >
                                <div className="text-xs font-bold text-slate-900">
                                  {child.title}
                                </div>
                                <div className="text-xs text-slate-700 leading-relaxed">
                                  <AcademicMarkdown content={child.detail} />
                                </div>
                                {child.formulaLatex && (
                                  <div className="pt-1">
                                    <AcademicMarkdown
                                      content={child.formulaLatex}
                                      displayMath
                                    />
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                    </article>
                  );
                })}
              </div>

              {/* Cross-Links Between Branches */}
              {mapData.crossLinks && mapData.crossLinks.length > 0 && (
                <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <ArrowLeftRight className="w-4 h-4 text-[#0F4C81]" />
                    <span>پل‌های ارتباطی میان مفاهیم فصل</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {mapData.crossLinks.map((edge, i) => (
                      <div
                        key={i}
                        className="py-3 flex flex-wrap items-center gap-2 text-sm"
                      >
                        <span className="font-bold text-[#0F4C81]">
                          {edge.fromBranchTitle}
                        </span>
                        <span className="text-slate-400">←</span>
                        <span className="font-bold text-slate-900">
                          {edge.toBranchTitle}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          |
                        </span>
                        <span className="text-slate-600 text-xs sm:text-sm">
                          <AcademicMarkdown content={edge.relationLabel} inline />
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Quick Decision Guide */}
              {mapData.quickDecisionTree &&
                mapData.quickDecisionTree.length > 0 && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                      <Compass className="w-4 h-4 text-[#0F4C81]" />
                      <span>راهنمای تصمیم‌گیری سریع سر جلسه امتحان</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {mapData.quickDecisionTree.map((rule, i) => (
                        <div
                          key={i}
                          className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2"
                        >
                          <div className="text-xs font-bold text-slate-800">
                            اگر دیدی:{" "}
                            <span className="font-normal text-slate-700">
                              <AcademicMarkdown content={rule.ifYouSee} inline />
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#0F4C81]">
                            سریع انجام بده:{" "}
                            <span className="font-medium text-slate-900">
                              <AcademicMarkdown content={rule.thenUse} inline />
                            </span>
                          </div>
                          {rule.formulaLatex && (
                            <div className="pt-1">
                              <AcademicMarkdown
                                content={rule.formulaLatex}
                                displayMath
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}
            </div>
          )}

          {/* VIEW 2: EXAM-NIGHT ONE-PAGE FORMULA CHEAT SHEET */}
          {viewMode === "cheatsheet" && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-7">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-5 h-5 text-[#0F4C81]" />
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900">
                      برگه خلاصه فرمول و مرور فوری شب امتحان
                    </h4>
                    <p className="text-xs text-slate-500">
                      {mapData.courseName} · {mapData.title}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  طراحی‌شده برای چاپ فشرده روی کاغذ A4
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {(mapData.cheatSheetGroups || []).map((group, gIdx) => (
                  <div
                    key={gIdx}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5 space-y-3"
                  >
                    <h5 className="text-sm font-extrabold text-[#0F4C81] pb-2 border-b border-slate-200/80">
                      {gIdx + 1}. {group.groupTitle}
                    </h5>
                    <div className="divide-y divide-slate-200/60">
                      {(group.items || []).map((item, fIdx) => (
                        <div key={fIdx} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="text-xs font-bold text-slate-900">
                            {item.name}
                          </div>
                          <div className="bg-white border border-slate-200/70 rounded-lg px-3 py-1.5">
                            <AcademicMarkdown
                              content={item.formulaLatex}
                              displayMath
                            />
                          </div>
                          <div className="text-[11.5px] text-slate-600 leading-relaxed">
                            <AcademicMarkdown
                              content={item.conditionOrUnit}
                              inline
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {mapData.lastMinuteTraps && mapData.lastMinuteTraps.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>هشدارهای لحظه آخر قبل از ورود به جلسه امتحان</span>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-800 list-disc pr-5 leading-relaxed">
                    {mapData.lastMinuteTraps.map((trap, i) => (
                      <li key={i}>
                        <AcademicMarkdown content={trap} inline />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* DEDICATED OFFSCREEN A4 STAGE 1: COMPACT EXAM-NIGHT CHEAT SHEET PDF */}
          <div
            aria-hidden="true"
            className="fixed -left-[9999px] top-0 pointer-events-none"
          >
            <div
              ref={cheatSheetPdfRef}
              dir="rtl"
              className="pdf-export-stage w-[794px] bg-white text-slate-900 p-8 space-y-5"
            >
              <div
                data-pdf-block
                className="pb-3 border-b-2 border-[#0F4C81] flex items-end justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-bold text-[#0F4C81]">
                    برگه خلاصه فرمول شب امتحان · دانش‌یار
                  </div>
                  <h1 className="text-xl font-extrabold text-slate-900 mt-1">
                    {mapData.title}
                  </h1>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {mapData.courseName} · {mapData.textbookRef}
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 text-left">
                  {mapData.centralConcept}
                </div>
              </div>

              {(mapData.cheatSheetGroups || []).map((group, gIdx) => (
                <div
                  key={gIdx}
                  data-pdf-block
                  className="border border-slate-300 rounded-xl p-4 space-y-2.5 bg-slate-50/40"
                >
                  <div className="text-sm font-extrabold text-[#0F4C81] pb-1.5 border-b border-slate-200">
                    {gIdx + 1}. {group.groupTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {(group.items || []).map((item, fIdx) => (
                      <div
                        key={fIdx}
                        className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5"
                      >
                        <div className="text-xs font-bold text-slate-900">
                          {item.name}
                        </div>
                        <AcademicMarkdown
                          content={item.formulaLatex}
                          displayMath
                        />
                        <div className="text-[11px] text-slate-600 leading-relaxed">
                          <AcademicMarkdown
                            content={item.conditionOrUnit}
                            inline
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {mapData.quickDecisionTree &&
                mapData.quickDecisionTree.length > 0 && (
                  <div
                    data-pdf-block
                    className="border border-slate-300 rounded-xl p-4 space-y-2"
                  >
                    <div className="text-sm font-extrabold text-slate-900">
                      جدول تصمیم‌گیری سریع سر جلسه امتحان
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {mapData.quickDecisionTree.map((rule, i) => (
                        <div
                          key={i}
                          className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1"
                        >
                          <div>
                            <strong className="text-slate-800">نشانه: </strong>
                            <AcademicMarkdown content={rule.ifYouSee} inline />
                          </div>
                          <div>
                            <strong className="text-[#0F4C81]">روش حل: </strong>
                            <AcademicMarkdown content={rule.thenUse} inline />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {mapData.lastMinuteTraps && mapData.lastMinuteTraps.length > 0 && (
                <div
                  data-pdf-block
                  className="border border-amber-300 bg-amber-50/60 rounded-xl p-4 space-y-2"
                >
                  <div className="text-sm font-extrabold text-amber-900">
                    هشدارها و دام‌های رایج شب امتحان
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-800 list-disc pr-5 leading-relaxed">
                    {mapData.lastMinuteTraps.map((trap, i) => (
                      <li key={i}>
                        <AcademicMarkdown content={trap} inline />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* DEDICATED OFFSCREEN A4 STAGE 2: FULL CONCEPT MAP PDF */}
            <div
              ref={fullMapPdfRef}
              dir="rtl"
              className="pdf-export-stage w-[794px] bg-white text-slate-900 p-8 space-y-5 mt-8"
            >
              <div
                data-pdf-block
                className="pb-4 border-b-2 border-[#0F4C81] space-y-1.5"
              >
                <div className="text-xs font-bold text-[#0F4C81]">
                  نقشه مفهومی جامع و فرمول‌نامه فصل · دانش‌یار
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900">
                  {mapData.title}
                </h1>
                <div className="text-xs text-slate-600">
                  {mapData.courseName} · {mapData.textbookRef}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed pt-1">
                  <strong>هسته محوری: </strong>
                  {mapData.centralConcept} — {mapData.centralSummary}
                </p>
              </div>

              {(mapData.branches || []).map((b, idx) => {
                const meta =
                  CATEGORY_META[b.category] || CATEGORY_META.definition;
                return (
                  <div
                    key={b.id || idx}
                    data-pdf-block
                    className="border border-slate-300 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div className="text-base font-extrabold text-slate-900">
                        {idx + 1}. {b.title}
                      </div>
                      <div className={`text-xs font-bold ${meta.badgeText}`}>
                        {meta.label}
                      </div>
                    </div>
                    <div className="text-sm text-slate-800 leading-relaxed">
                      <AcademicMarkdown content={b.keyIdea} />
                    </div>
                    {b.formulaLatex && (
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <AcademicMarkdown content={b.formulaLatex} displayMath />
                      </div>
                    )}
                    {b.children && b.children.length > 0 && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        {b.children.map((c, ci) => (
                          <div
                            key={ci}
                            className="p-3 bg-slate-50/70 rounded-lg border border-slate-200 space-y-1"
                          >
                            <div className="text-xs font-bold text-slate-900">
                              {c.title}
                            </div>
                            <div className="text-xs text-slate-700 leading-relaxed">
                              <AcademicMarkdown content={c.detail} />
                            </div>
                            {c.formulaLatex && (
                              <AcademicMarkdown
                                content={c.formulaLatex}
                                displayMath
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {mapData.crossLinks && mapData.crossLinks.length > 0 && (
                <div
                  data-pdf-block
                  className="border border-slate-300 rounded-xl p-5 space-y-2.5"
                >
                  <div className="text-base font-extrabold text-[#0F4C81]">
                    ارتباط میان شاخه‌های فصل
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-800">
                    {mapData.crossLinks.map((e, i) => (
                      <div key={i} className="leading-relaxed">
                        <strong>{e.fromBranchTitle}</strong> ←{" "}
                        <strong>{e.toBranchTitle}</strong>:{" "}
                        <AcademicMarkdown content={e.relationLabel} inline />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
