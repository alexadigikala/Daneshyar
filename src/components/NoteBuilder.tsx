import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Printer,
  Download,
  Copy,
  Check,
  Loader2,
  BookOpen,
  Compass,
  PenTool,
  ListChecks,
  HelpCircle,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ModuleLaunchPreset,
  NoteExerciseItem,
  NoteSection,
  NoteSectionPlan,
  NotesData,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { exportElementToPdf } from "../utils/pdfExporter";

interface NoteBuilderProps {
  initialData?: NotesData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveItem: (title: string, subtitle: string, data: NotesData) => void;
}

function sanitizeClientSvg(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return "";
  return match[0]
    .replace(
      /<(script|foreignObject|iframe|object|embed|link|style|image)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ""
    )
    .replace(
      /<(script|foreignObject|iframe|object|embed|link|style|image)\b[^>]*\/?>/gi,
      ""
    )
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*')/gi, (attr) =>
      /^[^=]+=\s*["']\s*#/i.test(attr) ? attr : ""
    );
}

function toPersianNumber(n: number): string {
  const digits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(n).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function NoteBuilder({
  initialData,
  launchPreset,
  onSaveItem,
}: NoteBuilderProps) {
  const [courseName, setCourseName] = useState("");
  const [topic, setTopic] = useState("");
  const [textbook, setTextbook] = useState("");
  const [depth, setDepth] = useState("جامع و تشریحی");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [extraInstructions, setExtraInstructions] = useState("");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [notes, setNotes] = useState<NotesData | null>(initialData || null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState("");
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfProgressText, setPdfProgressText] = useState("");
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const printSheetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (initialData) {
      setNotes(initialData);
    }
  }, [initialData]);

  useEffect(() => {
    if (launchPreset) {
      setNotes(null);
      setCourseName(launchPreset.courseName || "");
      setTopic(launchPreset.topic);
      setTextbook(launchPreset.textbook);
      if (launchPreset.extraNotes) {
        setExtraInstructions(launchPreset.extraNotes.trim());
      }
      setErrorMsg(null);
    }
  }, [launchPreset]);

  const estimatedPages = useMemo(() => {
    if (!notes) return 0;
    let totalScore = 2; // cover + preface + objectives
    for (const sec of notes.sections) {
      const words = (sec.bodyMarkdown || "").split(/\s+/).filter(Boolean).length;
      const examplesCount =
        (sec.workedExamples?.length || 0) + (sec.workedExample ? 1 : 0);
      totalScore +=
        1.2 +
        words / 360 +
        (sec.formalProof ? 0.9 : 0) +
        (sec.diagram ? 0.55 : 0) +
        (sec.keyFormulas?.length ? 0.45 : 0) +
        examplesCount * 0.65;
    }
    if (notes.formulaSheet?.length) totalScore += 1.2;
    if (notes.recommendedExercises?.length) {
      totalScore += Math.max(1, notes.recommendedExercises.length * 0.25);
    }
    return Math.max(2, Math.round(totalScore));
  }, [notes]);

  const handleGenerate = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (!topic.trim() && attachedImages.length === 0) {
      setErrorMsg("لطفاً مبحث جزوه یا تصاویری از تخته/اسلاید وارد کنید.");
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setGenerationProgress(8);
    setGenerationStatus("در حال طراحی سرفصل جامع، اثبات‌ها و نقشه نمودارهای فصل...");

    try {
      // Step 1: Build comprehensive textbook blueprint
      const outlineRes = await fetch("/api/ai/notes-outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseName: courseName.trim(),
          topic: topic.trim(),
          textbook: textbook.trim(),
          depth,
          academicLevel,
          extraInstructions: extraInstructions.trim(),
          images: attachedImages,
        }),
      });
      const outlineData = await outlineRes.json();
      if (!outlineRes.ok) {
        throw new Error(outlineData.error || "خطا در طراحی ساختار جزوه");
      }

      const sectionPlans: NoteSectionPlan[] = Array.isArray(
        outlineData.sectionPlans
      )
        ? outlineData.sectionPlans
        : [];
      const totalSteps = sectionPlans.length + 2;

      let workingNotes: NotesData = {
        title: outlineData.title || topic.trim() || "جزوه جامع دانشگاهی",
        courseName: outlineData.courseName || courseName.trim() || "درس تخصصی",
        textbookRef:
          outlineData.textbookRef || textbook.trim() || "منابع مرجع دانشگاهی",
        sessionLabel: outlineData.sessionLabel || `جزوه جامع (${depth})`,
        chapterPreface: outlineData.chapterPreface || "",
        prerequisitesReview: Array.isArray(outlineData.prerequisitesReview)
          ? outlineData.prerequisitesReview
          : [],
        learningObjectives: Array.isArray(outlineData.learningObjectives)
          ? outlineData.learningObjectives
          : [],
        sectionPlans,
        sections: [],
        formulaSheet: [],
        summaryChecklist: [],
        recommendedExercises: [],
      };

      setNotes(workingNotes);
      setGenerationProgress(Math.round((1 / totalSteps) * 100));

      // Step 2: Generate each section in waves of 2 with formal proofs, SVG diagrams, and graded examples
      const allHeadings = sectionPlans.map(
        (p) => `بخش ${p.sectionNumber}: ${p.heading}`
      );
      const collectedSections: NoteSection[] = [];
      let completedCount = 0;

      const buildSection = async (
        plan: NoteSectionPlan,
        previousSummary: string
      ): Promise<NoteSection> => {
        const secRes = await fetch("/api/ai/notes-section", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseName: workingNotes.courseName,
            topic: topic.trim(),
            textbook: workingNotes.textbookRef,
            depth,
            academicLevel,
            extraInstructions: extraInstructions.trim(),
            noteTitle: workingNotes.title,
            sectionPlan: plan,
            allSectionHeadings: allHeadings,
            previousSectionsSummary: previousSummary,
            images: attachedImages.slice(0, 3),
          }),
        });
        const secData = await secRes.json();
        if (!secRes.ok) {
          throw new Error(
            secData.error || `خطا در نگارش بخش ${plan.sectionNumber}`
          );
        }
        return secData as NoteSection;
      };

      for (let i = 0; i < sectionPlans.length; i += 2) {
        const batch = sectionPlans.slice(i, i + 2);
        const batchLabels = batch
          .map((b) => `بخش ${toPersianNumber(b.sectionNumber)}`)
          .join(" و ");
        setGenerationStatus(
          `در حال نگارش ${batchLabels} از ${toPersianNumber(
            sectionPlans.length
          )} (توضیح مشروح، اثبات کامل، رسم نمودار و حل مثال‌ها)...`
        );

        const prevSummary = collectedSections
          .map((s, idx) => `${idx + 1}. ${s.heading}`)
          .join(" | ");

        const results = await Promise.all(
          batch.map((plan) => buildSection(plan, prevSummary))
        );

        collectedSections.push(...results);
        completedCount += results.length;

        workingNotes = {
          ...workingNotes,
          sections: [...collectedSections],
        };
        setNotes(workingNotes);
        setGenerationProgress(
          Math.min(92, Math.round(((1 + completedCount) / totalSteps) * 100))
        );
      }

      // Step 3: Build closing Formula Sheet, Mastery Checklist, and 10 Graded Exercises
      setGenerationStatus(
        "در حال تدوین فرمول‌نامه مرور سریع، چک‌لیست و ۱۰ تمرین درجه‌بندی‌شده با پاسخ..."
      );
      const appRes = await fetch("/api/ai/notes-appendix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseName: workingNotes.courseName,
          topic: topic.trim(),
          textbook: workingNotes.textbookRef,
          academicLevel,
          sectionHeadings: allHeadings,
          extraInstructions: extraInstructions.trim(),
        }),
      });
      const appData = await appRes.json();
      if (!appRes.ok) {
        throw new Error(appData.error || "خطا در تدوین بخش جمع‌بندی پایانی");
      }

      workingNotes = {
        ...workingNotes,
        formulaSheet: Array.isArray(appData.formulaSheet)
          ? appData.formulaSheet
          : [],
        summaryChecklist: Array.isArray(appData.summaryChecklist)
          ? appData.summaryChecklist
          : [],
        recommendedExercises: Array.isArray(appData.recommendedExercises)
          ? appData.recommendedExercises
          : [],
      };

      setNotes(workingNotes);
      setGenerationProgress(100);
      setGenerationStatus("");

      onSaveItem(
        workingNotes.title,
        `${workingNotes.courseName} · ${workingNotes.textbookRef}`,
        workingNotes
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyMarkdown = () => {
    if (!notes) return;
    const textParts = [
      `# ${notes.title}`,
      `${notes.courseName} | ${notes.textbookRef}`,
      "",
      notes.chapterPreface ? `## پیش‌گفتار فصل\n${notes.chapterPreface}\n` : "",
      "## اهداف یادگیری",
      ...notes.learningObjectives.map((o) => `- ${o}`),
      "",
      ...notes.sections.flatMap((s, sIdx) => {
        const examples =
          s.workedExamples && s.workedExamples.length > 0
            ? s.workedExamples
            : s.workedExample
            ? [s.workedExample]
            : [];
        return [
          `## ${sIdx + 1}. ${s.heading}`,
          s.bodyMarkdown,
          s.formalProof
            ? [
                `### اثبات: ${s.formalProof.proofTitle}`,
                s.formalProof.assumptions
                  ? `فرضیات: ${s.formalProof.assumptions}`
                  : "",
                ...s.formalProof.steps.map(
                  (st, k) =>
                    `${k + 1}. ${st.stepTitle}: ${st.explanation} ${
                      st.mathExpression || ""
                    }`
                ),
                s.formalProof.conclusion
                  ? `نتیجه: ${s.formalProof.conclusion}`
                  : "",
              ]
                .filter(Boolean)
                .join("\n")
            : "",
          s.keyFormulas?.length
            ? s.keyFormulas
                .map(
                  (f) =>
                    `**${f.name}:**\n${f.formulaLatex}\n${f.variablesAndConditions}`
                )
                .join("\n\n")
            : s.keyFormulaLatex
            ? `\n${s.keyFormulaLatex}\n`
            : "",
          ...examples.map((ex, idx) =>
            [
              `**مثال حل‌شده ${idx + 1}${ex.title ? ` (${ex.title})` : ""}:** ${
                ex.problem
              }`,
              ex.givenAndStrategy ? `**داده‌ها و راهبرد:** ${ex.givenAndStrategy}` : "",
              `**حل تشریحی:** ${ex.solution}`,
              ex.alternativeMethod
                ? `**روش حل دوم:** ${ex.alternativeMethod}`
                : "",
              ex.verificationOrTakeaway
                ? `**بررسی پاسخ:** ${ex.verificationOrTakeaway}`
                : "",
            ]
              .filter(Boolean)
              .join("\n\n")
          ),
          s.commonMistake ? `**دام امتحانی و اشتباه رایج:** ${s.commonMistake}` : "",
          s.examTip ? `**پیشنهاد و نکته استاد:** ${s.examTip}` : "",
          "",
        ];
      }),
      notes.recommendedExercises.length > 0
        ? [
            "## تمرین‌های پیشنهادی",
            ...notes.recommendedExercises.map((ex, idx) =>
              typeof ex === "string"
                ? `${idx + 1}. ${ex}`
                : `${idx + 1}. ${ex.problem}\n   پاسخ: ${ex.finalAnswer}`
            ),
          ].join("\n")
        : "",
    ];
    void navigator.clipboard.writeText(textParts.filter(Boolean).join("\n"));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = async () => {
    if (!notes || !printSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfProgressText("در حال آماده‌سازی صفحات...");
    setErrorMsg(null);
    try {
      await exportElementToPdf({
        element: printSheetRef.current,
        fileName: `${notes.courseName || "notes"}-${notes.title}`,
        headerTitle: notes.title,
        headerSubtitle: `${notes.courseName} · ${notes.sessionLabel || ""}`.trim(),
        onProgress: (completed, total) => {
          setPdfProgressText(
            `در حال ساخت PDF (${toPersianNumber(completed)} از ${toPersianNumber(
              total
            )})`
          );
        },
      });
    } catch (err) {
      console.error("PDF export failed:", err);
      setErrorMsg("خطا در ساخت فایل PDF. لطفاً دوباره امتحان کنید.");
    } finally {
      setIsExportingPdf(false);
      setPdfProgressText("");
    }
  };

  const formulaSheetChunks = useMemo(
    () => chunkArray(notes?.formulaSheet || [], 4),
    [notes?.formulaSheet]
  );

  const exerciseChunks = useMemo(
    () => chunkArray(notes?.recommendedExercises || [], 2),
    [notes?.recommendedExercises]
  );

  return (
    <div className="space-y-6">
      <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              جزوه‌ساز مرجع دانشگاهی و خروجی PDF (۲۰ تا ۳۰ صفحه)
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              مبحث، کتاب مبنا یا عکس‌های تخته و جزوه را بدهید تا یک جزوه کامل و کتابی همراه با اثبات‌های گام‌به‌گام، شکل‌ها و نمودارهای فنی، ده‌ها مثال حل‌شده و بانک تمرین تدوین شود.
            </p>
          </div>
          {notes && !isGenerating && (
            <button
              type="button"
              onClick={() => setNotes(null)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              تدوین جزوه جدید
            </button>
          )}
        </div>

        {!notes && !isGenerating && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نام درس
                </label>
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="مثلاً: فیزیک پایه ۱، ریاضی عمومی ۱، مدارهای الکتریکی یا شیمی عمومی"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  مبحث یا فصل جزوه
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="مثلاً: قوانین نیوتن و اصطکاک، اعداد مختلط، حد و پیوستگی یا مدارهای RLC"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  کتاب مبنا / فصل مرجع
                </label>
                <input
                  type="text"
                  value={textbook}
                  onChange={(e) => setTextbook(e.target.value)}
                  placeholder="مثلاً: فیزیک هالیدی، ریاضی توماس، مدار سادیکو یا مکانیک سیالات وایت"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  ساختار و حجم جزوه
                </label>
                <select
                  value={depth}
                  onChange={(e) => setDepth(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                >
                  <option value="جامع و تشریحی">
                    جامع و تشریحی (۲۰ تا ۳۰ صفحه · کتابی + اثبات + شکل)
                  </option>
                  <option value="جمع‌بندی پیشرفته امتحانی">
                    پیشرفته امتحانی (اثبات + مسائل چالشی و دام‌ها)
                  </option>
                  <option value="استاندارد کلاسی">
                    استاندارد کلاسی (۵ بخش فشرده و کاربردی)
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  تاکیدات یا نکات استاد (اختیاری)
                </label>
                <input
                  type="text"
                  value={extraInstructions}
                  onChange={(e) => setExtraInstructions(e.target.value)}
                  placeholder="مثلاً: با اثبات کامل قضایا، نمودارهای نیرو و مسائل امتحانی متنوع"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <MultimodalComposer
              media={media}
              onMediaChange={setMedia}
              onTranscriptReceived={(text) =>
                setTopic((prev) => (prev ? `${prev} ${text}` : text))
              }
              onSourceTextImported={(text) =>
                setExtraInstructions((prev) =>
                  prev ? `${prev}\n${text}` : text
                )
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
                <FileText className="w-4 h-4" />
                <span>تدوین جزوه کامل و حرفه‌ای (۲۰–۳۰ صفحه)</span>
              </button>
            </div>
          </>
        )}

        {isGenerating && (
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <Loader2 className="w-4 h-4 text-[#0F4C81] animate-spin shrink-0" />
                <span>{generationStatus || "در حال نگارش جزوه مرجع..."}</span>
              </div>
              <span className="text-xs font-bold text-[#0F4C81] tabular-nums">
                {toPersianNumber(generationProgress)}٪
              </span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0F4C81] transition-all duration-500"
                style={{ width: `${generationProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              بخش‌های آماده به‌محض تکمیل زیر همین کادر نمایش داده می‌شوند. لطفاً تا پایان تدوین همه بخش‌ها صبر کنید.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        )}
      </section>

      {notes && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3.5">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>پیش‌نمایش استاندارد A4</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-slate-700">
                {toPersianNumber(notes.sections.length)} بخش کامل (حدود{" "}
                {toPersianNumber(estimatedPages)} صفحه چاپی)
              </span>
              <span aria-hidden="true">·</span>
              <span>شامل اثبات، نمودار و تمرین‌های درجه‌بندی‌شده</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? "کپی شد" : "کپی متن جزوه"}</span>
              </button>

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
                disabled={isExportingPdf || isGenerating}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-60 cursor-pointer"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{pdfProgressText || "در حال ساخت PDF..."}</span>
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
            {/* Cover / Title Header */}
            <header
              data-pdf-block
              className="border-t-4 border-t-[#0F4C81] pt-6 pb-6 border-b-2 border-slate-200 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0F4C81]">
                <span>{notes.courseName}</span>
                <span aria-hidden="true">·</span>
                <span>{notes.sessionLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">منبع: {notes.textbookRef}</span>
              </div>
              <h1 className="print-heading text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
                {notes.title}
              </h1>
            </header>

            {/* Chapter Preface & Prerequisites */}
            {(notes.chapterPreface ||
              (notes.prerequisitesReview &&
                notes.prerequisitesReview.length > 0)) && (
              <section
                data-pdf-block
                className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-6 space-y-4"
              >
                {notes.chapterPreface && (
                  <div className="space-y-2">
                    <div className="print-heading flex items-center gap-2 text-sm font-bold text-[#0F4C81]">
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>پیش‌گفتار علمی و نقشه راه فصل</span>
                    </div>
                    <div className="text-[15px] leading-[2.1] text-slate-800">
                      <AcademicMarkdown content={notes.chapterPreface} />
                    </div>
                  </div>
                )}

                {notes.prerequisitesReview &&
                  notes.prerequisitesReview.length > 0 && (
                    <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
                      <h3 className="print-heading text-xs font-bold text-slate-900">
                        مرور پیش‌نیازهای ضروری قبل از شروع
                      </h3>
                      <ul className="space-y-2 text-[14.5px] leading-[2.15] text-slate-700 list-disc pr-5">
                        {notes.prerequisitesReview.map((req, idx) => (
                          <li key={idx}>
                            <AcademicMarkdown content={req} inline />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </section>
            )}

            {/* Learning Objectives & Chapter Table of Contents */}
            {(notes.learningObjectives.length > 0 ||
              (notes.sectionPlans && notes.sectionPlans.length > 0)) && (
              <section
                data-pdf-block
                className="print-break-inside-avoid bg-slate-50/90 border border-slate-200/80 rounded-xl p-6 space-y-5"
              >
                {notes.learningObjectives.length > 0 && (
                  <div className="space-y-3">
                    <div className="print-heading flex items-center gap-2 text-sm font-bold text-slate-900">
                      <BookOpen className="w-4 h-4 text-[#0F4C81]" />
                      <span>اهداف یادگیری این فصل</span>
                    </div>
                    <ul className="space-y-2 text-[14.5px] leading-[2.1] text-slate-700 list-disc pr-5">
                      {notes.learningObjectives.map((obj, i) => (
                        <li key={i}>
                          <AcademicMarkdown content={obj} inline />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {notes.sectionPlans && notes.sectionPlans.length > 0 && (
                  <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
                    <h3 className="print-heading text-xs font-bold text-[#0F4C81]">
                      فهرست بخش‌های این جزوه
                    </h3>
                    <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs leading-relaxed text-slate-700 list-decimal pr-5 tabular-nums">
                      {notes.sectionPlans.map((sp) => (
                        <li key={sp.sectionNumber}>
                          <span className="font-semibold text-slate-900">
                            {sp.heading}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </section>
            )}

            {/* Main Textbook Sections */}
            <div className="divide-y divide-slate-200/80">
              {notes.sections.map((sec, idx) => {
                const examples =
                  sec.workedExamples && sec.workedExamples.length > 0
                    ? sec.workedExamples
                    : sec.workedExample
                    ? [sec.workedExample]
                    : [];
                const cleanedDiagramSvg = sec.diagram
                  ? sanitizeClientSvg(sec.diagram.svgMarkup)
                  : "";

                return (
                  <section
                    key={idx}
                    className="py-8 first:pt-0 last:pb-0 space-y-6"
                  >
                    {/* Section Narrative */}
                    <div data-pdf-block className="space-y-4">
                      <h2 className="print-heading text-xl font-bold text-slate-900 pb-2.5 border-b border-slate-200">
                        <span className="text-[#0F4C81] ml-2 tabular-nums">
                          {toPersianNumber(idx + 1)}.
                        </span>
                        {sec.heading}
                      </h2>

                      <div className="text-[15.5px] leading-[2.15] text-slate-800">
                        <AcademicMarkdown content={sec.bodyMarkdown} />
                      </div>
                    </div>

                    {/* Technical Vector Diagram (SVG) */}
                    {sec.diagram && cleanedDiagramSvg && (
                      <figure
                        data-pdf-block
                        className="print-break-inside-avoid bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-xs font-bold text-[#0F4C81]">
                            {sec.diagram.title}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            شکل تحلیلی بخش {toPersianNumber(idx + 1)}
                          </span>
                        </div>
                        <div
                          className="note-diagram-svg overflow-hidden py-1"
                          dangerouslySetInnerHTML={{ __html: cleanedDiagramSvg }}
                        />
                        {sec.diagram.caption && (
                          <figcaption className="text-xs leading-[2] text-slate-600 bg-slate-50/80 border border-slate-100 rounded-lg px-4 py-2.5">
                            <AcademicMarkdown content={sec.diagram.caption} inline />
                          </figcaption>
                        )}
                      </figure>
                    )}

                    {/* Formal Step-by-Step Proof */}
                    {sec.formalProof && sec.formalProof.steps?.length > 0 && (
                      <div
                        data-pdf-block
                        className="bg-slate-50/80 border border-slate-200 rounded-xl p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                          <div className="flex items-center gap-2">
                            <PenTool className="w-4 h-4 text-[#0F4C81] shrink-0" />
                            <h3 className="print-heading text-sm font-bold text-slate-900">
                              اثبات و استنتاج کامل: {sec.formalProof.proofTitle}
                            </h3>
                          </div>
                        </div>

                        {sec.formalProof.assumptions && (
                          <div className="text-sm leading-[2.1] text-slate-700 bg-white border border-slate-200/80 rounded-lg px-4 py-3">
                            <span className="font-bold text-slate-900">
                              فرضیات و شرایط آغازین:{" "}
                            </span>
                            <AcademicMarkdown
                              content={sec.formalProof.assumptions}
                              inline
                            />
                          </div>
                        )}

                        <div className="space-y-3">
                          {sec.formalProof.steps.map((st, sIdx) => (
                            <div
                              key={sIdx}
                              className="bg-white border border-slate-200/80 rounded-lg p-4 space-y-2"
                            >
                              <p className="text-xs font-bold text-[#0F4C81] tabular-nums">
                                گام {toPersianNumber(sIdx + 1)}: {st.stepTitle}
                              </p>
                              <div className="text-sm leading-[2.1] text-slate-700">
                                <AcademicMarkdown content={st.explanation} />
                              </div>
                              {st.mathExpression && (
                                <div className="pt-1">
                                  <AcademicMarkdown
                                    content={st.mathExpression}
                                    displayMath
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>

                        {sec.formalProof.conclusion && (
                          <div className="text-sm leading-[2.1] text-slate-900 bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-lg px-4 py-3">
                            <span className="font-bold text-[#0F4C81]">
                              نتیجه نهایی اثبات:{" "}
                            </span>
                            <AcademicMarkdown
                              content={sec.formalProof.conclusion}
                              inline
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Key Formulas Table/Block */}
                    {sec.keyFormulas && sec.keyFormulas.length > 0 ? (
                      <div
                        data-pdf-block
                        className="bg-[#0F4C81]/4 border border-[#0F4C81]/20 rounded-xl p-6 space-y-4"
                      >
                        <p className="print-heading text-xs font-bold text-[#0F4C81]">
                          فرمول‌ها، قضایا و روابط کلیدی بخش
                        </p>
                        <div className="space-y-4">
                          {sec.keyFormulas.map((kf, fIdx) => (
                            <div
                              key={fIdx}
                              className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
                            >
                              <p className="text-xs font-bold text-slate-900">
                                {toPersianNumber(fIdx + 1)}. {kf.name}
                              </p>
                              <AcademicMarkdown
                                content={kf.formulaLatex}
                                displayMath
                              />
                              <div className="text-xs leading-[2.1] text-slate-600 pt-2 border-t border-slate-100">
                                <AcademicMarkdown
                                  content={kf.variablesAndConditions}
                                  inline
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      sec.keyFormulaLatex && (
                        <div
                          data-pdf-block
                          className="print-break-inside-avoid bg-slate-50/95 border border-slate-200/90 rounded-xl p-6 space-y-3"
                        >
                          <p className="print-heading text-xs font-bold text-[#0F4C81]">
                            قاعده، اصل یا فرمول کلیدی
                          </p>
                          <AcademicMarkdown
                            content={sec.keyFormulaLatex}
                            displayMath
                          />
                        </div>
                      )
                    )}

                    {/* Graded Worked Examples */}
                    {examples.map((ex, eIdx) => (
                      <div
                        key={eIdx}
                        data-pdf-block
                        className="bg-slate-50/60 border border-slate-200/85 rounded-xl p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#0F4C81] font-bold tabular-nums">
                          <span>
                            مثال حل‌شده {toPersianNumber(eIdx + 1)}
                            {ex.title ? `: ${ex.title}` : ""}
                          </span>
                          {ex.difficulty && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="font-medium text-slate-600">
                                سطح: {ex.difficulty}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="text-[15px] leading-[2.1] font-medium text-slate-900">
                          <AcademicMarkdown content={ex.problem} />
                        </div>

                        {ex.givenAndStrategy && (
                          <div className="bg-white border border-slate-200/80 rounded-lg px-4 py-3 text-sm leading-[2.1] text-slate-700">
                            <span className="font-bold text-slate-900">
                              داده‌ها و راهبرد حل:{" "}
                            </span>
                            <AcademicMarkdown content={ex.givenAndStrategy} inline />
                          </div>
                        )}

                        <div className="pt-4 border-t border-slate-200/80 text-[15px] leading-[2.15] text-slate-700 space-y-2">
                          <p className="text-xs font-bold text-slate-900">
                            حل تشریحی گام‌به‌گام:
                          </p>
                          <AcademicMarkdown content={ex.solution} />
                        </div>

                        {ex.alternativeMethod && (
                          <div className="print-break-inside-avoid pt-4 border-t border-slate-200/80 space-y-2">
                            <p className="text-xs font-bold text-[#0F4C81]">
                              روش حل دوم / تکنیک جایگزین
                            </p>
                            <div className="text-sm text-slate-700 leading-[2.1]">
                              <AcademicMarkdown content={ex.alternativeMethod} />
                            </div>
                          </div>
                        )}

                        {ex.verificationOrTakeaway && (
                          <div className="pt-3 border-t border-slate-200/80 text-xs leading-[2.1] text-slate-600">
                            <span className="font-bold text-slate-800">
                              بررسی پاسخ و نکته کلیدی:{" "}
                            </span>
                            <AcademicMarkdown
                              content={ex.verificationOrTakeaway}
                              inline
                            />
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Exam Trap Callout */}
                    {sec.commonMistake && (
                      <div
                        data-pdf-block
                        className="print-break-inside-avoid bg-amber-50/80 border border-amber-200/90 rounded-xl p-5 text-[14.5px] leading-[2.35] text-amber-950"
                      >
                        <span className="font-bold">
                          دام امتحانی و اشتباه رایج:{" "}
                        </span>
                        <AcademicMarkdown
                          content={sec.commonMistake}
                          inline
                          className="text-[14.5px]"
                        />
                      </div>
                    )}

                    {/* Professor Tip Callout */}
                    {sec.examTip && (
                      <div
                        data-pdf-block
                        className="print-break-inside-avoid bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-xl p-5 text-[14.5px] leading-[2.35] text-slate-900"
                      >
                        <span className="font-bold text-[#0F4C81]">
                          پیشنهاد و نکته استاد:{" "}
                        </span>
                        <AcademicMarkdown
                          content={sec.examTip}
                          inline
                          className="text-[14.5px]"
                        />
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* End-of-Chapter Formula Sheet */}
            {formulaSheetChunks.length > 0 && (
              <section className="pt-8 border-t-2 border-slate-200 space-y-5">
                <div data-pdf-block className="space-y-1">
                  <h2 className="print-heading text-lg font-bold text-slate-900">
                    فرمول‌نامه جامع و مرور سریع شب امتحان
                  </h2>
                  <p className="text-xs text-slate-500">
                    جمع‌بندی یک‌جای مهم‌ترین روابط، قضایا و شرایط کاربرد کل فصل
                  </p>
                </div>

                {formulaSheetChunks.map((chunk, cIdx) => (
                  <div
                    key={cIdx}
                    data-pdf-block
                    className="grid grid-cols-1 gap-4"
                  >
                    {chunk.map((item, fIdx) => (
                      <div
                        key={fIdx}
                        className="bg-slate-50/80 border border-slate-200 rounded-xl p-5 space-y-2.5"
                      >
                        <p className="text-xs font-bold text-[#0F4C81] tabular-nums">
                          {toPersianNumber(cIdx * 4 + fIdx + 1)}. {item.name}
                        </p>
                        <AcademicMarkdown
                          content={item.formulaLatex}
                          displayMath
                        />
                        <div className="text-xs leading-[2.1] text-slate-600 pt-2 border-t border-slate-200/80">
                          <AcademicMarkdown
                            content={item.variablesAndConditions}
                            inline
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {/* Mastery Checklist */}
            {notes.summaryChecklist.length > 0 && (
              <div
                data-pdf-block
                className="print-break-inside-avoid bg-slate-50/70 border border-slate-200/80 rounded-xl p-6 space-y-3"
              >
                <div className="print-heading flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ListChecks className="w-4 h-4 text-[#0F4C81]" />
                  <span>چک‌لیست جمع‌بندی و تسلط قبل از امتحان</span>
                </div>
                <ul className="space-y-2.5 text-sm leading-[2.2] text-slate-700 list-disc pr-5">
                  {notes.summaryChecklist.map((item, i) => (
                    <li key={i}>
                      <AcademicMarkdown content={item} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Graded Practice Exercises with Answer Key */}
            {exerciseChunks.length > 0 && (
              <section className="pt-8 border-t-2 border-slate-200 space-y-5">
                <div data-pdf-block className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#0F4C81]" />
                  <h2 className="print-heading text-lg font-bold text-slate-900">
                    بانک تمرین‌های پیشنهادی درجه‌بندی‌شده (همراه با کلید پاسخ)
                  </h2>
                </div>

                {exerciseChunks.map((chunk, cIdx) => (
                  <div key={cIdx} data-pdf-block className="space-y-4">
                    {chunk.map((ex, eIdx) => {
                      const number = cIdx * 2 + eIdx + 1;
                      if (typeof ex === "string") {
                        return (
                          <div
                            key={eIdx}
                            className="bg-slate-50/70 border border-slate-200 rounded-xl p-5 text-sm leading-[2.2] text-slate-800"
                          >
                            <span className="font-bold text-[#0F4C81] ml-1.5 tabular-nums">
                              تمرین {toPersianNumber(number)}:
                            </span>
                            <AcademicMarkdown content={ex} inline />
                          </div>
                        );
                      }
                      const item = ex as NoteExerciseItem;
                      return (
                        <div
                          key={eIdx}
                          className="bg-slate-50/70 border border-slate-200 rounded-xl p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#0F4C81] font-bold tabular-nums">
                            <span>تمرین {toPersianNumber(number)}</span>
                            {item.difficulty && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-slate-300"
                                >
                                  ·
                                </span>
                                <span className="font-medium text-slate-600">
                                  سطح: {item.difficulty}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-sm leading-[2.2] text-slate-900">
                            <AcademicMarkdown content={item.problem} />
                          </div>
                          {(item.hint || item.finalAnswer) && (
                            <div className="pt-3 border-t border-slate-200/80 space-y-1.5 text-xs leading-[2.15] text-slate-600">
                              {item.hint && (
                                <div>
                                  <span className="font-bold text-slate-800">
                                    راهنمای حل:{" "}
                                  </span>
                                  <AcademicMarkdown content={item.hint} inline />
                                </div>
                              )}
                              {item.finalAnswer && (
                                <div>
                                  <span className="font-bold text-[#0F4C81]">
                                    پاسخ نهایی:{" "}
                                  </span>
                                  <AcademicMarkdown
                                    content={item.finalAnswer}
                                    inline
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </section>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
