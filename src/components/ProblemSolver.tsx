import { useEffect, useState } from "react";
import { Calculator, Loader2, Send, CheckCircle2, Printer } from "lucide-react";
import { AcademicLevel, AttachedMedia, SolutionData } from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";

interface ProblemSolverProps {
  initialData?: SolutionData | null;
  onSaveItem: (title: string, subtitle: string, data: SolutionData) => void;
}

export function ProblemSolver({ initialData, onSaveItem }: ProblemSolverProps) {
  const [problemText, setProblemText] = useState("");
  const [courseHint, setCourseHint] = useState("");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [solution, setSolution] = useState<SolutionData | null>(
    initialData || null
  );
  const [isSolving, setIsSolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [followUpInput, setFollowUpInput] = useState("");
  const [followUpThreads, setFollowUpThreads] = useState<
    Array<{ q: string; a: string }>
  >([]);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);

  useEffect(() => {
    if (initialData) {
      setSolution(initialData);
      setFollowUpThreads([]);
    }
  }, [initialData]);

  const handleSolve = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (!problemText.trim() && attachedImages.length === 0) {
      setErrorMsg("لطفاً صورت مسئله را بنویسید یا عکس سوال را ارسال کنید.");
      return;
    }
    setIsSolving(true);
    setErrorMsg(null);
    setFollowUpThreads([]);

    try {
      const res = await fetch("/api/ai/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemText: problemText.trim(),
          courseHint: courseHint.trim(),
          academicLevel,
          images: attachedImages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در حل مسئله");
      }
      setSolution(data);
      onSaveItem(
        data.title,
        `${courseHint.trim() || "حل گام‌به‌گام"} · ${data.steps.length} مرحله`,
        data
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور"
      );
    } finally {
      setIsSolving(false);
    }
  };

  const handleAskFollowUp = async () => {
    if (!followUpInput.trim() || !solution) return;
    const question = followUpInput.trim();
    setIsAskingFollowUp(true);
    setErrorMsg(null);

    try {
      const context = `صورت مسئله: ${solution.restatedProblem}\nراهبرد: ${solution.strategyOverview}\nگام‌ها:\n${solution.steps
        .map(
          (s) =>
            `گام ${s.stepNumber} (${s.title}): ${s.explanation} ${s.mathExpression || ""}`
        )
        .join("\n")}\nپاسخ نهایی: ${solution.finalAnswer}`;

      const res = await fetch("/api/ai/solve-followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemContext: context,
          followUpQuestion: question,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در پاسخ به سوال تکمیلی");
      }
      setFollowUpThreads((prev) => [...prev, { q: question, a: data.answer }]);
      setFollowUpInput("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارسال سوال تکمیلی"
      );
    } finally {
      setIsAskingFollowUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              حل گام‌به‌گام مسائل و تمرین‌های دانشگاهی
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              صورت سوال را بنویسید، ویس بفرستید یا عکس دست‌خط و برگه تمرین را آپلود کنید تا روش حل کامل مرحله‌به‌مرحله را دریافت کنید.
            </p>
          </div>
          {solution && (
            <button
              type="button"
              onClick={() => {
                setSolution(null);
                setFollowUpThreads([]);
              }}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              حل مسئله جدید
            </button>
          )}
        </div>

        {!solution && (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                صورت مسئله یا سوال
              </label>
              <textarea
                rows={4}
                value={problemText}
                onChange={(e) => setProblemText(e.target.value)}
                placeholder="مثلاً: حل یک مسئله حرکت پرتابی از فیزیک هالیدی، محاسبه انتگرال یا معادله دیفرانسیل، تحلیل مدار RLC یا تحلیل پیچیدگی الگوریتم..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نام درس (اختیاری)
                </label>
                <input
                  type="text"
                  value={courseHint}
                  onChange={(e) => setCourseHint(e.target.value)}
                  placeholder="مثلاً: فیزیک ۱، ریاضی عمومی، معادلات دیفرانسیل، مدارهای الکتریکی یا استاتیک"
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

            <MultimodalComposer
              media={media}
              onMediaChange={setMedia}
              onTranscriptReceived={(text) =>
                setProblemText((prev) => (prev ? `${prev} ${text}` : text))
              }
              onSourceTextImported={(text) =>
                setProblemText((prev) => (prev ? `${prev}\n${text}` : text))
              }
              disabled={isSolving}
            />

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSolving}
                onClick={handleSolve}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSolving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال تحلیل و حل گام‌به‌گام...</span>
                  </>
                ) : (
                  <>
                    <Calculator className="w-4 h-4" />
                    <span>حل گام‌به‌گام مسئله</span>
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

      {solution && (
        <div className="space-y-6">
          <div className="no-print flex items-center justify-between bg-white border border-slate-200 rounded-xl px-5 py-3.5">
            <span className="text-xs text-slate-600 tabular-nums">
              راه‌حل تدوین‌شده در {solution.steps.length} گام
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>چاپ / ذخیره PDF راه‌حل</span>
            </button>
          </div>

          <article className="print-sheet bg-white border border-slate-200 rounded-2xl p-7 sm:p-10 md:p-12 space-y-10">
            <header className="pb-6 border-b-2 border-slate-200 space-y-4">
              <h2 className="print-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                {solution.title}
              </h2>
              <div className="text-[15.5px] leading-[2.05] text-slate-800">
                <AcademicMarkdown content={solution.restatedProblem} />
              </div>
              {solution.givenData.length > 0 && (
                <div className="pt-3 space-y-2">
                  <p className="text-xs font-bold text-slate-500">
                    داده‌ها و مفروضات مسئله:
                  </p>
                  <ul className="space-y-2.5 pr-5 list-disc text-[15px] leading-[1.95] text-slate-700">
                    {solution.givenData.map((item, i) => (
                      <li key={i}>
                        <AcademicMarkdown content={item} inline />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </header>

            <section className="print-break-inside-avoid bg-slate-50/90 border border-slate-200/70 rounded-xl p-6 space-y-3">
              <h3 className="print-heading text-xs font-bold text-[#0F4C81]">
                راهبرد و ایده اصلی حل
              </h3>
              <div className="text-[15.5px] leading-[2.05] text-slate-800">
                <AcademicMarkdown content={solution.strategyOverview} />
              </div>
            </section>

            <section className="space-y-5">
              <h3 className="print-heading text-base font-bold text-slate-900">
                مراحل تشریحی حل
              </h3>
              <div className="divide-y divide-slate-200/80">
                {solution.steps.map((step) => (
                  <div
                    key={step.stepNumber}
                    className="print-break-inside-avoid py-7 first:pt-2 last:pb-0 space-y-4"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold text-[#0F4C81] bg-[#0F4C81]/8 px-2.5 py-1 rounded-md tabular-nums">
                        گام {step.stepNumber}
                      </span>
                      <h4 className="text-base font-bold text-slate-900">
                        {step.title}
                      </h4>
                    </div>
                    <div className="text-[15.5px] leading-[2.1] text-slate-700">
                      <AcademicMarkdown content={step.explanation} />
                    </div>
                    {step.mathExpression && (
                      <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl px-6 py-4">
                        <AcademicMarkdown content={step.mathExpression} displayMath />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="print-break-inside-avoid bg-emerald-50/75 border border-emerald-200/80 rounded-xl p-6 sm:p-7 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                <span>پاسخ نهایی</span>
              </div>
              <div className="text-base sm:text-lg font-semibold leading-[2] text-slate-900">
                <AcademicMarkdown content={solution.finalAnswer} />
              </div>
            </section>

            {(solution.alternativeMethod || solution.professorRecommendation) && (
              <section className="print-break-inside-avoid bg-[#0F4C81]/5 border border-[#0F4C81]/15 rounded-xl p-6 sm:p-7 space-y-5">
                {solution.alternativeMethod && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-[#0F4C81]">
                      روش حل دوم (متفاوت) · {solution.alternativeMethod.methodTitle}
                    </h3>
                    <div className="text-[15px] text-slate-800 leading-[2.05]">
                      <AcademicMarkdown content={solution.alternativeMethod.explanation} />
                    </div>
                  </div>
                )}
                {solution.professorRecommendation && (
                  <div className="pt-4 border-t border-[#0F4C81]/15 text-sm text-slate-800 leading-[1.95]">
                    <span className="font-bold text-[#0F4C81] ml-1.5">
                      پیشنهاد استاد برای امتحان:
                    </span>
                    <AcademicMarkdown
                      content={solution.professorRecommendation}
                      inline
                      className="text-sm"
                    />
                  </div>
                )}
              </section>
            )}

            <footer className="print-break-inside-avoid grid grid-cols-1 md:grid-cols-2 gap-6 pt-3">
              <div className="p-6 bg-amber-50/70 border border-amber-200/70 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-amber-900">
                  خطای رایج دانشجویان در این تیپ سوال
                </p>
                <div className="text-amber-950 text-sm leading-[1.95]">
                  <AcademicMarkdown content={solution.commonPitfall} />
                </div>
              </div>
              <div className="p-6 bg-slate-50/90 border border-slate-200/80 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-slate-800">
                  روش راستی‌آزمایی و چک کردن جواب
                </p>
                <div className="text-slate-700 text-sm leading-[1.95]">
                  <AcademicMarkdown content={solution.verificationNote} />
                </div>
              </div>
            </footer>
          </article>

          <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              ابهام در یکی از گام‌ها دارید؟ همین‌جا بپرسید
            </h3>

            {followUpThreads.length > 0 && (
              <div className="space-y-3">
                {followUpThreads.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                  >
                    <p className="text-xs font-bold text-[#0F4C81]">
                      پرسش شما: {item.q}
                    </p>
                    <div className="text-sm text-slate-800">
                      <AcademicMarkdown content={item.a} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              <input
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAskFollowUp();
                  }
                }}
                placeholder="مثلاً: چرا در گام ۲ از این فرمول استفاده کردیم یا اگر علامت منفی بود چه می‌شد؟"
                className="flex-1 min-w-[240px] px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <button
                type="button"
                disabled={isAskingFollowUp || !followUpInput.trim()}
                onClick={handleAskFollowUp}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-50 cursor-pointer"
              >
                {isAskingFollowUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>ارسال سوال تکمیلی</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
