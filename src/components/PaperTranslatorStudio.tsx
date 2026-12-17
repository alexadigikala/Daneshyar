import { useEffect, useRef, useState } from "react";
import {
  Languages,
  Sparkles,
  BookOpen,
  ListChecks,
  MessageSquare,
  Download,
  BookmarkCheck,
  Loader2,
  AlertCircle,
  Search,
  Send,
  Columns2,
  AlignRight,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
import { AttachedMedia, TranslatedPaperData } from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { MultimodalComposer } from "./MultimodalComposer";
import { exportElementToPdf } from "../utils/pdfExporter";

interface PaperTranslatorStudioProps {
  initialData?: TranslatedPaperData | null;
  onSaveToLibrary: (
    title: string,
    subtitle: string,
    data: TranslatedPaperData
  ) => void;
}

const SAMPLE_PAPERS = [
  {
    label: "مقاله مشهور Attention Is All You Need",
    field: "هوش مصنوعی و یادگیری عمیق",
    text: `Title: Attention Is All You Need (Vaswani et al.)

Abstract: The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. The best performing models also connect the encoder and decoder through an attention mechanism. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.

Methodology: An attention function can be described as mapping a query and a set of key-value pairs to an output, where the query, keys, values, and output are all vectors. We compute the matrix of outputs as:
$$\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$
Scaling the dot products by $\\frac{1}{\\sqrt{d_k}}$ prevents the dot products from growing large in magnitude, pushing the softmax function into regions where it has extremely small gradients.

Results: Experiments on two machine translation tasks show these models to be superior in quality while being more parallelizable and requiring significantly less time to train.`,
  },
  {
    label: "فصل کتاب فیزیک: قانون دوم ترمودینامیک و آنتروپی",
    field: "فیزیک حرارت و ترمودینامیک",
    text: `Title: The Second Law of Thermodynamics and Entropy

In any natural irreversible process, the total entropy of an isolated system always increases. For a reversible process between an initial state $i$ and a final state $f$, the change in entropy $\\Delta S$ is defined as:
$$\\Delta S = \\int_i^f \\frac{dQ_{\\text{rev}}}{T}$$
Because entropy is a state function, $\\Delta S$ depends only on the initial and final equilibrium states and not on the path taken. In statistical mechanics, Ludwig Boltzmann connected macroscopic entropy to the number of microscopic configurations $W$ via $S = k_B \\ln W$. This statistical formulation explains why heat flows spontaneously from a hotter body to a colder body rather than in the reverse direction.`,
  },
  {
    label: "مقاله پزشکی / زیست‌شناسی: فناوری ویرایش ژن CRISPR-Cas9",
    field: "زیست‌شناسی مولکولی و بیوتکنولوژی",
    text: `Title: Programmable Dual-RNA-Guided DNA Endonuclease in Adaptive Bacterial Immunity

CRISPR-Cas9 is a prokaryotic adaptive immune system repurposed as a precise genome-editing platform. The Cas9 endonuclease is guided to a specific 20-nucleotide genomic target sequence adjacent to a Protospacer Adjacent Motif (PAM) by a single-guide RNA (sgRNA). Upon target recognition, Cas9 introduces a site-specific double-strand break (DSB) in the DNA. Cellular repair machinery then resolves the break either through error-prone Non-Homologous End Joining (NHEJ), enabling gene knockouts, or through Homology-Directed Repair (HDR) when a donor DNA template is supplied. Despite its high efficiency, off-target cleavage remains a major clinical safety consideration.`,
  },
];

export function PaperTranslatorStudio({
  initialData,
  onSaveToLibrary,
}: PaperTranslatorStudioProps) {
  const [fieldOrCourse, setFieldOrCourse] = useState("");
  const [translationStyle, setTranslationStyle] = useState<
    "academic" | "simplified" | "literal"
  >("academic");
  const [media, setMedia] = useState<AttachedMedia>({
    images: [],
    sourceText: "",
  });

  const [paper, setPaper] = useState<TranslatedPaperData | null>(
    initialData || null
  );
  const [activeTab, setActiveTab] = useState<
    "bilingual" | "analysis" | "glossary" | "qa"
  >("bilingual");
  const [bilingualView, setBilingualView] = useState<
    "side_by_side" | "persian_only"
  >("side_by_side");
  const [glossaryQuery, setGlossaryQuery] = useState("");

  const [qaInput, setQaInput] = useState("");
  const [qaHistory, setQaHistory] = useState<
    Array<{ question: string; answer: string }>
  >([]);
  const [isAskingQa, setIsAskingQa] = useState(false);

  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);

  const pdfRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setPaper(initialData);
      setActiveTab("bilingual");
      setQaHistory([]);
      setSavedNotice(true);
    }
  }, [initialData]);

  const handleTranslate = async () => {
    const hasMedia = Boolean(media.images && media.images.length > 0);
    const hasText = Boolean(media.sourceText && media.sourceText.trim());
    if (!hasText && !hasMedia) {
      setErrorMsg(
        "لطفاً متن انگلیسی مقاله یا کتاب را وارد کنید یا فایل پی‌دی‌اف / عکس صفحات آن را آپلود نمایید."
      );
      return;
    }

    setIsTranslating(true);
    setErrorMsg(null);
    setSavedNotice(false);
    setQaHistory([]);

    try {
      const res = await fetch("/api/ai/translate-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldOrCourse,
          translationStyle,
          sourceText: media.sourceText || "",
          images: (media.images || []).map((img) => ({
            base64: img.base64,
            mimeType: img.mimeType,
          })),
        }),
      });

      const data = (await res.json()) as TranslatedPaperData & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "ترجمه و تحلیل مقاله با خطا مواجه شد.");
      }

      setPaper(data);
      setActiveTab("bilingual");
      onSaveToLibrary(
        data.persianTitle || data.originalTitle || "ترجمه مقاله تخصصی",
        `${data.fieldOrCourse || fieldOrCourse || "ترجمه دوزبانه"} · ${data.glossary?.length || 0} اصطلاح تخصصی`,
        data
      );
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور مترجم."
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const handleAskPaper = async (questionOverride?: string) => {
    if (!paper || isAskingQa) return;
    const q = (questionOverride ?? qaInput).trim();
    if (!q) return;

    setIsAskingQa(true);
    setErrorMsg(null);
    setQaInput("");

    try {
      const paperContext = [
        `عنوان: ${paper.persianTitle} (${paper.originalTitle})`,
        `خلاصه: ${paper.executiveSummary}`,
        `مسئله: ${paper.researchProblem}`,
        `روش: ${paper.methodologySummary}`,
        ...paper.paragraphs.map(
          (p) => `[${p.sectionLabel}]\n${p.persianTranslation}`
        ),
      ].join("\n\n");

      const res = await fetch("/api/ai/paper-qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperTitle: paper.persianTitle || paper.originalTitle,
          paperContext,
          question: q,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "پاسخ‌گویی به سوال مقاله انجام نشد.");
      }
      setQaHistory((prev) => [
        ...prev,
        { question: q, answer: data.answer || "" },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در پرسش‌وپاسخ از مقاله."
      );
    } finally {
      setIsAskingQa(false);
    }
  };

  const handleExportPdf = async () => {
    if (!paper || !pdfRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setExportProgress("در حال آماده‌سازی فایل چاپی ترجمه...");
    try {
      await exportElementToPdf({
        element: pdfRef.current,
        fileName: `${(paper.persianTitle || "ترجمه-مقاله").slice(0, 42)}-ترجمه-تخصصی`,
        headerTitle: paper.persianTitle,
        headerSubtitle: paper.fieldOrCourse || "مترجم تخصصی دانش‌یار",
        onProgress: (cur, tot) => {
          setExportProgress(`در حال صفحه‌بندی بخش ${cur} از ${tot}...`);
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ساخت فایل پی‌دی‌اف."
      );
    } finally {
      setIsExportingPdf(false);
      setExportProgress(null);
    }
  };

  const filteredGlossary = (paper?.glossary || []).filter((item) => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.englishTerm.toLowerCase().includes(q) ||
      item.persianEquivalent.toLowerCase().includes(q) ||
      item.explanationInContext.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Input Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F4C81] mb-1">
              <Languages className="w-4 h-4" />
              <span>ترجمه دانشگاهی دوزبانه + واژه‌نامه + تحلیل ساختار</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              مترجم و تحلیل‌گر تخصصی مقالات و کتب انگلیسی
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              فایل پی‌دی‌اف مقاله انگلیسی، عکس صفحه کتاب مرجع یا متن زبان اصلی را وارد کنید تا ترجمه تخصصی کنار متن اصلی، واژه‌نامه اصطلاحات، تحلیل ساختاری و پرسش‌وپاسخ مستقیم از مقاله را یکجا دریافت کنید.
            </p>
          </div>
          {paper && (
            <button
              type="button"
              onClick={() => {
                setPaper(null);
                setSavedNotice(false);
                setQaHistory([]);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ترجمه مقاله جدید</span>
            </button>
          )}
        </div>

        {/* Sample Papers */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-500">
            آزمایش سریع با نمونه‌های معروف دانشگاهی:
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PAPERS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setFieldOrCourse(s.field);
                  setMedia({ images: [], sourceText: s.text });
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/6 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/12 transition-colors cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              رشته یا درس تخصصی (اختیاری — برای دقت معادل‌یابی)
            </label>
            <input
              type="text"
              value={fieldOrCourse}
              onChange={(e) => setFieldOrCourse(e.target.value)}
              placeholder="مثلاً: مهندسی برق، هوش مصنوعی، فیزیک، پزشکی، اقتصاد"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              سبک ترجمه تخصصی
            </label>
            <select
              value={translationStyle}
              onChange={(e) =>
                setTranslationStyle(
                  e.target.value as "academic" | "simplified" | "literal"
                )
              }
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="academic">آکادمیک و رسمی دانشگاهی (پیشنهادی)</option>
              <option value="simplified">روان و آموزشی (توضیح شفاف مفاهیم پیچیده)</option>
              <option value="literal">تطبیقی و دقیق جمله‌به‌جمله (برای مطالعه زبان تخصصی)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            متن انگلیسی مقاله یا فصل کتاب (یا آپلود فایل پی‌دی‌اف و عکس در پایین)
          </label>
          <textarea
            rows={5}
            dir="ltr"
            value={media.sourceText || ""}
            onChange={(e) =>
              setMedia((prev) => ({ ...prev, sourceText: e.target.value }))
            }
            placeholder="Paste English paper text, abstract, or textbook chapter here — or upload a PDF/image below..."
            className="w-full px-3.5 py-2.5 text-sm text-left bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white resize-y"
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
          disabled={isTranslating}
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
            disabled={isTranslating}
            onClick={() => void handleTranslate()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isTranslating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال ترجمه تخصصی و استخراج واژه‌نامه مقاله...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>ترجمه دوزبانه و تحلیل کامل مقاله</span>
              </>
            )}
          </button>

          {savedNotice && paper && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <BookmarkCheck className="w-4 h-4" />
              <span>در آرشیو و سوابق شما ذخیره شد</span>
            </span>
          )}
        </div>
      </div>

      {/* Translated Paper Workspace */}
      {paper && (
        <div className="space-y-5">
          {/* Header Banner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#0F4C81]">
                  {paper.fieldOrCourse}
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {paper.persianTitle}
                </h2>
                <p
                  dir="ltr"
                  className="text-xs text-slate-500 text-right font-medium"
                >
                  {paper.originalTitle}
                </p>
              </div>

              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleExportPdf()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{exportProgress || "در حال ساخت PDF..."}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود ترجمه و واژه‌نامه (PDF)</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-8">
              <span className="font-bold text-[#0F4C81]">خلاصه جامع: </span>
              <AcademicMarkdown content={paper.executiveSummary} inline />
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    id: "bilingual" as const,
                    label: `متن دوزبانه (${paper.paragraphs.length} بخش)`,
                    icon: Languages,
                  },
                  {
                    id: "analysis" as const,
                    label: "تحلیل ساختاری مقاله",
                    icon: ListChecks,
                  },
                  {
                    id: "glossary" as const,
                    label: `واژه‌نامه تخصصی (${paper.glossary.length})`,
                    icon: BookOpen,
                  },
                  {
                    id: "qa" as const,
                    label: "پرسش‌وپاسخ از دل مقاله",
                    icon: MessageSquare,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer ${
                        activeTab === tab.id
                          ? "bg-[#0F4C81] text-white border-[#0F4C81]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeTab === "bilingual" && (
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setBilingualView("side_by_side")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      bilingualView === "side_by_side"
                        ? "bg-white text-[#0F4C81] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>دوزبانه کنار هم</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBilingualView("persian_only")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      bilingualView === "persian_only"
                        ? "bg-white text-[#0F4C81] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                    <span>فقط ترجمه فارسی</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* TAB 1: Bilingual Aligned Paragraphs */}
          {activeTab === "bilingual" && (
            <div className="space-y-4">
              {paper.paragraphs.map((para, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-[#0F4C81]">
                      {idx + 1}. {para.sectionLabel}
                    </span>
                  </div>

                  <div
                    className={`grid gap-5 ${
                      bilingualView === "side_by_side"
                        ? "grid-cols-1 lg:grid-cols-2"
                        : "grid-cols-1"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-400">
                        ترجمه تخصصی فارسی
                      </div>
                      <div className="academic-prose text-sm text-slate-800 leading-8">
                        <AcademicMarkdown content={para.persianTranslation} />
                      </div>
                    </div>

                    {bilingualView === "side_by_side" && (
                      <div
                        dir="ltr"
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-left"
                      >
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                          Original English
                        </div>
                        <div className="text-xs sm:text-sm text-slate-700 leading-7">
                          <AcademicMarkdown content={para.originalEnglish} />
                        </div>
                      </div>
                    )}
                  </div>

                  {para.keyTakeaway && para.keyTakeaway.trim() && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-[#0F4C81] font-medium">
                      <span className="font-bold">برداشت کلیدی: </span>
                      <AcademicMarkdown content={para.keyTakeaway} inline />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 2: Structural Academic Analysis */}
          {activeTab === "analysis" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold text-[#0F4C81]">
                  مسئله اصلی و هدف مقاله
                </h3>
                <div className="text-xs sm:text-sm text-slate-700 leading-7">
                  <AcademicMarkdown content={paper.researchProblem} />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold text-[#0F4C81]">
                  روش‌شناسی و معماری علمی
                </h3>
                <div className="text-xs sm:text-sm text-slate-700 leading-7">
                  <AcademicMarkdown content={paper.methodologySummary} />
                </div>
              </div>

              <div className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-2.5">
                <h3 className="text-sm font-bold text-emerald-800 inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>یافته‌ها و دستاوردهای کلیدی</span>
                </h3>
                <ul className="list-disc pr-5 space-y-2 text-xs sm:text-sm text-slate-700">
                  {paper.keyFindings.map((f, i) => (
                    <li key={i} className="leading-7">
                      <AcademicMarkdown content={f} inline />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-2.5">
                <h3 className="text-sm font-bold text-amber-800">
                  نقاط قوت، محدودیت‌ها و نکات انتقادی
                </h3>
                <ul className="list-disc pr-5 space-y-2 text-xs sm:text-sm text-slate-700">
                  {paper.strengthsAndLimitations.map((s, i) => (
                    <li key={i} className="leading-7">
                      <AcademicMarkdown content={s} inline />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* TAB 3: Searchable Specialized Glossary */}
          {activeTab === "glossary" && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder="جست‌وجو در اصطلاحات انگلیسی یا فارسی..."
                  className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 font-bold text-slate-800">
                        اصطلاح انگلیسی
                      </th>
                      <th className="px-4 py-3 font-bold text-[#0F4C81]">
                        معادل تخصصی فارسی
                      </th>
                      <th className="px-4 py-3 font-bold text-slate-800">
                        کاربرد در همین مقاله
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGlossary.map((term, i) => (
                      <tr
                        key={i}
                        className="border-b border-slate-100 last:border-b-0 odd:bg-white even:bg-slate-50/40"
                      >
                        <td
                          dir="ltr"
                          className="px-4 py-3 font-mono font-semibold text-slate-900 text-left"
                        >
                          {term.englishTerm}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0F4C81]">
                          {term.persianEquivalent}
                        </td>
                        <td className="px-4 py-3 text-slate-700 leading-6">
                          {term.explanationInContext}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Direct Grounded Q&A on Paper */}
          {activeTab === "qa" && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  "نویسندگان این مقاله دقیقاً چه مشکلی را حل کرده‌اند؟",
                  "مهم‌ترین فرمول یا روش این متن را خیلی ساده توضیح بده.",
                  "چطور می‌توانم از یافته‌های این مقاله در ارائه کلاسی استفاده کنم؟",
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isAskingQa}
                    onClick={() => void handleAskPaper(q)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/6 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/12 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {qaHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="text-xs font-bold text-[#0F4C81]">
                      پرسش شما: {item.question}
                    </div>
                    <div className="academic-prose text-xs sm:text-sm text-slate-800 leading-7">
                      <AcademicMarkdown content={item.answer} />
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskPaper();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="هر سوالی درباره این مقاله یا فرمول‌هایش دارید به فارسی بپرسید..."
                  className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isAskingQa || !qaInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] disabled:opacity-50 cursor-pointer"
                >
                  {isAskingQa ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>پرسیدن</span>
                </button>
              </form>
            </div>
          )}

          {/* Offscreen A4 PDF Print Stage */}
          <div className="fixed left-[-20000px] top-0 pointer-events-none">
            <div ref={pdfRef} className="pdf-export-stage space-y-5 p-4">
              <div
                data-pdf-block
                className="border-b-2 border-[#0F4C81] pb-4 space-y-1.5"
              >
                <div className="text-xs font-bold text-[#0F4C81]">
                  ترجمه تخصصی دانش‌یار · {paper.fieldOrCourse}
                </div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {paper.persianTitle}
                </h1>
                <p dir="ltr" className="text-xs text-slate-500 text-right">
                  {paper.originalTitle}
                </p>
              </div>

              <div
                data-pdf-block
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs leading-7"
              >
                <div className="font-bold text-[#0F4C81]">خلاصه جامع مقاله</div>
                <AcademicMarkdown content={paper.executiveSummary} />
              </div>

              {paper.paragraphs.map((p, i) => (
                <div
                  key={i}
                  data-pdf-block
                  className="space-y-2 pb-3 border-b border-slate-200"
                >
                  <h2 className="text-sm font-bold text-[#0F4C81]">
                    {i + 1}. {p.sectionLabel}
                  </h2>
                  <div className="academic-prose text-xs leading-7">
                    <AcademicMarkdown content={p.persianTranslation} />
                  </div>
                  {p.keyTakeaway && (
                    <div className="text-[11px] font-semibold text-slate-600">
                      نکته کلیدی: {p.keyTakeaway}
                    </div>
                  )}
                </div>
              ))}

              {paper.glossary.length > 0 && (
                <div data-pdf-block className="space-y-2 pt-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    واژه‌نامه تخصصی مقاله
                  </h2>
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="p-2 border border-slate-200 text-right">
                          اصطلاح انگلیسی
                        </th>
                        <th className="p-2 border border-slate-200 text-right">
                          معادل فارسی
                        </th>
                        <th className="p-2 border border-slate-200 text-right">
                          توضیح
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paper.glossary.map((g, i) => (
                        <tr key={i}>
                          <td
                            dir="ltr"
                            className="p-2 border border-slate-200 text-left font-mono"
                          >
                            {g.englishTerm}
                          </td>
                          <td className="p-2 border border-slate-200 font-bold">
                            {g.persianEquivalent}
                          </td>
                          <td className="p-2 border border-slate-200">
                            {g.explanationInContext}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
