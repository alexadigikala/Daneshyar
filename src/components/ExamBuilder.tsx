import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Download,
  RotateCcw,
  BookOpenCheck,
  Zap,
  AlertTriangle,
  FileText,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ExamData,
  ExamQuestion,
  ModuleLaunchPreset,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { exportElementToPdf } from "../utils/pdfExporter";

interface ExamBuilderProps {
  initialData?: ExamData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveItem: (title: string, subtitle: string, data: ExamData) => void;
}

type ExamViewMode = "solve" | "answer_key";
type PdfExportMode = "questions" | "answers" | "full";

const PERSIAN_LETTERS = ["الف", "ب", "ج", "د"];

function toPersianNumber(num: number | string): string {
  const digits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(num).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

export function ExamBuilder({
  initialData,
  launchPreset,
  onSaveItem,
}: ExamBuilderProps) {
  const [topic, setTopic] = useState("");
  const [textbook, setTextbook] = useState("");
  const [difficulty, setDifficulty] = useState("متوسط");
  const [questionCount, setQuestionCount] = useState(15);
  const [questionType, setQuestionType] = useState("ترکیبی");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [extraNotes, setExtraNotes] = useState("");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [exam, setExam] = useState<ExamData | null>(initialData || null);
  const [viewMode, setViewMode] = useState<ExamViewMode>("solve");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState("");
  const [genProgress, setGenProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mcqAnswers, setMcqAnswers] = useState<Record<number, number>>({});
  const [descAnswers, setDescAnswers] = useState<Record<number, string>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [pdfExportMode, setPdfExportMode] = useState<PdfExportMode | null>(
    null
  );
  const [pdfProgressText, setPdfProgressText] = useState("");
  const pdfSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setExam(initialData);
      setViewMode("solve");
      setMcqAnswers({});
      setDescAnswers({});
      setIsSubmitted(false);
      setElapsedSec(0);
    }
  }, [initialData]);

  useEffect(() => {
    if (launchPreset) {
      setExam(null);
      setViewMode("solve");
      setTopic(launchPreset.topic);
      setTextbook(launchPreset.textbook);
      if (launchPreset.extraNotes) {
        setExtraNotes(launchPreset.extraNotes.trim());
      }
      setMcqAnswers({});
      setDescAnswers({});
      setIsSubmitted(false);
      setElapsedSec(0);
      setErrorMsg(null);
    }
  }, [launchPreset]);

  useEffect(() => {
    if (!exam || isSubmitted || isGenerating || viewMode !== "solve") return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [exam, isSubmitted, isGenerating, viewMode]);

  const handleGenerate = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (!topic.trim() && attachedImages.length === 0) {
      setErrorMsg("لطفاً مبحث آزمون یا تصاویری از منبع درسی را وارد کنید.");
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setMcqAnswers({});
    setDescAnswers({});
    setIsSubmitted(false);
    setElapsedSec(0);
    setViewMode("solve");
    setGenProgress(8);

    try {
      // Split large exams into crisp 6-question batches so every batch completes quickly
      // with full step-by-step math derivations & faster shortcut methods
      const batchSize = questionCount <= 6 ? questionCount : 6;
      const batches: Array<{ start: number; count: number }> = [];
      for (let start = 1; start <= questionCount; start += batchSize) {
        batches.push({
          start,
          count: Math.min(batchSize, questionCount - start + 1),
        });
      }

      let combinedExam: ExamData | null = null;
      let examTitle = "";
      let examSubject = "";
      const allQuestions: ExamQuestion[] = [];
      const previousTopics: string[] = [];

      for (let bIdx = 0; bIdx < batches.length; bIdx++) {
        const batch = batches[bIdx];
        const endNum = batch.start + batch.count - 1;
        setGenStatus(
          `در حال طراحی سوالات ${toPersianNumber(batch.start)} تا ${toPersianNumber(
            endNum
          )} از ${toPersianNumber(
            questionCount
          )} (همراه با پاسخنامه تشریحی و روش‌های سریع‌تر)...`
        );

        let data: ExamData | null = null;
        let lastBatchErr: Error | null = null;
        for (let retry = 0; retry < 3; retry++) {
          try {
            const res = await fetch("/api/ai/exam", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                topic: topic.trim(),
                textbook: textbook.trim(),
                difficulty,
                questionCount: batch.count,
                totalQuestionCount: questionCount,
                startNumber: batch.start,
                previousTopics,
                questionType,
                academicLevel,
                extraNotes: extraNotes.trim(),
                images: attachedImages.slice(0, 3),
              }),
            });
            const parsed = await res.json();
            if (!res.ok) {
              const errMsg = parsed.error || "خطا در طراحی آزمون";
              if ((res.status === 503 || res.status === 429 || res.status === 502) && retry < 2) {
                lastBatchErr = new Error(errMsg);
                await new Promise((r) => setTimeout(r, 1400 * (retry + 1)));
                continue;
              }
              throw new Error(errMsg);
            }
            data = parsed;
            lastBatchErr = null;
            break;
          } catch (err) {
            lastBatchErr = err instanceof Error ? err : new Error("خطا در طراحی آزمون");
            if (retry < 2) {
              await new Promise((r) => setTimeout(r, 1400 * (retry + 1)));
            }
          }
        }
        if (!data) {
          throw lastBatchErr || new Error("خطا در طراحی آزمون");
        }

        const batchQuestions: ExamQuestion[] = Array.isArray(data.questions)
          ? data.questions.map((q: ExamQuestion, qIdx: number) => ({
              ...q,
              id: allQuestions.length + qIdx + 1,
            }))
          : [];

        allQuestions.push(...batchQuestions);
        for (const q of batchQuestions) {
          const shortSummary = `${q.topicTag || ""} — ${(q.prompt || "").slice(
            0,
            75
          )}`.trim();
          if (shortSummary) previousTopics.push(shortSummary);
        }

        if (!examTitle && data.title) examTitle = String(data.title);
        if (!examSubject && data.subject) examSubject = String(data.subject);

        const totalPoints = Number(
          allQuestions.reduce((sum, q) => sum + (Number(q.points) || 1), 0).toFixed(2)
        );
        const estimatedMinutes = Math.max(
          15,
          Math.round(allQuestions.length * 2.5)
        );

        combinedExam = {
          title: examTitle || `آزمون جامع ${topic.trim()}`,
          subject: examSubject || textbook.trim() || topic.trim(),
          estimatedMinutes,
          totalPoints,
          questions: [...allQuestions],
        };

        setExam(combinedExam);
        setGenProgress(Math.round(((bIdx + 1) / batches.length) * 100));
      }

      if (combinedExam) {
        onSaveItem(
          combinedExam.title,
          `${combinedExam.subject} · ${toPersianNumber(
            combinedExam.questions.length
          )} سوال`,
          combinedExam
        );
      }
      setGenStatus("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  // Trigger clean offscreen A4 PDF generation whenever pdfExportMode is activated
  useEffect(() => {
    if (!pdfExportMode || !exam) return;
    let cancelled = false;

    const runExport = async () => {
      try {
        setPdfProgressText("در حال آماده‌سازی فرمول‌ها و صفحات A4...");
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        );
        if (cancelled || !pdfSheetRef.current) return;

        const modeLabel =
          pdfExportMode === "questions"
            ? "سوالات"
            : pdfExportMode === "answers"
            ? "پاسخنامه_تشریحی"
            : "آزمون_و_پاسخنامه";
        const headerSubtitle =
          pdfExportMode === "questions"
            ? `${exam.subject} · برگه سوالات (${toPersianNumber(
                exam.questions.length
              )} سوال)`
            : pdfExportMode === "answers"
            ? `${exam.subject} · پاسخنامه تشریحی و روش‌های سریع`
            : `${exam.subject} · برگه آزمون و پاسخنامه تشریحی کامل`;

        await exportElementToPdf({
          element: pdfSheetRef.current,
          fileName: `${exam.title}-${modeLabel}`,
          headerTitle: exam.title,
          headerSubtitle,
          onProgress: (completed, total) => {
            if (!cancelled) {
              setPdfProgressText(
                `در حال ساخت PDF (${toPersianNumber(
                  completed
                )} از ${toPersianNumber(total)})`
              );
            }
          },
        });
      } catch (err) {
        console.error("Exam PDF export failed:", err);
        if (!cancelled) {
          setErrorMsg("خطا در ساخت فایل PDF آزمون. لطفاً دوباره امتحان کنید.");
        }
      } finally {
        if (!cancelled) {
          setPdfExportMode(null);
          setPdfProgressText("");
        }
      }
    };

    void runExport();
    return () => {
      cancelled = true;
    };
  }, [pdfExportMode, exam]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const mcqQuestions = useMemo(
    () =>
      exam?.questions.filter((q) => q.type === "mcq" && q.options.length > 0) ||
      [],
    [exam]
  );
  const mcqCorrectCount = mcqQuestions.filter(
    (q) => mcqAnswers[q.id] === q.correctIndex
  ).length;
  const mcqEarnedPoints = Number(
    mcqQuestions
      .reduce(
        (sum, q) => sum + (mcqAnswers[q.id] === q.correctIndex ? q.points : 0),
        0
      )
      .toFixed(2)
  );
  const mcqTotalPoints = Number(
    mcqQuestions.reduce((sum, q) => sum + q.points, 0).toFixed(2)
  );

  const isExportingPdf = pdfExportMode !== null;

  return (
    <div className="space-y-6">
      {/* Configuration Header */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              آزمون‌ساز حرفه‌ای و پاسخنامه تشریحی PDF
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              تا ۴۰ سوال استاندارد تستی، تشریحی یا ترکیبی بسازید، با پاسخنامه تشریحی کامل، روش‌های حل سریع‌تر و خروجی PDF مرتب با فرمول‌نویسی دقیق.
            </p>
          </div>
          {exam && !isGenerating && (
            <button
              type="button"
              onClick={() => {
                setExam(null);
                setErrorMsg(null);
              }}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              طراحی آزمون جدید
            </button>
          )}
        </div>

        {!exam && !isGenerating && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  مبحث یا فصول آزمون
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="مثلاً: قوانین نیوتن و کار و انرژی، مشتق و انتگرال، تحلیل مدارهای AC یا ساختمان داده‌ها"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  کتاب مبنا / جزوه مرجع (اختیاری)
                </label>
                <input
                  type="text"
                  value={textbook}
                  onChange={(e) => setTextbook(e.target.value)}
                  placeholder="مثلاً: فیزیک پایه ۱ هالیدی، حساب دیفرانسیل توماس، مدار سادیکو یا استاتیک مریام"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نوع سوالات
                </label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="ترکیبی">ترکیبی (تستی + تشریحی)</option>
                  <option value="چهارگزینه‌ای">فقط چهارگزینه‌ای</option>
                  <option value="تشریحی">فقط تشریحی</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  تعداد سوالات
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] tabular-nums"
                >
                  <option value={6}>۶ سوال (سریع)</option>
                  <option value={10}>۱۰ سوال (استاندارد)</option>
                  <option value={15}>۱۵ سوال (کامل)</option>
                  <option value={20}>۲۰ سوال (جامع)</option>
                  <option value={25}>۲۵ سوال (فصل کامل)</option>
                  <option value={30}>۳۰ سوال (شبیه‌ساز امتحان)</option>
                  <option value={40}>۴۰ سوال (آزمون جامع کنکوری)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  سطح دشواری
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="مقدماتی">مقدماتی (مفاهیم پایه)</option>
                  <option value="متوسط">متوسط (استاندارد امتحانی)</option>
                  <option value="پیشرفته و تحلیلی">پیشرفته و تحلیلی</option>
                </select>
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
              <input
                type="text"
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="توضیح اضافی (اختیاری): مثلاً تمرکز بیشتر روی مسائل عددی، اثباتی یا تست‌های سرعتی..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <MultimodalComposer
              media={media}
              onMediaChange={setMedia}
              onTranscriptReceived={(text) =>
                setTopic((prev) => (prev ? `${prev} ${text}` : text))
              }
              onSourceTextImported={(text) =>
                setExtraNotes((prev) => (prev ? `${prev}\n${text}` : text))
              }
              disabled={isGenerating}
            />

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>
                  ساخت آزمون ({toPersianNumber(questionCount)} سوال + پاسخنامه تشریحی)
                </span>
              </button>
            </div>
          </>
        )}

        {isGenerating && (
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <Loader2 className="w-4 h-4 text-[#0F4C81] animate-spin shrink-0" />
                <span>{genStatus || "در حال طراحی سوالات آزمون..."}</span>
              </div>
              <span className="text-xs font-bold text-[#0F4C81] tabular-nums">
                {toPersianNumber(genProgress)}٪
              </span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0F4C81] transition-all duration-500"
                style={{ width: `${genProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              سوالات به‌صورت دسته‌بندی‌شده بدون تکرار، همراه با پاسخنامه تشریحی کامل و روش‌های حل سریع‌تر ساخته می‌شوند.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        )}
      </section>

      {exam && (
        <div className="space-y-6">
          {/* Exam Action & PDF Export Toolbar */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* View Switcher: Solve Exam vs Full Descriptive Answer Key */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode("solve")}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === "solve"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  برگه آزمون ({toPersianNumber(exam.questions.length)} سوال)
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("answer_key")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === "answer_key"
                      ? "bg-white text-[#0F4C81] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <BookOpenCheck className="w-3.5 h-3.5" />
                  <span>پاسخنامه تشریحی و روش‌های سریع</span>
                </button>
              </div>

              {/* Timer & Exam Metadata */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 tabular-nums">
                <span className="font-semibold text-slate-900">
                  زمان: {formatTimer(elapsedSec)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  پیشنهادی: {toPersianNumber(exam.estimatedMinutes)} دقیقه
                </span>
                <span aria-hidden="true">·</span>
                <span>بارم کل: {toPersianNumber(exam.totalPoints)} نمره</span>
              </div>
            </div>

            {/* Direct A4 PDF Export & Submit Row */}
            <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExportingPdf || isGenerating}
                  onClick={() => setPdfExportMode("questions")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {pdfExportMode === "questions" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F4C81]" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#0F4C81]" />
                  )}
                  <span>PDF سوالات</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingPdf || isGenerating}
                  onClick={() => setPdfExportMode("answers")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {pdfExportMode === "answers" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F4C81]" />
                  ) : (
                    <BookOpenCheck className="w-3.5 h-3.5 text-[#0F4C81]" />
                  )}
                  <span>PDF پاسخنامه تشریحی</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingPdf || isGenerating}
                  onClick={() => setPdfExportMode("full")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 border border-[#0F4C81]/25 rounded-lg hover:bg-[#0F4C81]/15 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {pdfExportMode === "full" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isExportingPdf
                      ? pdfProgressText || "در حال ساخت PDF..."
                      : "دانلود PDF کامل (سوالات + پاسخنامه)"}
                  </span>
                </button>
              </div>

              {viewMode === "solve" && (
                <div>
                  {isSubmitted ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitted(false);
                        setMcqAnswers({});
                        setDescAnswers({});
                        setElapsedSec(0);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>تکرار آزمون</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setIsSubmitted(true)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>ثبت و تصحیح آزمون</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Score Summary Banner after Submit */}
          {viewMode === "solve" && isSubmitted && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  کارنامه تحلیلی آزمون
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  {mcqQuestions.length > 0
                    ? `نمره بخش تستی: ${toPersianNumber(
                        mcqEarnedPoints
                      )} از ${toPersianNumber(
                        mcqTotalPoints
                      )} (${toPersianNumber(
                        mcqCorrectCount
                      )} پاسخ صحیح از ${toPersianNumber(
                        mcqQuestions.length
                      )} سوال)`
                    : "پاسخ‌های تشریحی مرجع و روش‌های سریع‌تر نمایش داده شد"}
                </h3>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                مدت زمان حل: {formatTimer(elapsedSec)}
              </div>
            </div>
          )}

          {/* Interactive View: Exam Questions OR Full Descriptive Answer Key */}
          {viewMode === "solve" ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-9 space-y-7">
              <header className="pb-5 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                  <span>{exam.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {toPersianNumber(exam.questions.length)} سوال
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    بارم کل: {toPersianNumber(exam.totalPoints)}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {exam.title}
                </h2>
              </header>

              <div className="divide-y divide-slate-200/80">
                {exam.questions.map((q, idx) => {
                  const selected = mcqAnswers[q.id];
                  const isMcq = q.type === "mcq" && q.options.length > 0;
                  const isRight = isMcq && selected === q.correctIndex;

                  return (
                    <div
                      key={q.id || idx}
                      className="py-7 first:pt-0 last:pb-0 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-[#0F4C81] tabular-nums">
                          <span>سوال {toPersianNumber(idx + 1)}</span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span>{isMcq ? "چهارگزینه‌ای" : "تشریحی"}</span>
                          {q.topicTag && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-slate-300"
                              >
                                ·
                              </span>
                              <span className="font-medium text-slate-600">
                                {q.topicTag}
                              </span>
                            </>
                          )}
                        </div>
                        <span className="text-slate-500 tabular-nums">
                          {q.difficultyTag} · {toPersianNumber(q.points)} نمره
                        </span>
                      </div>

                      <div className="text-[15.5px] leading-[2.2] font-medium text-slate-900 min-w-0 break-words">
                        <AcademicMarkdown content={q.prompt} />
                      </div>

                      {isMcq ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = selected === optIdx;
                            const isCorrectOption = optIdx === q.correctIndex;

                            let btnStyle =
                              "bg-white border-slate-200 hover:bg-slate-50 text-slate-800";
                            if (!isSubmitted && isSelected) {
                              btnStyle =
                                "bg-[#0F4C81]/5 border-[#0F4C81] text-[#0F4C81] font-medium";
                            } else if (isSubmitted) {
                              if (isCorrectOption) {
                                btnStyle =
                                  "bg-emerald-50 border-emerald-500 text-emerald-950 font-medium";
                              } else if (isSelected && !isCorrectOption) {
                                btnStyle =
                                  "bg-red-50 border-red-400 text-red-900";
                              }
                            }

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={isSubmitted}
                                onClick={() =>
                                  setMcqAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: optIdx,
                                  }))
                                }
                                className={`text-right px-4 py-3.5 rounded-xl border transition-colors flex items-baseline gap-2.5 cursor-pointer disabled:cursor-default min-w-0 ${btnStyle}`}
                              >
                                <span className="text-xs font-bold shrink-0">
                                  {PERSIAN_LETTERS[optIdx] || optIdx + 1})
                                </span>
                                <span className="text-sm leading-[2.25] flex-1 min-w-0 max-w-full overflow-x-auto break-words">
                                  <AcademicMarkdown content={opt} inline />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div>
                          <textarea
                            rows={3}
                            disabled={isSubmitted}
                            value={descAnswers[q.id] || ""}
                            onChange={(e) =>
                              setDescAnswers((prev) => ({
                                ...prev,
                                [q.id]: e.target.value,
                              }))
                            }
                            placeholder="پاسخ تشریحی خود را اینجا بنویسید تا بعد از ثبت آزمون با پاسخنامه مرجع مقایسه کنید..."
                            className="w-full px-4 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
                          />
                        </div>
                      )}

                      {isSubmitted && (
                        <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                            {isMcq ? (
                              isRight ? (
                                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4" />
                                  پاسخ شما صحیح است (گزینه{" "}
                                  {PERSIAN_LETTERS[q.correctIndex]})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-red-700">
                                  <XCircle className="w-4 h-4" />
                                  {selected === undefined
                                    ? "بدون پاسخ"
                                    : "پاسخ نادرست"}{" "}
                                  — گزینه صحیح:{" "}
                                  {PERSIAN_LETTERS[q.correctIndex]}
                                </span>
                              )
                            ) : (
                              <span className="text-[#0F4C81]">
                                پاسخنامه تشریحی مرجع
                              </span>
                            )}
                          </div>

                          {q.modelAnswer && (
                            <div className="bg-white border border-slate-200/80 rounded-lg px-4 py-3 text-sm leading-[2.2] text-slate-900">
                              <span className="font-bold text-[#0F4C81] ml-1.5">
                                پاسخ نهایی:
                              </span>
                              <AcademicMarkdown content={q.modelAnswer} inline />
                            </div>
                          )}

                          <div className="space-y-1.5 text-sm leading-[2.2] text-slate-800">
                            <p className="text-xs font-bold text-slate-900">
                              پاسخ تشریحی گام‌به‌گام:
                            </p>
                            <AcademicMarkdown content={q.explanation} />
                          </div>

                          {q.shortcutMethod && (
                            <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-lg p-4 space-y-1.5 text-sm leading-[2.2] text-emerald-950">
                              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                                <Zap className="w-3.5 h-3.5 shrink-0" />
                                <span>روش حل سریع‌تر و راه بهتر:</span>
                              </p>
                              <AcademicMarkdown content={q.shortcutMethod} />
                            </div>
                          )}

                          {q.examTip && (
                            <div className="bg-amber-50/80 border border-amber-200/90 rounded-lg px-4 py-3 text-xs leading-[2.2] text-amber-950">
                              <span className="inline-flex items-center gap-1 font-bold text-amber-900 ml-1">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>نکته و دام امتحانی:</span>
                              </span>
                              <AcademicMarkdown content={q.examTip} inline />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Full Descriptive Answer Key View */
            <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-9 space-y-7">
              <header className="pb-5 border-b border-slate-200 space-y-1.5">
                <p className="text-xs font-bold text-[#0F4C81]">
                  پاسخنامه تشریحی کامل و راهنمای روش‌های سریع‌تر
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  {exam.title}
                </h2>
              </header>

              {/* Quick MCQ Answer Table */}
              {mcqQuestions.length > 0 && (
                <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-xs font-bold text-slate-900">
                    کلید سریع سوالات چهارگزینه‌ای
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 text-xs tabular-nums">
                    {mcqQuestions.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      >
                        <span className="text-slate-600">
                          سوال {toPersianNumber(q.id)}
                        </span>
                        <span className="font-bold text-[#0F4C81]">
                          گزینه {PERSIAN_LETTERS[q.correctIndex] || "-"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step-by-step Descriptive Solutions + Faster Methods */}
              <div className="space-y-6">
                {exam.questions.map((q, idx) => {
                  const isMcq = q.type === "mcq" && q.options.length > 0;
                  return (
                    <div
                      key={q.id || idx}
                      className="bg-slate-50/50 border border-slate-200 rounded-xl p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-[#0F4C81] tabular-nums">
                          <span>پاسخ سوال {toPersianNumber(idx + 1)}</span>
                          {isMcq && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-slate-300"
                              >
                                ·
                              </span>
                              <span className="text-emerald-700">
                                گزینه صحیح: {PERSIAN_LETTERS[q.correctIndex]}
                              </span>
                            </>
                          )}
                          {q.topicTag && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-slate-300"
                              >
                                ·
                              </span>
                              <span className="font-medium text-slate-600">
                                {q.topicTag}
                              </span>
                            </>
                          )}
                        </div>
                        <span className="text-slate-500 tabular-nums">
                          {q.difficultyTag} · {toPersianNumber(q.points)} نمره
                        </span>
                      </div>

                      <div className="text-sm leading-[2.15] text-slate-600 min-w-0 break-words space-y-1">
                        <span className="font-bold text-slate-800 block text-xs">
                          صورت سوال:
                        </span>
                        <AcademicMarkdown content={q.prompt} />
                      </div>

                      {q.modelAnswer && (
                        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 text-sm leading-[2.2] text-slate-900">
                          <span className="font-bold text-[#0F4C81] ml-1.5">
                            پاسخ نهایی:
                          </span>
                          <AcademicMarkdown content={q.modelAnswer} inline />
                        </div>
                      )}

                      <div className="space-y-1.5 text-[15px] leading-[2.2] text-slate-800">
                        <p className="text-xs font-bold text-slate-900">
                          حل تشریحی کامل و گام‌به‌گام:
                        </p>
                        <AcademicMarkdown content={q.explanation} />
                      </div>

                      {q.shortcutMethod && (
                        <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-lg p-4 space-y-1.5 text-sm leading-[2.2] text-emerald-950">
                          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            <span>روش حل سریع‌تر و راه بهتر:</span>
                          </p>
                          <AcademicMarkdown content={q.shortcutMethod} />
                        </div>
                      )}

                      {q.examTip && (
                        <div className="bg-amber-50/80 border border-amber-200/90 rounded-lg px-4 py-3 text-xs leading-[2.2] text-amber-950">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-900 ml-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>نکته و دام امتحانی:</span>
                          </span>
                          <AcademicMarkdown content={q.examTip} inline />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clean Dedicated A4 Printable Sheet (Mounted Offscreen ONLY During PDF Export) */}
      {exam && pdfExportMode && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-[-20000px] w-[760px] bg-white text-slate-900 pointer-events-none"
          dir="rtl"
        >
          <div ref={pdfSheetRef} className="space-y-6 bg-white p-4">
            {/* PART A: EXAM QUESTIONS BOOKLET */}
            {(pdfExportMode === "questions" || pdfExportMode === "full") && (
              <>
                <header
                  data-pdf-block
                  className="border-t-4 border-t-[#0F4C81] border border-slate-200 rounded-xl p-6 space-y-4 bg-white"
                >
                  <div className="flex items-center justify-between text-xs text-[#0F4C81] font-semibold">
                    <span>{exam.subject}</span>
                    <span className="tabular-nums">
                      تعداد سوالات: {toPersianNumber(exam.questions.length)} ·
                      زمان: {toPersianNumber(exam.estimatedMinutes)} دقیقه ·
                      بارم کل: {toPersianNumber(exam.totalPoints)} نمره
                    </span>
                  </div>
                  <h1 className="text-2xl font-extrabold text-slate-900 leading-snug">
                    {exam.title}
                  </h1>
                  <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-200 text-xs text-slate-600">
                    <div>نام و نام خانوادگی: ..........................</div>
                    <div>شماره دانشجویی: .......................</div>
                    <div>تاریخ آزمون: .......................</div>
                  </div>
                </header>

                {exam.questions.map((q, idx) => {
                  const isMcq = q.type === "mcq" && q.options.length > 0;
                  return (
                    <div
                      key={`pdf-q-${q.id || idx}`}
                      data-pdf-block
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
                    >
                      <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                        <span className="font-bold text-[#0F4C81] tabular-nums">
                          سوال {toPersianNumber(idx + 1)} ·{" "}
                          {isMcq ? "چهارگزینه‌ای" : "تشریحی"}
                          {q.topicTag ? ` · ${q.topicTag}` : ""}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {q.difficultyTag} · {toPersianNumber(q.points)} نمره
                        </span>
                      </div>

                      <div className="text-[15px] leading-[2.25] font-medium text-slate-900">
                        <AcademicMarkdown content={q.prompt} />
                      </div>

                      {isMcq ? (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          {q.options.map((opt, optIdx) => (
                            <div
                              key={optIdx}
                              className="px-3.5 py-2.5 bg-slate-50/70 border border-slate-200/90 rounded-lg flex items-baseline gap-2 text-sm leading-[2.3] text-slate-800"
                            >
                              <span className="font-bold text-[#0F4C81] shrink-0">
                                {PERSIAN_LETTERS[optIdx] || optIdx + 1})
                              </span>
                              <span className="flex-1 min-w-0 max-w-full break-words">
                                <AcademicMarkdown content={opt} inline />
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="pt-2 space-y-5">
                          <div className="border-b border-dashed border-slate-300 h-5" />
                          <div className="border-b border-dashed border-slate-300 h-5" />
                          <div className="border-b border-dashed border-slate-300 h-5" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {/* PART B: FULL DESCRIPTIVE ANSWER KEY & SHORTCUT METHODS */}
            {(pdfExportMode === "answers" || pdfExportMode === "full") && (
              <>
                <header
                  data-pdf-block
                  className="border-t-4 border-t-[#0F4C81] border border-slate-200 rounded-xl p-6 space-y-2 bg-slate-50/80"
                >
                  <p className="text-xs font-bold text-[#0F4C81]">
                    پاسخنامه تشریحی کامل، روش‌های حل سریع‌تر و نکات امتحانی
                  </p>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {exam.title}
                  </h2>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {exam.subject} · {toPersianNumber(exam.questions.length)}{" "}
                    سوال
                  </p>
                </header>

                {mcqQuestions.length > 0 && (
                  <div
                    data-pdf-block
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <h3 className="text-xs font-bold text-[#0F4C81]">
                      جدول کلید سریع سوالات چهارگزینه‌ای
                    </h3>
                    <div className="grid grid-cols-5 gap-2 text-xs tabular-nums">
                      {mcqQuestions.map((q) => (
                        <div
                          key={`pdf-key-${q.id}`}
                          className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md"
                        >
                          <span className="text-slate-600">
                            {toPersianNumber(q.id)}
                          </span>
                          <span className="font-bold text-[#0F4C81]">
                            {PERSIAN_LETTERS[q.correctIndex] || "-"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {exam.questions.map((q, idx) => {
                  const isMcq = q.type === "mcq" && q.options.length > 0;
                  return (
                    <div
                      key={`pdf-ans-${q.id || idx}`}
                      data-pdf-block
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200 text-xs">
                        <span className="font-bold text-[#0F4C81] tabular-nums">
                          پاسخ تشریحی سوال {toPersianNumber(idx + 1)}
                          {isMcq
                            ? ` · گزینه صحیح: ${
                                PERSIAN_LETTERS[q.correctIndex]
                              }`
                            : ""}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {q.difficultyTag} · {toPersianNumber(q.points)} نمره
                        </span>
                      </div>

                      {q.modelAnswer && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm leading-[2.3] text-slate-900">
                          <span className="font-bold text-[#0F4C81] ml-1.5">
                            پاسخ نهایی:
                          </span>
                          <AcademicMarkdown content={q.modelAnswer} inline />
                        </div>
                      )}

                      <div className="text-[14.5px] leading-[2.25] text-slate-800 space-y-1.5">
                        <p className="text-xs font-bold text-slate-900">
                          حل تشریحی گام‌به‌گام:
                        </p>
                        <AcademicMarkdown content={q.explanation} />
                      </div>

                      {q.shortcutMethod && (
                        <div className="bg-emerald-50/75 border border-emerald-200 rounded-lg p-4 text-[14px] leading-[2.25] text-emerald-950 space-y-1">
                          <p className="text-xs font-bold text-emerald-800">
                            روش حل سریع‌تر و راه بهتر:
                          </p>
                          <AcademicMarkdown content={q.shortcutMethod} />
                        </div>
                      )}

                      {q.examTip && (
                        <div className="bg-amber-50/75 border border-amber-200 rounded-lg px-4 py-3 text-[13.5px] leading-[2.3] text-amber-950">
                          <span className="font-bold text-amber-900 ml-1">
                            نکته و دام امتحانی:
                          </span>
                          <AcademicMarkdown content={q.examTip} inline />
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
