import { useEffect, useRef, useState } from "react";
import { Download, Layers, Loader2, Printer, RotateCw } from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ModuleLaunchPreset,
  SummaryData,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { exportElementToPdf } from "../utils/pdfExporter";

interface SummarizerProps {
  initialData?: SummaryData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveItem: (title: string, subtitle: string, data: SummaryData) => void;
}

export function Summarizer({
  initialData,
  launchPreset,
  onSaveItem,
}: SummarizerProps) {
  const [content, setContent] = useState("");
  const [textbook, setTextbook] = useState("");
  const [style, setStyle] = useState("خلاصه مفهومی ساختاریافته");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [summary, setSummary] = useState<SummaryData | null>(
    initialData || null
  );
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const printSheetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setSummary(initialData);
      setFlippedCards({});
    }
  }, [initialData]);

  useEffect(() => {
    if (launchPreset) {
      setSummary(null);
      setContent(
        launchPreset.extraNotes
          ? `${launchPreset.topic}\n${launchPreset.extraNotes}`
          : launchPreset.topic
      );
      setTextbook(launchPreset.textbook);
      setFlippedCards({});
      setErrorMsg(null);
    }
  }, [launchPreset]);

  const handleGenerate = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (!content.trim() && attachedImages.length === 0) {
      setErrorMsg("لطفاً متن، مبحث یا تصاویری از صفحات کتاب/جزوه وارد کنید.");
      return;
    }
    setIsGenerating(true);
    setErrorMsg(null);
    setFlippedCards({});

    try {
      const res = await fetch("/api/ai/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.trim(),
          textbook: textbook.trim(),
          style,
          academicLevel,
          images: attachedImages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در خلاصه‌سازی");
      }
      setSummary(data);
      onSaveItem(
        data.title,
        `${data.subject} · ${data.readingMinutes} دقیقه مطالعه`,
        data
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!summary || !printSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setErrorMsg(null);
    try {
      await exportElementToPdf({
        element: printSheetRef.current,
        fileName: `${summary.subject || "summary"}-${summary.title}`,
        headerTitle: summary.title,
        headerSubtitle: `${summary.subject} · خلاصه درس`,
      });
    } catch (err) {
      console.error("Summary PDF export failed:", err);
      setErrorMsg("خطا در ساخت فایل PDF. لطفاً دوباره امتحان کنید.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              خلاصه‌ساز درسی و استخراج نکات کلیدی
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              متن طولانی کتاب، فصل درس، نظم و نثر یا عکس صفحات جزوه را وارد کنید تا خلاصه ساختاریافته، واژگان و قواعد کلیدی و فلش‌کارت مرور بسازد.
            </p>
          </div>
          {summary && (
            <button
              type="button"
              onClick={() => setSummary(null)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              خلاصه‌سازی جدید
            </button>
          )}
        </div>

        {!summary && (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                متن کتاب، جزوه یا مبحث مورد نظر
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="متن درس را اینجا جای‌گذاری کنید یا عنوان فصل و نکات اصلی مورد نظرتان را بنویسید (یا عکس صفحات کتاب/جزوه را ضمیمه کنید)..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  کتاب مبنا / نام درس (اختیاری)
                </label>
                <input
                  type="text"
                  value={textbook}
                  onChange={(e) => setTextbook(e.target.value)}
                  placeholder="مثلاً: فیزیک پایه ۱ هالیدی، ریاضی توماس، مدار سادیکو یا زیست‌شناسی کمبل"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  سبک خلاصه‌سازی
                </label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="خلاصه مفهومی ساختاریافته">
                    خلاصه مفهومی ساختاریافته
                  </option>
                  <option value="مرور سریع شب امتحان">
                    مرور سریع شب امتحان (فوق‌فشرده)
                  </option>
                  <option value="تاکید بر تعاریف، قضایا و فرمول‌ها">
                    تاکید بر تعاریف، قواعد، قضایا و فرمول‌ها
                  </option>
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

            <MultimodalComposer
              media={media}
              onMediaChange={setMedia}
              onTranscriptReceived={(text) =>
                setContent((prev) => (prev ? `${prev}\n${text}` : text))
              }
              onSourceTextImported={(text) =>
                setContent((prev) => (prev ? `${prev}\n${text}` : text))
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
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال استخراج و خلاصه‌سازی...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>تولید خلاصه درس</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {errorMsg && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        )}
      </section>

      {summary && (
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3.5">
            <span className="text-xs text-slate-600 tabular-nums">
              زمان تقریبی مرور: {summary.readingMinutes} دقیقه
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ</span>
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-60 cursor-pointer"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال ساخت PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود مستقیم فایل PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <article
            ref={printSheetRef}
            className="print-sheet bg-white border border-slate-200 rounded-2xl p-7 sm:p-10 md:p-12 space-y-8"
          >
            <header
              data-pdf-block
              className="border-t-4 border-t-[#0F4C81] pt-5 pb-6 border-b-2 border-slate-200 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0F4C81]">
                <span>{summary.subject}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-slate-500">
                  {summary.readingMinutes} دقیقه مطالعه
                </span>
              </div>
              <h2 className="print-heading text-2xl font-extrabold text-slate-900 leading-snug">
                {summary.title}
              </h2>
              <p className="text-[15.5px] leading-[2] text-slate-700 pt-1">
                {summary.executiveOverview}
              </p>
            </header>

            <div className="divide-y divide-slate-200/80">
              {summary.sections.map((sec, idx) => (
                <section
                  key={idx}
                  data-pdf-block
                  className="py-7 first:pt-0 last:pb-0 space-y-4"
                >
                  <h3 className="print-heading text-base font-bold text-slate-900">
                    <span className="text-[#0F4C81] ml-1.5 tabular-nums">
                      {idx + 1}.
                    </span>
                    {sec.heading}
                  </h3>
                  <ul className="space-y-3.5 pr-5 list-disc text-[15px] leading-[2.25] text-slate-800">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>
                        <AcademicMarkdown content={b} inline />
                      </li>
                    ))}
                  </ul>
                  {sec.highlightNote && (
                    <div className="print-break-inside-avoid bg-slate-50/90 border border-slate-200/80 border-r-4 border-r-[#0F4C81] rounded-xl px-5 py-4 text-sm leading-[2.3] text-slate-700">
                      <span className="font-bold text-[#0F4C81] ml-1.5">
                        جمع‌بندی بخش:
                      </span>
                      <AcademicMarkdown content={sec.highlightNote} inline />
                    </div>
                  )}
                </section>
              ))}
            </div>

            {summary.keyFormulasAndTerms.length > 0 && (
              <section
                data-pdf-block
                className="space-y-4 pt-4 border-t border-slate-200"
              >
                <h3 className="print-heading text-base font-bold text-slate-900">
                  واژگان، تعاریف و فرمول‌های کلیدی
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {summary.keyFormulasAndTerms.map((item, i) => (
                    <div
                      key={i}
                      className="print-break-inside-avoid p-5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2.5"
                    >
                      <p className="text-xs font-bold text-[#0F4C81]">
                        {item.term}
                      </p>
                      <div className="text-[15px] leading-[2.15] text-slate-800">
                        <AcademicMarkdown content={item.definitionOrFormula} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {summary.examTraps && summary.examTraps.length > 0 && (
              <section
                data-pdf-block
                className="print-break-inside-avoid bg-amber-50/80 border border-amber-200/80 border-r-4 border-r-amber-500 rounded-xl p-6 space-y-3"
              >
                <h3 className="print-heading text-sm font-bold text-amber-950">
                  دام‌های امتحانی و اشتباهات رایج این مبحث
                </h3>
                <ul className="space-y-3 pr-5 list-disc text-sm leading-[2.25] text-amber-950">
                  {summary.examTraps.map((trap, i) => (
                    <li key={i}>
                      <AcademicMarkdown content={trap} inline />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {summary.flashcards.length > 0 && (
              <section className="no-print space-y-4 pt-5 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">
                    فلش‌کارت‌های مرور فعال (برای دیدن پاسخ کلیک کنید)
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {summary.flashcards.length} کارت
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {summary.flashcards.map((card, idx) => {
                    const isFlipped = Boolean(flippedCards[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFlippedCards((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        className={`text-right p-5 rounded-xl border transition-colors min-h-[118px] flex flex-col justify-between cursor-pointer ${
                          isFlipped
                            ? "bg-[#0F4C81]/5 border-[#0F4C81]/40"
                            : "bg-white border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                          <span>
                            {isFlipped ? "پاسخ کارت" : `پرسش ${idx + 1}`}
                          </span>
                          <RotateCw className="w-3.5 h-3.5" />
                        </div>
                        <div className="text-sm font-medium text-slate-900">
                          <AcademicMarkdown
                            content={isFlipped ? card.back : card.front}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
