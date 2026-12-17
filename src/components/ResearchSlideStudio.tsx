import { useEffect, useRef, useState } from "react";
import {
  Presentation,
  FlaskConical,
  FileSpreadsheet,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Download,
  FileText,
  BookMarked,
  HelpCircle,
  BookmarkCheck,
  Loader2,
  AlertCircle,
  MessageSquareQuote,
  RotateCcw,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ResearchDeckData,
  ResearchStudioMode,
} from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { MultimodalComposer } from "./MultimodalComposer";
import { exportElementToPdf } from "../utils/pdfExporter";
import { downloadOfflineSlideDeckHtml } from "../utils/slideDeckExporter";

interface ResearchSlideStudioProps {
  initialData?: ResearchDeckData | null;
  onSaveToLibrary: (
    title: string,
    subtitle: string,
    data: ResearchDeckData
  ) => void;
}

const LEVELS: AcademicLevel[] = [
  "کارشناسی",
  "کارشناسی ارشد",
  "دکتری و پژوهش",
  "کنکور ارشد / المپیاد",
];

const SAMPLE_PRESETS: Array<{
  label: string;
  mode: ResearchStudioMode;
  topic: string;
  courseName: string;
  sourceText: string;
}> = [
  {
    label: "گزارش آزمایشگاه آونگ ساده (با داده واقعی)",
    mode: "lab_report",
    topic: "اندازه‌گیری شتاب گرانش زمین (g) با استفاده از آونگ ساده",
    courseName: "آزمایشگاه فیزیک پایه ۱",
    sourceText: `داده‌های اندازه‌گیری‌شده برای ۱۰ نوسان کامل (10T):
طول نخ L1 = 0.40 m -> زمان ۱۰ نوسان: 12.75 s
طول نخ L2 = 0.60 m -> زمان ۱۰ نوسان: 15.62 s
طول نخ L3 = 0.80 m -> زمان ۱۰ نوسان: 18.02 s
طول نخ L4 = 1.00 m -> زمان ۱۰ نوسان: 20.14 s
دقت خط‌کش: 1 mm، دقت کرنومتر: 0.01 s، مقدار مرجع g = 9.81 m/s^2.
لطفاً دوره تناوب، T^2، مقدار تجربی g، خطای نسبی درصدی و تحلیل منابع خطا را دقیق محاسبه کن.`,
  },
  {
    label: "ارائه کلاسی معماری ترنسفورمر و توجه",
    mode: "presentation",
    topic: "معماری ترنسفورمر (Transformer) و مکانیزم توجه خودکار در هوش مصنوعی",
    courseName: "هوش مصنوعی و یادگیری عمیق",
    sourceText:
      "مقایسه شبکه‌های بازگشتی RNN با ترنسفورمر، توضیح شهودی Query/Key/Value، رابطه Scaled Dot-Product Attention، کاربردها و چالش پیچیدگی زمانی O(n^2).",
  },
  {
    label: "پروژه پژوهشی بهینه‌سازی مصرف انرژی ساختمان",
    mode: "research_paper",
    topic: "روش‌های هوشمند کاهش تلفات حرارتی و بهینه‌سازی مصرف انرژی در ساختمان‌های مدرن",
    courseName: "انتقال حرارت و مهندسی انرژی",
    sourceText:
      "بررسی عایق‌کاری حرارتی، جداره‌های دوجداره، سیستم‌های کنترل هوشمند گرمایش و مقایسه بازگشت سرمایه در اقلیم‌های مختلف ایران.",
  },
  {
    label: "ارائه درس عمومی: اخلاق حرفه‌ای و فناوری",
    mode: "presentation",
    topic: "اخلاق حرفه‌ای مهندسی و مسئولیت اجتماعی در عصر فناوری‌های نوین",
    courseName: "آیین زندگی و اخلاق کاربردی",
    sourceText:
      "مبانی اخلاق کاربردی، شفافیت، حفظ حریم خصوصی، مسئولیت مهندس در برابر جامعه و مطالعه موردی تعارض منافع.",
  },
];

