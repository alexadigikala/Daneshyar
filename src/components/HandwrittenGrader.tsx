import { useEffect, useRef, useState } from "react";
import {
  FileCheck2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  BookmarkCheck,
  Loader2,
  AlertCircle,
  Award,
  Lightbulb,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import { AttachedMedia, GradedPaperData } from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { MultimodalComposer } from "./MultimodalComposer";
import { exportElementToPdf } from "../utils/pdfExporter";

interface HandwrittenGraderProps {
  initialData?: GradedPaperData | null;
  onSaveToLibrary: (
    title: string,
    subtitle: string,
    data: GradedPaperData
  ) => void;
}

const SAMPLE_SOLUTIONS = [
  {
    label: "انتگرال با تغییر متغیر (با خطای دیفرانسیل)",
    course: "ریاضی عمومی ۱",
    problem: "انتگرال $\\int x e^{x^2} \\, dx$ را محاسبه کنید.",
    solution: `خط ۱: تغییر متغیر می‌گیریم $u = x^2$
خط ۲: پس $du = x \\, dx$
خط ۳: در نتیجه انتگرال می‌شود $\\int e^u \\, du = e^u$
خط ۴: جایگذاری می‌کنیم و جواب نهایی می‌شود $e^{x^2}$`,
  },
  {
    label: "حرکت با شتاب ثابت (با خطای علامت شتاب)",
    course: "فیزیک پایه ۱ (هالیدی)",
    problem:
      "خودرویی با سرعت اولیه $20\\,\\text{m/s}$ ترمز می‌گیرد و با شتاب ثابت $4\\,\\text{m/s}^2$ متوقف می‌شود. مسافت توقف را بیابید.",
    solution: `خط ۱: داده‌ها: $v_0 = 20$, $v = 0$, $a = 4$
خط ۲: از رابطه مستقل از زمان استفاده می‌کنیم: $v^2 - v_0^2 = 2a\\Delta x$
خط ۳: جایگذاری می‌کنیم: $0 - 400 = 2(4)\\Delta x$
خط ۴: پس $\\Delta x = -50\\,\\text{m}$`,
  },
  {
    label: "قانون ولتاژ کیرشهف (خطای جهت جریان)",
    course: "مدارهای الکتریکی ۱",
    problem:
      "در یک حلقه سری شامل منبع $12\\,\\text{V}$ و دو مقاومت $2\\,\\Omega$ و $4\\,\\Omega$، جریان حلقه و ولتاژ مقاومت $4\\,\\Omega$ را حساب کنید.",
    solution: `خط ۱: مقاومت معادل سری: $R_{eq} = \\frac{2 \\times 4}{2 + 4} = 1.33\\,\\Omega$
خط ۲: جریان از قانون اهم: $I = \\frac{12}{1.33} = 9\\,\\text{A}$
خط ۳: ولتاژ مقاومت ۴ اهمی: $V = 4 \\times 9 = 36\\,\\text{V}$`,
  },
];

export function HandwrittenGrader({
  initialData,
  onSaveToLibrary,
}: HandwrittenGraderProps) {
  const [courseName, setCourseName] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [maxScore, setMaxScore] = useState(20);
  const [strictness, setStrictness] = useState<
    "strict" | "standard" | "supportive"
  >("standard");
  const [media, setMedia] = useState<AttachedMedia>({
    images: [],
    sourceText: "",
  });

  const [graded, setGraded] = useState<GradedPaperData | null>(
    initialData || null
  );
  const [activeTab, setActiveTab] = useState<"review" | "model_solution">(
    "review"
  );
  const [isGrading, setIsGrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);

  const pdfRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setGraded(initialData);
      setActiveTab("review");
      setSavedNotice(true);
    }
  }, [initialData]);

  const handleGrade = async () => {
    const hasImages = Boolean(media.images && media.images.length > 0);
    const hasText = Boolean(media.sourceText && media.sourceText.trim());
    if (!hasImages && !hasText) {
      setErrorMsg(
        "لطفاً عکس یا فایل پی‌دی‌اف حل دست‌نویس خود را آپلود کنید یا متن راه‌حلتان را بنویسید."
      );
      return;
    }

    setIsGrading(true);
    setErrorMsg(null);
    setSavedNotice(false);

    try {
      const res = await fetch("/api/ai/grade-solution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseName,
          problemStatement,
          studentSolutionText: media.sourceText || "",
          maxScore,
          strictness,
          images: (media.images || []).map((img) => ({
            base64: img.base64,
            mimeType: img.mimeType,
          })),
        }),
      });

      const data = (await res.json()) as GradedPaperData & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "خطا در تصحیح برگه حل‌تمرین.");
      }

      setGraded(data);
      setActiveTab("review");
      onSaveToLibrary(
        data.title || "کارنامه تصحیح حل دست‌نویس",
        `${data.courseName || courseName || "تصحیح تشریحی"} · نمره ${data.scoreAwarded} از ${data.maxScore}`,
        data
      );
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور مصحح."
      );
    } finally {
      setIsGrading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!graded || !pdfRef.current || isExporting) return;
    setIsExporting(true);
    setExportProgress("در حال آماده‌سازی کارنامه چاپی...");
    try {
      await exportElementToPdf({
        element: pdfRef.current,
        fileName: `${(graded.title || "کارنامه-تصحیح").slice(0, 42)}-تصحیح-برگه`,
        headerTitle: `کارنامه تصحیح برگه · ${graded.title}`,
        headerSubtitle: `${graded.courseName} · نمره ${graded.scoreAwarded} از ${graded.maxScore}`,
        onProgress: (cur, tot) => {
          setExportProgress(`در حال صفحه‌بندی بخش ${cur} از ${tot}...`);
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ساخت فایل پی‌دی‌اف."
      );
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const scoreRatio = graded
    ? Math.max(0, Math.min(1, graded.scoreAwarded / (graded.maxScore || 20)))
    : 0;
  const scoreColorClass =
    scoreRatio >= 0.85
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : scoreRatio >= 0.6
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-rose-700 bg-rose-50 border-rose-200";

  return (
    <div className="space-y-6">
      {/* Input Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F4C81] mb-1">
              <FileCheck2 className="w-4 h-4" />
              <span>تصحیح خط‌به‌خط با خودکار قرمز استاد</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              مصحح هوشمند حل دست‌نویس روی کاغذ
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              از برگه حل‌تمرین یا امتحان خود عکس بگیرید یا فایل پی‌دی‌اف بفرستید؛ استاد خط‌به‌خط بررسی می‌کند، دقیقاً نمره می‌دهد و اولین خطایی که مسیر حل را عوض کرده مشخص می‌کند.
            </p>
          </div>
          {graded && (
            <button
              type="button"
              onClick={() => {
                setGraded(null);
                setSavedNotice(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تصحیح برگه جدید</span>
            </button>
          )}
        </div>

        {/* Sample Quick Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-500">
            آزمایش سریع با نمونه‌های آماده دانشگاهی:
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_SOLUTIONS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setCourseName(sample.course);
                  setProblemStatement(sample.problem);
                  setMedia({ images: [], sourceText: sample.solution });
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/6 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/12 transition-colors cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              نام درس یا مبحث (اختیاری)
            </label>
            <input
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="مثلاً: ریاضی ۱، فیزیک پایه، استاتیک"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              بارم کل برگه / سوال
            </label>
            <select
              value={maxScore}
              onChange={(e) => setMaxScore(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            >
              <option value={20}>۲۰ نمره (امتحان کامل)</option>
              <option value={10}>۱۰ نمره (کوییز / تمرین)</option>
              <option value={5}>۵ نمره (یک سوال تشریحی)</option>
              <option value={100}>۱۰۰ نمره (درصدی)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              سخت‌گیری مصحح
            </label>
            <select
              value={strictness}
              onChange={(e) =>
                setStrictness(
                  e.target.value as "strict" | "standard" | "supportive"
                )
              }
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="standard">استاندارد دانشگاهی (با رعایت خطای انتقالی)</option>
              <option value="strict">سخت‌گیرانه پایان‌ترم (دقت به یکا و علامت)</option>
              <option value="supportive">آموزشی و حمایتی (تمرکز بر فهم ایده)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            صورت سوال (اگر داخل عکس برگه نیست اینجا بنویسید)
          </label>
          <textarea
            rows={2}
            value={problemStatement}
            onChange={(e) => setProblemStatement(e.target.value)}
            placeholder="اختیاری: اگر صورت سوال بالای برگه دست‌نویس نوشته شده، لازم نیست دوباره تایپ کنید."
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white resize-y"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            متن راه‌حل شما (یا آپلود عکس برگه دست‌نویس / پی‌دی‌اف در پایین)
          </label>
          <textarea
            rows={4}
            value={media.sourceText || ""}
            onChange={(e) =>
              setMedia((prev) => ({ ...prev, sourceText: e.target.value }))
            }
            placeholder="می‌توانید خط‌به‌خط راه‌حلتان را اینجا بنویسید یا از دکمه‌های زیر عکس برگه دست‌نویس یا فایل پی‌دی‌اف را بارگذاری کنید..."
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white resize-y"
          />
        </div>

        <MultimodalComposer
          media={media}
          onMediaChange={setMedia}
          onTranscriptReceived={(text) =>
            setMedia((prev) => ({
              ...prev,
              sourceText: prev.sourceText
                ? `${prev.sourceText}\n${text}`
                : text,
            }))
          }
          onSourceTextImported={(text) =>
            setMedia((prev) => ({
              ...prev,
              sourceText: prev.sourceText
                ? `${prev.sourceText}\n\n${text}`
                : text,
            }))
          }
          allowMultipleImages
          allowPdfUpload
          allowTextFileUpload
          disabled={isGrading}
        />

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={isGrading}
            onClick={() => void handleGrade()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isGrading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>استاد در حال بررسی خط‌به‌خط برگه شماست...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>تصحیح برگه و صدور کارنامه تشریحی</span>
              </>
            )}
          </button>

          {savedNotice && graded && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <BookmarkCheck className="w-4 h-4" />
              <span>در آرشیو و سوابق شما ذخیره شد</span>
            </span>
          )}
        </div>
      </div>

      {/* Graded Output Report */}
      {graded && (
        <div className="space-y-5">
          {/* Score Hero & Actions Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#0F4C81]">
                    {graded.courseName}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-xs font-semibold text-slate-600">
                    ارزیابی: {graded.letterGrade}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {graded.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {graded.overallVerdict}
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div
                  className={`px-5 py-3 rounded-2xl border text-center min-w-[130px] ${scoreColorClass}`}
                >
                  <div className="text-[11px] font-semibold opacity-80">
                    نمره نهایی
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums mt-0.5">
                    {graded.scoreAwarded}
                    <span className="text-sm font-medium opacity-75">
                      {" "}
                      / {graded.maxScore}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Score Progress Bar */}
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  scoreRatio >= 0.85
                    ? "bg-emerald-500"
                    : scoreRatio >= 0.6
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
                style={{ width: `${Math.round(scoreRatio * 100)}%` }}
              />
            </div>

            {/* Detected Problem */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[11px] font-bold text-slate-500">
                صورت سوال تشخیص‌داده‌شده:
              </div>
              <div className="text-sm text-slate-800">
                <AcademicMarkdown content={graded.detectedProblem} />
              </div>
            </div>

            {/* First Critical Error Spotlight (Red Pen Box) */}
            {graded.firstCriticalError && (
              <div
                className={`p-4 sm:p-5 rounded-xl border space-y-2.5 ${
                  graded.firstCriticalError.found
                    ? "bg-rose-50/80 border-rose-200"
                    : "bg-emerald-50/80 border-emerald-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  {graded.firstCriticalError.found ? (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  ) : (
                    <Award className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                  <h3
                    className={`text-sm font-bold ${
                      graded.firstCriticalError.found
                        ? "text-rose-900"
                        : "text-emerald-900"
                    }`}
                  >
                    {graded.firstCriticalError.found
                      ? `اولین نقطه خطا در برگه شما${
                          graded.firstCriticalError.lineNumber
                            ? ` (خط ${graded.firstCriticalError.lineNumber})`
                            : ""
                        }: ${graded.firstCriticalError.summary}`
                      : `آفرین! ${graded.firstCriticalError.summary}`}
                  </h3>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    graded.firstCriticalError.found
                      ? "text-rose-800"
                      : "text-emerald-800"
                  }`}
                >
                  {graded.firstCriticalError.whyItMatters}
                </p>
                {graded.firstCriticalError.exactFixLatex &&
                  graded.firstCriticalError.exactFixLatex.trim() && (
                    <div className="p-3 bg-white border border-rose-200 rounded-lg">
                      <div className="text-[11px] font-bold text-emerald-700 mb-1">
                        شکل صحیح همین گام:
                      </div>
                      <div dir="ltr" className="overflow-x-auto text-center">
                        <AcademicMarkdown
                          content={graded.firstCriticalError.exactFixLatex}
                          displayMath
                        />
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Tabs & PDF Export */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("review")}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    activeTab === "review"
                      ? "bg-white text-[#0F4C81] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  بررسی خط‌به‌خط برگه من ({graded.lineByLineReview.length} خط)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("model_solution")}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    activeTab === "model_solution"
                      ? "bg-white text-[#0F4C81] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  پاسخ‌نامه کامل نمره ۲۰
                </button>
              </div>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportPdf()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{exportProgress || "در حال ساخت PDF..."}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود کارنامه و پاسخ اصلاح‌شده (PDF)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Tab Content */}
          {activeTab === "review" ? (
            <div className="space-y-3">
              {graded.lineByLineReview.map((item) => {
                const style =
                  item.status === "correct"
                    ? {
                        border: "border-emerald-200",
                        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
                        icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
                        label: "کاملاً درست",
                      }
                    : item.status === "partial"
                    ? {
                        border: "border-amber-200",
                        badge: "bg-amber-50 text-amber-700 border-amber-200",
                        icon: <AlertTriangle className="w-4 h-4 text-amber-600" />,
                        label: "ناقص / نیمه‌درست",
                      }
                    : {
                        border: "border-rose-200",
                        badge: "bg-rose-50 text-rose-700 border-rose-200",
                        icon: <XCircle className="w-4 h-4 text-rose-600" />,
                        label: "دارای خطا",
                      };

                return (
                  <div
                    key={item.lineNumber}
                    className={`bg-white border ${style.border} rounded-2xl p-4 sm:p-5 space-y-3`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2">
                        {style.icon}
                        <span className="text-xs font-bold text-slate-900">
                          خط {item.lineNumber} برگه شما
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${style.badge}`}
                        >
                          {style.label}
                        </span>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-700">
                        نمره این گام: {item.pointsEarned} از {item.pointsPossible}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-800">
                      <AcademicMarkdown content={item.studentWrote} />
                    </div>

                    <div className="text-xs text-slate-700 leading-relaxed flex items-start gap-2">
                      <span className="font-bold text-[#0F4C81] shrink-0">
                        یادداشت استاد:
                      </span>
                      <div className="flex-1">
                        <AcademicMarkdown content={item.professorComment} inline />
                      </div>
                    </div>

                    {item.correctedStepLatex &&
                      item.correctedStepLatex.trim() && (
                        <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl">
                          <div className="text-[11px] font-bold text-emerald-800 mb-1">
                            اصلاح پیشنهادی مصحح:
                          </div>
                          <div dir="ltr" className="overflow-x-auto text-center">
                            <AcademicMarkdown
                              content={item.correctedStepLatex}
                              displayMath
                            />
                          </div>
                        </div>
                      )}
                  </div>
                );
              })}

              {/* Strengths & Habits Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>نقاط قوت حل شما</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pr-5">
                    {graded.strengths.map((s, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-800">
                    <Lightbulb className="w-4 h-4 text-amber-600" />
                    <span>عادت‌هایی که برای امتحان باید اصلاح کنید</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pr-5">
                    {graded.recurringHabitsToFix.map((h, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-900">
                    توصیه مطالعاتی استاد
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {graded.studyRecommendation}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <Award className="w-5 h-5 text-emerald-600" />
                <span>پاسخ‌نامه کامل و استاندارد (نمره کامل)</span>
              </div>
              <div className="academic-prose text-sm text-slate-800 leading-8">
                <AcademicMarkdown content={graded.correctedFullSolution} />
              </div>
            </div>
          )}

          {/* Dedicated Offscreen Print Stage for Crisp A4 PDF Export */}
          <div className="fixed left-[-20000px] top-0 pointer-events-none">
            <div ref={pdfRef} className="pdf-export-stage space-y-5 p-4">
              <div
                data-pdf-block
                className="border-b-2 border-[#0F4C81] pb-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#0F4C81]">
                      کارنامه تصحیح تشریحی دانش‌یار · {graded.courseName}
                    </div>
                    <h1 className="text-xl font-extrabold text-slate-900 mt-1">
                      {graded.title}
                    </h1>
                  </div>
                  <div className="px-4 py-2 rounded-xl border-2 border-[#0F4C81] text-center">
                    <div className="text-[11px] font-bold text-slate-600">
                      نمره نهایی
                    </div>
                    <div className="text-xl font-extrabold text-[#0F4C81]">
                      {graded.scoreAwarded} / {graded.maxScore}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-700">{graded.overallVerdict}</p>
              </div>

              <div
                data-pdf-block
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <div className="text-xs font-bold text-slate-700 mb-1">
                  صورت سوال:
                </div>
                <AcademicMarkdown content={graded.detectedProblem} />
              </div>

              {graded.firstCriticalError?.found && (
                <div
                  data-pdf-block
                  className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl space-y-1.5"
                >
                  <div className="text-xs font-bold text-rose-900">
                    اولین خطای کلیدی (خط {graded.firstCriticalError.lineNumber}):{" "}
                    {graded.firstCriticalError.summary}
                  </div>
                  <p className="text-xs text-rose-800">
                    {graded.firstCriticalError.whyItMatters}
                  </p>
                  {graded.firstCriticalError.exactFixLatex && (
                    <div dir="ltr" className="text-center pt-1">
                      <AcademicMarkdown
                        content={graded.firstCriticalError.exactFixLatex}
                        displayMath
                      />
                    </div>
                  )}
                </div>
              )}

              {graded.lineByLineReview.map((line) => (
                <div
                  key={line.lineNumber}
                  data-pdf-block
                  className="p-3 border border-slate-200 rounded-xl space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>
                      خط {line.lineNumber} (
                      {line.status === "correct"
                        ? "درست"
                        : line.status === "partial"
                        ? "ناقص"
                        : "خطا"}
                      )
                    </span>
                    <span>
                      {line.pointsEarned} / {line.pointsPossible}
                    </span>
                  </div>
                  <div className="text-xs text-slate-800">
                    <AcademicMarkdown content={line.studentWrote} />
                  </div>
                  <div className="text-xs text-slate-600">
                    نظر مصحح:{" "}
                    <AcademicMarkdown content={line.professorComment} inline />
                  </div>
                  {line.correctedStepLatex && (
                    <div dir="ltr" className="text-center pt-1">
                      <AcademicMarkdown
                        content={line.correctedStepLatex}
                        displayMath
                      />
                    </div>
                  )}
                </div>
              ))}

              <div
                data-pdf-block
                className="p-4 border border-emerald-200 rounded-xl space-y-2"
              >
                <div className="text-sm font-bold text-emerald-900">
                  پاسخ‌نامه کامل نمره ۲۰
                </div>
                <AcademicMarkdown content={graded.correctedFullSolution} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