export function ResearchSlideStudio({
  initialData,
  onSaveToLibrary,
}: ResearchSlideStudioProps) {
  const [mode, setMode] = useState<ResearchStudioMode>("presentation");
  const [topic, setTopic] = useState("");
  const [courseName, setCourseName] = useState("");
  const [academicLevel, setAcademicLevel] = useState<AcademicLevel>("کارشناسی");
  const [slideCount, setSlideCount] = useState(10);
  const [media, setMedia] = useState<AttachedMedia>({
    images: [],
    sourceText: "",
  });

  const [deck, setDeck] = useState<ResearchDeckData | null>(
    initialData || null
  );
  const [activeTab, setActiveTab] = useState<"slides" | "report" | "defense">(
    "slides"
  );
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [showSpeakerNotes, setShowSpeakerNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);

  const slideStageRef = useRef<HTMLDivElement | null>(null);
  const reportPdfRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setDeck(initialData);
      setCurrentSlideIdx(0);
      setActiveTab("slides");
      setSavedNotice(true);
    }
  }, [initialData]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!deck || activeTab !== "slides") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setCurrentSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === "ArrowRight") {
        setCurrentSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deck, activeTab]);

  const handleGenerate = async () => {
    const hasMedia = Boolean(media.images && media.images.length > 0);
    const hasText = Boolean(media.sourceText && media.sourceText.trim());
    if (!topic.trim() && !hasText && !hasMedia) {
      setErrorMsg(
        "لطفاً موضوع تحقیق یا آزمایش، داده‌های خام یا فایل جزوه خود را وارد کنید."
      );
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setSavedNotice(false);

    try {
      const res = await fetch("/api/ai/research-deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          courseName,
          academicLevel,
          mode,
          slideCount,
          sourceText: media.sourceText || "",
          images: (media.images || []).map((img) => ({
            base64: img.base64,
            mimeType: img.mimeType,
          })),
        }),
      });

      const data = (await res.json()) as ResearchDeckData & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "ساخت گزارش و اسلاید با خطا مواجه شد.");
      }

      setDeck(data);
      setCurrentSlideIdx(0);
      setActiveTab(mode === "presentation" ? "slides" : "report");

      const modeBadge =
        data.mode === "lab_report"
          ? "گزارش آزمایشگاه + اسلاید"
          : data.mode === "research_paper"
          ? "پروژه پژوهشی + اسلاید"
          : "اسلاید ارائه دانشگاهی";

      onSaveToLibrary(
        data.title || topic || "ارائه و گزارش دانشگاهی",
        `${data.courseName || courseName || modeBadge} · ${data.slides?.length || 0} اسلاید`,
        data
      );
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور پژوهش."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleFullscreen = async () => {
    const el = slideStageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in embedded preview
    }
  };

  const handleExportReportPdf = async () => {
    if (!deck || !reportPdfRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setExportProgress("در حال آماده‌سازی گزارش چاپی...");
    try {
      await exportElementToPdf({
        element: reportPdfRef.current,
        fileName: `${(deck.title || "گزارش-دانشگاهی").slice(0, 42)}-گزارش-کامل`,
        headerTitle: deck.title,
        headerSubtitle: `${deck.courseName} · ${deck.academicLevel}`,
        onProgress: (cur, tot) => {
          setExportProgress(`در حال صفحه‌بندی بخش ${cur} از ${tot}...`);
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تولید فایل پی‌دی‌اف گزارش."
      );
    } finally {
      setIsExportingPdf(false);
      setExportProgress(null);
    }
  };

  const activeSlide = deck?.slides?.[currentSlideIdx];

  return (
    <div className="space-y-6">
      {/* Studio Input Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F4C81] mb-1">
              <Presentation className="w-4 h-4" />
              <span>استودیوی پژوهش، آزمایشگاه و ارائه کلاسی</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              دستیار پژوهش، گزارش آزمایشگاه و اسلاید ارائه
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              داده‌های خام آزمایشگاه، فایل پی‌دی‌اف مقاله یا موضوع سمینار را بدهید تا هم گزارش کامل دانشگاهی (با جدول محاسبات و منابع) و هم اسلایدهای آماده ارائه همراه متن گفتار بسازد.
            </p>
          </div>

          {deck && (
            <button
              type="button"
              onClick={() => {
                setDeck(null);
                setSavedNotice(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پروژه جدید</span>
            </button>
          )}
        </div>

        {/* Mode Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              id: "presentation" as const,
              title: "ارائه کلاسی و اسلاید",
              desc: "اسلایدهای شیک پروژکتور + متن گفتار هر اسلاید",
              icon: Presentation,
            },
            {
              id: "lab_report" as const,
              title: "گزارش آزمایشگاه استاندارد",
              desc: "محاسبه خطای نسبی، جدول داده‌ها و تحلیل منابع خطا",
              icon: FlaskConical,
            },
            {
              id: "research_paper" as const,
              title: "مقاله و پروژه پژوهشی",
              desc: "ساختار علمی کامل، مقایسه روش‌ها و اسلاید دفاع",
              icon: FileSpreadsheet,
            },
          ].map((item) => {
            const Icon = item.icon;
            const selected = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`text-right p-3.5 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? "bg-[#0F4C81]/6 border-[#0F4C81] ring-1 ring-[#0F4C81]/20"
                    : "bg-slate-50 border-slate-200 hover:bg-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={`w-4 h-4 ${
                      selected ? "text-[#0F4C81]" : "text-slate-500"
                    }`}
                  />
                  <span
                    className={`text-xs font-bold ${
                      selected ? "text-[#0F4C81]" : "text-slate-800"
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">{item.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Sample Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-500">
            نمونه‌های آماده برای شروع سریع:
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMode(preset.mode);
                  setTopic(preset.topic);
                  setCourseName(preset.courseName);
                  setMedia({ images: [], sourceText: preset.sourceText });
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/6 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/12 transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              عنوان تحقیق، آزمایش یا ارائه
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="مثلاً: اندازه‌گیری شتاب گرانش با آونگ ساده، یا شبکه عصبی کانولوشنی"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              نام درس / رشته
            </label>
            <input
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="مثلاً: آزمایشگاه فیزیک ۱"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                مقطع
              </label>
              <select
                value={academicLevel}
                onChange={(e) =>
                  setAcademicLevel(e.target.value as AcademicLevel)
                }
                className="w-full px-2.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
              >
                {LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                تعداد اسلاید
              </label>
              <select
                value={slideCount}
                onChange={(e) => setSlideCount(Number(e.target.value))}
                className="w-full px-2.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
              >
                <option value={8}>۸ اسلاید</option>
                <option value={10}>۱۰ اسلاید</option>
                <option value={12}>۱۲ اسلاید</option>
                <option value={15}>۱۵ اسلاید</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            داده‌های آزمایشگاه، یادداشت‌های خام یا متن پژوهش (یا آپلود فایل پی‌دی‌اف و عکس در پایین)
          </label>
          <textarea
            rows={4}
            value={media.sourceText || ""}
            onChange={(e) =>
              setMedia((prev) => ({ ...prev, sourceText: e.target.value }))
            }
            placeholder="اعداد و داده‌های آزمایشگاه، نکات کلیدی مقاله یا دستورکار را اینجا بنویسید یا از دکمه‌های زیر فایل پی‌دی‌اف و عکس برگه داده را بارگذاری کنید..."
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
          disabled={isGenerating}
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
            disabled={isGenerating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال تدوین گزارش دانشگاهی و طراحی اسلایدها...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>ساخت گزارش کامل + اسلایدهای ارائه</span>
              </>
            )}
          </button>

          {savedNotice && deck && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <BookmarkCheck className="w-4 h-4" />
              <span>در آرشیو و سوابق شما ذخیره شد</span>
            </span>
          )}
        </div>
      </div>

      {/* Generated Deck & Report Workspace */}
      {deck && (
        <div className="space-y-5">
          {/* Action & View Switcher Header */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#0F4C81]">
                {deck.courseName} · {deck.academicLevel}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                {deck.title}
              </h2>
              <p className="text-xs text-slate-500">{deck.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadOfflineSlideDeckHtml(deck)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود فایل اسلاید ارائه (آفلاین تمام‌صفحه)</span>
              </button>

              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleExportReportPdf()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{exportProgress || "در حال ساخت PDF..."}</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>دانلود گزارش چاپی (PDF)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              {
                id: "slides" as const,
                label: `اسلایدهای ارائه (${deck.slides.length})`,
                icon: Presentation,
              },
              {
                id: "report" as const,
                label: `گزارش کامل و جداول (${deck.reportSections.length} بخش)`,
                icon: FileText,
              },
              {
                id: "defense" as const,
                label: `آمادگی دفاع و سوالات استاد (${deck.defenseQuestions.length})`,
                icon: HelpCircle,
              },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer ${
                    activeTab === t.id
                      ? "bg-[#0F4C81] text-white border-[#0F4C81]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Interactive 16:9 Slide Deck Presenter */}
          {activeTab === "slides" && activeSlide && (
            <div className="space-y-4">
              <div
                ref={slideStageRef}
                className={`rounded-2xl border border-slate-300 overflow-hidden shadow-sm ${
                  isFullscreen
                    ? "bg-slate-950 p-6 flex flex-col justify-center items-center"
                    : "bg-white"
                }`}
              >
                {/* 16:9 Slide Canvas */}
                <div
                  className={`w-full ${
                    isFullscreen ? "max-w-6xl" : ""
                  } aspect-video flex flex-col justify-between p-6 sm:p-10 transition-all ${
                    activeSlide.layout === "title" || currentSlideIdx === 0
                      ? "bg-gradient-to-br from-[#0F4C81] to-[#0a2c4f] text-white"
                      : activeSlide.layout === "conclusion"
                      ? "bg-gradient-to-br from-sky-50 to-white text-slate-900"
                      : "bg-gradient-to-b from-white to-slate-50 text-slate-900"
                  }`}
                >
                  {/* Slide Top Bar */}
                  <div
                    className={`flex items-center justify-between pb-3 border-b text-xs ${
                      activeSlide.layout === "title" || currentSlideIdx === 0
                        ? "border-white/15 text-sky-200"
                        : "border-slate-200 text-slate-500"
                    }`}
                  >
                    <span className="font-bold">{deck.courseName}</span>
                    <span className="font-bold tabular-nums">
                      اسلاید {currentSlideIdx + 1} از {deck.slides.length}
                    </span>
                  </div>

                  {/* Slide Main Body */}
                  <div className="flex-1 flex flex-col justify-center gap-4 py-4 overflow-y-auto">
                    <h3
                      className={`font-extrabold leading-snug ${
                        activeSlide.layout === "title" || currentSlideIdx === 0
                          ? "text-2xl sm:text-4xl text-white text-center"
                          : "text-xl sm:text-2xl text-[#0F4C81]"
                      }`}
                    >
                      <AcademicMarkdown content={activeSlide.title} inline />
                    </h3>

                    {activeSlide.subtitle && (
                      <p
                        className={`text-sm sm:text-base ${
                          activeSlide.layout === "title" ||
                          currentSlideIdx === 0
                            ? "text-sky-200 text-center"
                            : "text-slate-600"
                        }`}
                      >
                        <AcademicMarkdown
                          content={activeSlide.subtitle}
                          inline
                        />
                      </p>
                    )}

                    {activeSlide.formulaLatex &&
                      activeSlide.formulaLatex.trim() && (
                        <div
                          dir="ltr"
                          className="px-4 py-3 rounded-xl bg-slate-900 text-amber-200 border border-slate-700 overflow-x-auto text-center"
                        >
                          <AcademicMarkdown
                            content={activeSlide.formulaLatex}
                            displayMath
                          />
                        </div>
                      )}

                    {activeSlide.bullets && activeSlide.bullets.length > 0 && (
                      <ul
                        className={`list-disc pr-5 space-y-2.5 text-sm sm:text-base leading-relaxed ${
                          activeSlide.layout === "two_column" ||
                          activeSlide.layout === "comparison"
                            ? "grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5 space-y-0"
                            : ""
                        } ${
                          activeSlide.layout === "title" ||
                          currentSlideIdx === 0
                            ? "max-w-2xl mx-auto text-slate-100"
                            : "text-slate-800"
                        }`}
                      >
                        {activeSlide.bullets.map((b, i) => (
                          <li key={i}>
                            <AcademicMarkdown content={b} inline />
                          </li>
                        ))}
                      </ul>
                    )}

                    {activeSlide.visualCallout &&
                      activeSlide.visualCallout.trim() && (
                        <div
                          className={`p-3 rounded-xl text-xs sm:text-sm font-semibold border-r-4 ${
                            activeSlide.layout === "title" ||
                            currentSlideIdx === 0
                              ? "bg-white/10 border-sky-300 text-sky-100"
                              : "bg-sky-50 border-[#0F4C81] text-[#0F4C81]"
                          }`}
                        >
                          <AcademicMarkdown
                            content={activeSlide.visualCallout}
                            inline
                          />
                        </div>
                      )}
                  </div>

                  {/* Slide Footer */}
                  <div
                    className={`flex items-center justify-between pt-2.5 border-t text-[11px] ${
                      activeSlide.layout === "title" || currentSlideIdx === 0
                        ? "border-white/15 text-sky-200/80"
                        : "border-slate-200 text-slate-400"
                    }`}
                  >
                    <span className="truncate max-w-[70%]">{deck.title}</span>
                    <span>دانش‌یار</span>
                  </div>
                </div>

                {/* Slide Controls Bar */}
                <div className="w-full px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentSlideIdx === 0}
                      onClick={() =>
                        setCurrentSlideIdx((i) => Math.max(0, i - 1))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                      <span>قبلی</span>
                    </button>
                    <span className="text-xs font-bold tabular-nums px-2 text-slate-300">
                      {currentSlideIdx + 1} / {deck.slides.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentSlideIdx >= deck.slides.length - 1}
                      onClick={() =>
                        setCurrentSlideIdx((i) =>
                          Math.min(deck.slides.length - 1, i + 1)
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
                    >
                      <span>بعدی</span>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSpeakerNotes((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        showSpeakerNotes
                          ? "bg-sky-500/20 text-sky-200 border border-sky-400/30"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      <MessageSquareQuote className="w-3.5 h-3.5" />
                      <span>متن گفتار ارائه</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0F4C81] hover:bg-[#135c9c] rounded-lg cursor-pointer"
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>خروج از تمام‌صفحه</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>نمایش تمام‌صفحه کلاس</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Speaker Notes Card */}
              {showSpeakerNotes && activeSlide.speakerNotes && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-900">
                    <MessageSquareQuote className="w-4 h-4 text-amber-700" />
                    <span>
                      متن پیشنهادی برای صحبت شما روی اسلاید {currentSlideIdx + 1}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-amber-950 leading-7">
                    {activeSlide.speakerNotes}
                  </p>
                </div>
              )}

              {/* Slide Thumbnail Strip */}
              <div className="flex gap-2.5 overflow-x-auto pb-2">
                {deck.slides.map((s, idx) => (
                  <button
                    key={s.slideNumber}
                    type="button"
                    onClick={() => setCurrentSlideIdx(idx)}
                    className={`shrink-0 w-44 text-right p-3 rounded-xl border transition-all cursor-pointer ${
                      idx === currentSlideIdx
                        ? "bg-[#0F4C81]/8 border-[#0F4C81] ring-1 ring-[#0F4C81]/25"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-[10px] font-bold text-slate-400 mb-1">
                      اسلاید {idx + 1}
                    </div>
                    <div className="text-xs font-bold text-slate-800 line-clamp-2">
                      {s.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: Full Academic / Lab Report */}
          {activeTab === "report" && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-6">
              {/* Abstract & Keywords */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-[#0F4C81]">چکیده</div>
                <p className="text-sm text-slate-700 leading-8">
                  {deck.abstract}
                </p>
                {deck.keywords && deck.keywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <span className="font-bold text-slate-600">کلیدواژه‌ها:</span>
                    {deck.keywords.map((kw, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 bg-white border border-slate-200 rounded-md text-slate-700"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Report Sections */}
              <div className="space-y-6">
                {deck.reportSections.map((sec, idx) => (
                  <section
                    key={idx}
                    className="space-y-3 pb-6 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <h3 className="text-base sm:text-lg font-bold text-[#0F4C81]">
                      {idx + 1}. {sec.heading}
                    </h3>

                    <div className="academic-prose text-sm text-slate-800 leading-8">
                      <AcademicMarkdown content={sec.contentMarkdown} />
                    </div>

                    {sec.formulaLatex && sec.formulaLatex.trim() && (
                      <div
                        dir="ltr"
                        className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl overflow-x-auto text-center"
                      >
                        <AcademicMarkdown
                          content={sec.formulaLatex}
                          displayMath
                        />
                      </div>
                    )}

                    {sec.dataTable &&
                      sec.dataTable.headers?.length > 0 &&
                      sec.dataTable.rows?.length > 0 && (
                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700">
                            {sec.dataTable.caption}
                          </div>
                          <table className="w-full text-xs text-right border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200">
                                {sec.dataTable.headers.map((h, hi) => (
                                  <th
                                    key={hi}
                                    className="px-3.5 py-2.5 font-bold text-slate-800 border-l border-slate-200 last:border-l-0"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {sec.dataTable.rows.map((row, ri) => (
                                <tr
                                  key={ri}
                                  className="border-b border-slate-100 last:border-b-0 odd:bg-white even:bg-slate-50/50"
                                >
                                  {row.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className="px-3.5 py-2 text-slate-700 border-l border-slate-100 last:border-l-0 tabular-nums"
                                    >
                                      <AcademicMarkdown content={cell} inline />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                    {sec.keyHighlight && sec.keyHighlight.trim() && (
                      <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-[#0F4C81] font-medium">
                        <span className="font-bold">نکته کلیدی: </span>
                        <AcademicMarkdown content={sec.keyHighlight} inline />
                      </div>
                    )}
                  </section>
                ))}
              </div>

              {/* Academic References */}
              {deck.references && deck.references.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BookMarked className="w-4 h-4 text-[#0F4C81]" />
                    <span>منابع و مراجع علمی</span>
                  </div>
                  <ol className="list-decimal pr-5 space-y-2 text-xs text-slate-700">
                    {deck.references.map((ref, idx) => (
                      <li key={idx} className="leading-relaxed">
                        <span className="font-semibold text-slate-900">
                          {ref.citation}
                        </span>
                        {ref.note ? ` — ${ref.note}` : ""}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Defense & Professor Q&A Prep */}
          {activeTab === "defense" && (
            <div className="space-y-3">
              {deck.defenseQuestions.map((qa, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] text-xs font-bold inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 leading-relaxed">
                      {qa.question}
                    </h4>
                  </div>
                  <div className="pr-8 text-xs sm:text-sm text-slate-700 leading-7">
                    <AcademicMarkdown content={qa.idealAnswer} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Offscreen A4 PDF Print Stage */}
          <div className="fixed left-[-20000px] top-0 pointer-events-none">
            <div ref={reportPdfRef} className="pdf-export-stage space-y-5 p-4">
              <div
                data-pdf-block
                className="border-b-2 border-[#0F4C81] pb-4 text-center space-y-2"
              >
                <div className="text-xs font-bold text-[#0F4C81]">
                  {deck.courseName} · {deck.academicLevel}
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900">
                  {deck.title}
                </h1>
                <p className="text-xs text-slate-600">{deck.subtitle}</p>
              </div>

              <div
                data-pdf-block
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
              >
                <div className="text-xs font-bold text-[#0F4C81]">چکیده</div>
                <p className="text-xs leading-7 text-slate-800">
                  {deck.abstract}
                </p>
                <div className="text-[11px] text-slate-600">
                  <strong>کلیدواژه‌ها:</strong> {deck.keywords.join("، ")}
                </div>
              </div>

              {deck.reportSections.map((sec, idx) => (
                <div
                  key={idx}
                  data-pdf-block
                  className="space-y-2.5 pb-3 border-b border-slate-200"
                >
                  <h2 className="text-base font-bold text-[#0F4C81]">
                    {idx + 1}. {sec.heading}
                  </h2>
                  <div className="academic-prose text-xs leading-7">
                    <AcademicMarkdown content={sec.contentMarkdown} />
                  </div>
                  {sec.formulaLatex && sec.formulaLatex.trim() && (
                    <div
                      dir="ltr"
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center"
                    >
                      <AcademicMarkdown
                        content={sec.formulaLatex}
                        displayMath
                      />
                    </div>
                  )}
                  {sec.dataTable && sec.dataTable.headers?.length > 0 && (
                    <div className="border border-slate-300 rounded-lg overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-100 text-[11px] font-bold">
                        {sec.dataTable.caption}
                      </div>
                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-slate-50">
                            {sec.dataTable.headers.map((h, hi) => (
                              <th
                                key={hi}
                                className="p-2 border border-slate-200 text-right font-bold"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sec.dataTable.rows.map((r, ri) => (
                            <tr key={ri}>
                              {r.map((c, ci) => (
                                <td
                                  key={ci}
                                  className="p-2 border border-slate-200 text-right"
                                >
                                  <AcademicMarkdown content={c} inline />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}

              {deck.references && deck.references.length > 0 && (
                <div data-pdf-block className="space-y-2 pt-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    منابع و مراجع
                  </h2>
                  <ol className="list-decimal pr-5 space-y-1 text-[11px] text-slate-700">
                    {deck.references.map((r, i) => (
                      <li key={i}>
                        <strong>{r.citation}</strong>
                        {r.note ? ` — ${r.note}` : ""}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
