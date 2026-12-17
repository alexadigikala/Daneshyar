import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollText,
  BookOpenCheck,
  FileText,
  Download,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookMarked,
  ListTree,
  BookmarkCheck,
  FileDown,
  Image as ImageIcon,
  ImagePlus,
  Search,
  Trash2,
  Upload,
  X,
  BarChart3,
  LayoutTemplate,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  CitationStyle,
  FullResearchPaperData,
  ModuleLaunchPreset,
  ResearchPaperChapter,
  ResearchPaperChapterPlan,
  ResearchPaperCoverTheme,
  ResearchPaperDepth,
  ResearchPaperFigure,
  ResearchPaperReference,
  ResearchPaperType,
} from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { MultimodalComposer } from "./MultimodalComposer";
import { exportElementToPdf } from "../utils/pdfExporter";
import { exportResearchPaperToWord } from "../utils/wordExporter";

interface ResearchPaperStudioProps {
  initialData?: FullResearchPaperData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveToLibrary: (
    title: string,
    subtitle: string,
    data: FullResearchPaperData,
    saveId?: string
  ) => void;
}

type ChapterStatus = "pending" | "generating" | "done" | "error";

interface RemoteFigureCandidate {
  imageUrl: string;
  remoteUrl: string;
  title: string;
  sourceCredit: string;
}

interface ImagePickerTarget {
  chapterNumber: number;
  figureId?: string; // if omitted, adds a new figure to the chapter
  initialQuery: string;
  initialCaption: string;
}

const LEVELS: AcademicLevel[] = [
  "کارشناسی",
  "کارشناسی ارشد",
  "دکتری و پژوهش",
  "کنکور ارشد / المپیاد",
];

const PAPER_TYPES: Array<{
  id: ResearchPaperType;
  label: string;
  hint: string;
}> = [
  {
    id: "term_paper",
    label: "تحقیق جامع دانشگاهی",
    hint: "ساختار فصلی کامل با صفحه جلد رسمی، فهرست شکل‌ها و جدول‌ها و تصاویر علمی",
  },
  {
    id: "academic_article",
    label: "مقاله علمی-پژوهشی",
    hint: "قالب استاندارد مجلات علمی با چکیده دوزبانه، روش‌شناسی، یافته‌ها و تحلیل",
  },
  {
    id: "proposal",
    label: "پروپوزال پژوهشی",
    hint: "بیان مسئله، ضرورت، اهداف، پرسش‌ها و فرضیه‌ها، روش تحقیق و برنامه اجرایی",
  },
  {
    id: "case_study",
    label: "گزارش تحلیلی و مطالعه موردی",
    hint: "تحلیل وضعیت موجود، مقایسه شاخص‌های عددی، چالش‌ها و راهکارهای اجرایی",
  },
];

const COVER_THEMES: Array<{
  id: ResearchPaperCoverTheme;
  label: string;
}> = [
  { id: "classic_university", label: "کلاسیک دانشگاهی" },
  { id: "modern_academic", label: "مدرن پژوهشی" },
  { id: "journal_editorial", label: "مقاله ژورنالی" },
];

const CITATION_STYLES: CitationStyle[] = [
  "APA 7",
  "IEEE",
  "Vancouver",
  "شیوه فارسی استاندارد",
];

const DEPTH_OPTIONS: Array<{
  id: ResearchPaperDepth;
  label: string;
  chaptersLabel: string;
}> = [
  { id: "standard", label: "استاندارد", chaptersLabel: "۴ فصل" },
  { id: "comprehensive", label: "جامع و مفصل", chaptersLabel: "۵ فصل" },
  { id: "exhaustive", label: "کامل و تخصصی", chaptersLabel: "۷ فصل" },
];

const SAMPLE_PRESETS: Array<{
  label: string;
  paperType: ResearchPaperType;
  citationStyle: CitationStyle;
  topic: string;
  courseName: string;
  extraNotes: string;
}> = [
  {
    label: "انواع میکروسکوپ (با عکس هر نوع)",
    paperType: "term_paper",
    citationStyle: "APA 7",
    topic:
      "بررسی جامع انواع میکروسکوپ‌ها (نوری، فلورسانس، الکترونی روبشی، الکترونی عبوری و نیروی اتمی)، ساختار، اصول عملکرد و کاربردهای آزمایشگاهی",
    courseName: "زیست‌شناسی سلولی و روش‌های آزمایشگاهی",
    extraNotes:
      "برای هر نوع میکروسکوپ حتماً تصویر واقعی همان میکروسکوپ، مکانیزم کارکرد، قدرت تفکیک، بزرگ‌نمایی، مزایا و محدودیت‌ها آورده شود و جدول مقایسه دقیق قرار گیرد.",
  },
  {
    label: "هوش مصنوعی در تصویربرداری پزشکی",
    paperType: "academic_article",
    citationStyle: "IEEE",
    topic:
      "کاربرد شبکه‌های عصبی عمیق در تشخیص زودهنگام تومورهای مغزی از تصاویر ام‌آر‌آی",
    courseName: "هوش مصنوعی و یادگیری ماشین",
    extraNotes:
      "مقایسه معماری‌های یادگیری عمیق، معیارهای ارزیابی بالینی، نمودار مقایسه دقت مدل‌ها و چالش‌های تفسیرپذیری.",
  },
  {
    label: "انرژی‌های تجدیدپذیر و شبکه هوشمند",
    paperType: "term_paper",
    citationStyle: "APA 7",
    topic:
      "تحلیل فنی و اقتصادی نیروگاه‌های خورشیدی فتوولتائیک و سامانه‌های ذخیره‌ساز باتری در ریزشبکه‌های هوشمند",
    courseName: "سیستم‌های انرژی و مهندسی برق",
    extraNotes:
      "بررسی ساختار پنل‌های خورشیدی، پایداری فرکانس، مقایسه فناوری‌های باتری لیتیوم-یون و جریانی همراه با نمودار و جدول مقایسه.",
  },
  {
    label: "پروپوزال روانشناسی و یادگیری",
    paperType: "proposal",
    citationStyle: "APA 7",
    topic:
      "بررسی اثربخشی راهبردهای یادگیری خودتنظیم بر کاهش اضطراب امتحان و ارتقای عملکرد تحصیلی دانشجویان",
    courseName: "روش تحقیق در علوم رفتاری",
    extraNotes:
      "طرح شبه‌آزمایشی با پیش‌آزمون و پس‌آزمون، گروه کنترل، ابزارهای استاندارد سنجش و جدول زمان‌بندی اجرایی.",
  },
];

function toPersianDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

async function fetchJsonWithRetry<T = Record<string, unknown>>(
  url: string,
  payload: unknown,
  fallbackError: string,
  maxAttempts = 2
): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> | null = null;
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
      } catch {
        data = null;
      }

      const hasPayloadError =
        Boolean(data) && typeof data?.error === "string" && data.error.length > 0;

      if (!res.ok || !data || hasPayloadError) {
        const errText = hasPayloadError ? String(data?.error) : "";
        const isDailyQuota = errText.includes("سقف سهمیه روزانه");
        const isTransient =
          !isDailyQuota &&
          (res.status === 502 ||
            res.status === 503 ||
            res.status === 504 ||
            res.status === 429 ||
            !data ||
            (hasPayloadError &&
              (errText.includes("شلوغ") ||
                errText.includes("موقتاً") ||
                errText.includes("تعداد درخواست") ||
                errText.includes("زمان پاسخ") ||
                errText.includes("پردازش پاسخ"))));
        const msg = hasPayloadError
          ? errText
          : res.status === 504 || rawText.trim().startsWith("<")
          ? "زمان پاسخ‌دهی سرور به پایان رسید. لطفاً دکمه تلاش مجدد را بزنید."
          : fallbackError;
        lastError = new Error(msg);
        if (isTransient && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 2200 * (attempt + 1)));
          continue;
        }
        throw lastError;
      }

      return data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(fallbackError);
      if (lastError.message.includes("سقف سهمیه روزانه")) {
        throw lastError;
      }
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 2200 * (attempt + 1)));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error(fallbackError);
}

/**
 * Ensures saved paper payload stays comfortably within cloud/local storage limits
 * while keeping embedded photos whenever total size fits cleanly.
 */
function preparePaperForStorage(paper: FullResearchPaperData): FullResearchPaperData {
  try {
    const serialized = JSON.stringify(paper);
    if (serialized.length <= 720_000) {
      return paper;
    }
    // Trim oversized data URIs only in the persisted copy if total exceeds ~720 KB
    let budget = 540_000;
    return {
      ...paper,
      chapters: paper.chapters.map((ch) => ({
        ...ch,
        figures: (ch.figures || []).map((f) => {
          const len = f.imageUrl?.length || 0;
          if (len > 0 && budget - len > 0) {
            budget -= len;
            return f;
          }
          return { ...f, imageUrl: undefined };
        }),
      })),
    };
  } catch {
    return paper;
  }
}

/**
 * Reads an uploaded image file and resizes it cleanly on a canvas so it stays sharp
 * for A4 PDF & Word exports without bloating memory.
 */
async function readUploadedImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("خواندن فایل تصویر ناموفق بود."));
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const maxW = 1000;
        const maxH = 750;
        let { width, height } = img;
        if (width > maxW || height > maxH) {
          const ratio = Math.min(maxW / width, maxH / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ResearchPaperStudio({
  initialData,
  launchPreset,
  onSaveToLibrary,
}: ResearchPaperStudioProps) {
  const [paperType, setPaperType] = useState<ResearchPaperType>("term_paper");
  const [citationStyle, setCitationStyle] = useState<CitationStyle>("APA 7");
  const [depth, setDepth] = useState<ResearchPaperDepth>("comprehensive");
  const [academicLevel, setAcademicLevel] = useState<AcademicLevel>("کارشناسی");
  const [coverTheme, setCoverTheme] =
    useState<ResearchPaperCoverTheme>("classic_university");
  const [includeImages, setIncludeImages] = useState(true);

  const [topic, setTopic] = useState("");
  const [courseName, setCourseName] = useState("");
  const [universityName, setUniversityName] = useState("");
  const [facultyName, setFacultyName] = useState("");
  const [professorName, setProfessorName] = useState("");
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [academicTerm, setAcademicTerm] = useState("نیمسال اول ۱۴۰۵-۱۴۰۴");
  const [showCoverFields, setShowCoverFields] = useState(false);

  const [media, setMedia] = useState<AttachedMedia>({
    images: [],
    sourceText: "",
  });

  const [paper, setPaper] = useState<FullResearchPaperData | null>(
    initialData || null
  );
  const [chapterStatuses, setChapterStatuses] = useState<
    Record<number, ChapterStatus>
  >({});
  const [activeTab, setActiveTab] = useState<
    "document" | "frontmatter" | "references" | "chapters"
  >("document");

  const [isGenerating, setIsGenerating] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedRefId, setCopiedRefId] = useState<number | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string | null>(null);
  const [rewriteNotes, setRewriteNotes] = useState<Record<number, string>>({});

  // Inline Academic Photo Picker & Upload Modal State
  const [pickerTarget, setPickerTarget] = useState<ImagePickerTarget | null>(
    null
  );
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerCaption, setPickerCaption] = useState("");
  const [pickerResults, setPickerResults] = useState<RemoteFigureCandidate[]>(
    []
  );
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const figureUploadInputRef = useRef<HTMLInputElement | null>(null);

  const generationSessionRef = useRef(0);
  const activeSaveIdRef = useRef<string | undefined>(undefined);
  const paperRef = useRef<FullResearchPaperData | null>(null);
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);
  const usedRemoteUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    paperRef.current = paper;
  }, [paper]);

  useEffect(() => {
    if (initialData) {
      setPaper(initialData);
      setPaperType(initialData.paperType || "term_paper");
      setCitationStyle(initialData.citationStyle || "APA 7");
      setCoverTheme(initialData.coverTheme || "classic_university");
      setUniversityName(initialData.universityName || "");
      setFacultyName(initialData.facultyName || "");
      setCourseName(initialData.courseName || "");
      setProfessorName(initialData.professorName || "");
      setStudentName(initialData.studentName || "");
      setStudentId(initialData.studentId || "");
      setAcademicTerm(initialData.academicTerm || "نیمسال اول ۱۴۰۵-۱۴۰۴");
      const doneMap: Record<number, ChapterStatus> = {};
      (initialData.chaptersPlan || []).forEach((p, idx) => {
        const exists = initialData.chapters.some(
          (c) => c.chapterNumber === p.chapterNumber
        );
        doneMap[idx] = exists ? "done" : "pending";
      });
      setChapterStatuses(doneMap);
      setActiveTab("document");
      setSavedNotice(true);
    }
  }, [initialData]);

  useEffect(() => {
    if (!launchPreset) return;
    setTopic(launchPreset.topic || "");
    setCourseName(launchPreset.courseName || launchPreset.textbook || "");
    if (launchPreset.extraNotes) {
      setMedia((prev) => ({ ...prev, sourceText: launchPreset.extraNotes }));
    }
    setPaper(null);
    setErrorMsg(null);
  }, [launchPreset]);

  const totalWordCount = useMemo(() => {
    if (!paper) return 0;
    const abstractWords = paper.persianAbstract
      ? paper.persianAbstract.trim().split(/\s+/).length
      : 0;
    const chaptersWords = paper.chapters.reduce(
      (sum, ch) =>
        sum +
        (ch.wordCount ||
          (ch.bodyMarkdown ? ch.bodyMarkdown.trim().split(/\s+/).length : 0)),
      0
    );
    return abstractWords + chaptersWords;
  }, [paper]);

  const totalFigureCount = useMemo(() => {
    if (!paper) return 0;
    return paper.chapters.reduce(
      (sum, ch) =>
        sum + (ch.figures || []).filter((f) => Boolean(f.imageUrl)).length,
      0
    );
  }, [paper]);

  const allFiguresIndex = useMemo(() => {
    if (!paper) return [];
    return paper.chapters.flatMap((ch) =>
      (ch.figures || [])
        .filter((f) => Boolean(f.imageUrl))
        .map((f, idx) => ({
          label: `شکل ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
            idx + 1
          )}`,
          caption: f.caption,
        }))
    );
  }, [paper]);

  const allTablesIndex = useMemo(() => {
    if (!paper) return [];
    return paper.chapters.flatMap((ch) =>
      (ch.tables || []).map((t, idx) => ({
        label: `جدول ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
          idx + 1
        )}`,
        caption: t.caption,
      }))
    );
  }, [paper]);

  const estimatedPages = Math.max(
    paper ? 3 : 0,
    Math.ceil(totalWordCount / 280) + Math.ceil(totalFigureCount * 0.5) + 2
  );

  const completedChapterCount = paper?.chapters.length || 0;
  const plannedChapterCount = paper?.chaptersPlan.length || 0;
  const activeTheme: ResearchPaperCoverTheme =
    paper?.coverTheme || coverTheme || "classic_university";

  const persistPaper = (next: FullResearchPaperData, saveId?: string) => {
    const typeLabel =
      PAPER_TYPES.find((t) => t.id === next.paperType)?.label || "تحقیق علمی";
    onSaveToLibrary(
      next.persianTitle,
      `${typeLabel} · ${next.chapters.length} فصل (${next.citationStyle})`,
      preparePaperForStorage(next),
      saveId
    );
    setSavedNotice(true);
  };

  const requestChapter = async (
    base: FullResearchPaperData,
    plan: ResearchPaperChapterPlan,
    previousChapters: ResearchPaperChapter[],
    attachedImages: Array<{ base64: string; mimeType: string }>,
    customInstruction = ""
  ): Promise<ResearchPaperChapter> => {
    const previousSummary = previousChapters
      .map(
        (c) =>
          `فصل ${c.chapterNumber} (${c.title}): ${
            c.chapterConclusion || c.analyticalInsight || ""
          }`
      )
      .join("\n");

    const data = await fetchJsonWithRetry<
      Omit<ResearchPaperChapter, "figures"> & {
        figures?: Array<ResearchPaperFigure & { remoteUrl?: string }>;
      }
    >(
      "/api/ai/research-paper-chapter",
      {
        persianTitle: base.persianTitle,
        paperType: base.paperType,
        citationStyle: base.citationStyle,
        academicLevel: base.academicLevel,
        courseName: base.courseName,
        chapterPlan: plan,
        allChaptersSummary: base.chaptersPlan.map((p) => ({
          chapterNumber: p.chapterNumber,
          title: p.title,
        })),
        previousSummary,
        referencesList: base.references.map((r) => ({
          citationKey: r.citationKey,
          formattedCitation: r.formattedCitation,
        })),
        extraNotes: media.sourceText?.trim() || "",
        customInstruction,
        includeImages,
        usedImageUrls: usedRemoteUrlsRef.current,
        images: attachedImages,
      },
      `خطا در نگارش فصل ${toPersianDigits(plan.chapterNumber)}`,
      2
    );

    // Record used remote URLs so subsequent chapters never repeat the same photo
    (data.figures || []).forEach((f) => {
      if (f.remoteUrl && !usedRemoteUrlsRef.current.includes(f.remoteUrl)) {
        usedRemoteUrlsRef.current.push(f.remoteUrl);
      }
    });

    return {
      ...data,
      figures: (data.figures || []).map((f) => ({
        id: f.id,
        caption: f.caption,
        imageQuery: f.imageQuery,
        imageUrl: f.imageUrl,
        sourceCredit: f.sourceCredit,
        explanation: f.explanation,
      })),
    };
  };

  const requestChaptersBatch = async (
    base: FullResearchPaperData,
    plans: ResearchPaperChapterPlan[],
    previousChapters: ResearchPaperChapter[],
    attachedImages: Array<{ base64: string; mimeType: string }>
  ): Promise<ResearchPaperChapter[]> => {
    const previousSummary = previousChapters
      .map(
        (c) =>
          `فصل ${c.chapterNumber} (${c.title}): ${
            c.chapterConclusion || c.analyticalInsight || ""
          }`
      )
      .join("\n");

    const data = await fetchJsonWithRetry<{
      chapters?: Array<
        Omit<ResearchPaperChapter, "figures"> & {
          figures?: Array<ResearchPaperFigure & { remoteUrl?: string }>;
        }
      >;
    }>(
      "/api/ai/research-paper-chapters-batch",
      {
        persianTitle: base.persianTitle,
        paperType: base.paperType,
        citationStyle: base.citationStyle,
        academicLevel: base.academicLevel,
        courseName: base.courseName,
        chapterPlans: plans,
        allChaptersSummary: base.chaptersPlan.map((p) => ({
          chapterNumber: p.chapterNumber,
          title: p.title,
        })),
        previousSummary,
        referencesList: base.references.map((r) => ({
          citationKey: r.citationKey,
          formattedCitation: r.formattedCitation,
        })),
        extraNotes: media.sourceText?.trim() || "",
        includeImages,
        usedImageUrls: usedRemoteUrlsRef.current,
        images: attachedImages,
      },
      `خطا در نگارش فصول ${toPersianDigits(plans[0]?.chapterNumber ?? 1)} تا ${toPersianDigits(
        plans[plans.length - 1]?.chapterNumber ?? 1
      )}`,
      2
    );

    const list = Array.isArray(data.chapters) ? data.chapters : [];
    return list.map((item) => {
      (item.figures || []).forEach((f) => {
        if (f.remoteUrl && !usedRemoteUrlsRef.current.includes(f.remoteUrl)) {
          usedRemoteUrlsRef.current.push(f.remoteUrl);
        }
      });
      return {
        ...item,
        figures: (item.figures || []).map((f) => ({
          id: f.id,
          caption: f.caption,
          imageQuery: f.imageQuery,
          imageUrl: f.imageUrl,
          sourceCredit: f.sourceCredit,
          explanation: f.explanation,
        })),
      };
    });
  };

  const handleGenerate = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (
      !topic.trim() &&
      !(media.sourceText || "").trim() &&
      attachedImages.length === 0
    ) {
      setErrorMsg(
        "لطفاً موضوع تحقیق یا فایل/متن منبع پژوهش را وارد کنید."
      );
      return;
    }

    generationSessionRef.current += 1;
    const session = generationSessionRef.current;
    const stableSaveId = `research_paper_${Date.now()}`;
    activeSaveIdRef.current = stableSaveId;
    usedRemoteUrlsRef.current = [];

    setIsGenerating(true);
    setErrorMsg(null);
    setSavedNotice(false);
    setPaper(null);
    setChapterStatuses({});
    setActiveTab("document");
    setStatusLabel(
      "در حال طراحی ساختار علمی، چکیده‌های فارسی و انگلیسی، برنامه تصاویر و فهرست منابع..."
    );

    try {
      const outline = await fetchJsonWithRetry<{
        persianTitle: string;
        englishTitle: string;
        persianAbstract: string;
        englishAbstract: string;
        persianKeywords: string[];
        englishKeywords: string[];
        researchQuestions: string[];
        hypotheses: string[];
        methodologySummary: string;
        chaptersPlan: ResearchPaperChapterPlan[];
        overallConclusion: string;
        futureRecommendations: string[];
        references: ResearchPaperReference[];
      }>(
        "/api/ai/research-paper-outline",
        {
          topic: topic.trim(),
          paperType,
          citationStyle,
          depth,
          academicLevel,
          courseName: courseName.trim(),
          extraNotes: media.sourceText?.trim() || "",
          includeImages,
          images: attachedImages,
        },
        "خطا در طراحی ساختار اولیه تحقیق",
        2
      );

      if (session !== generationSessionRef.current) return;

      const planList = Array.isArray(outline.chaptersPlan)
        ? outline.chaptersPlan
        : [];
      if (planList.length === 0) {
        throw new Error("برنامه فصول تحقیق دریافت نشد. لطفاً دوباره تلاش کنید.");
      }

      const initialPaper: FullResearchPaperData = {
        schemaType: "full_research_paper",
        paperType,
        citationStyle,
        academicLevel,
        coverTheme,
        universityName: universityName.trim(),
        facultyName: facultyName.trim() || undefined,
        courseName: courseName.trim() || "پژوهش تخصصی دانشگاهی",
        professorName: professorName.trim(),
        studentName: studentName.trim(),
        studentId: studentId.trim() || undefined,
        academicTerm: academicTerm.trim() || undefined,
        persianTitle: outline.persianTitle || topic.trim(),
        englishTitle: outline.englishTitle || "",
        persianAbstract: outline.persianAbstract || "",
        englishAbstract: outline.englishAbstract || "",
        persianKeywords: outline.persianKeywords || [],
        englishKeywords: outline.englishKeywords || [],
        researchQuestions: outline.researchQuestions || [],
        hypotheses: outline.hypotheses || [],
        methodologySummary: outline.methodologySummary || "",
        chaptersPlan: planList,
        chapters: [],
        overallConclusion: outline.overallConclusion || "",
        futureRecommendations: outline.futureRecommendations || [],
        references: outline.references || [],
      };

      const statusInit: Record<number, ChapterStatus> = {};
      planList.forEach((_, idx) => {
        statusInit[idx] = "pending";
      });
      paperRef.current = initialPaper;
      setPaper(initialPaper);
      setChapterStatuses(statusInit);

      const writtenChapters: ResearchPaperChapter[] = [];
      let dailyQuotaErrorMessage: string | null = null;

      const mergeWrittenChapters = (incoming: ResearchPaperChapter[]) => {
        for (const ch of incoming) {
          const withoutDup = writtenChapters.filter(
            (c) => c.chapterNumber !== ch.chapterNumber
          );
          writtenChapters.length = 0;
          writtenChapters.push(...withoutDup, ch);
        }
        const updated: FullResearchPaperData = {
          ...initialPaper,
          chapters: [...writtenChapters].sort(
            (a, b) => a.chapterNumber - b.chapterNumber
          ),
        };
        paperRef.current = updated;
        setPaper(updated);
        persistPaper(updated, stableSaveId);
      };

      // Group chapters into balanced 2-3 chapter batches (4 -> [2,2], 5 -> [3,2], 7 -> [3,2,2])
      // Cuts total API calls in half so all chapters complete reliably without dropping a chapter.
      const batchGroups: number[][] = [];
      let cursor = 0;
      while (cursor < planList.length) {
        const remaining = planList.length - cursor;
        const size = remaining === 4 ? 2 : remaining >= 3 ? 3 : remaining;
        const indices: number[] = [];
        for (let k = 0; k < size; k++) {
          indices.push(cursor + k);
        }
        batchGroups.push(indices);
        cursor += size;
      }

      for (let bIdx = 0; bIdx < batchGroups.length; bIdx++) {
        if (session !== generationSessionRef.current) return;
        if (dailyQuotaErrorMessage) break;
        if (bIdx > 0) {
          await new Promise((r) => setTimeout(r, 2000));
          if (session !== generationSessionRef.current) return;
        }
        const indices = batchGroups[bIdx];
        const batchPlans = indices.map((i) => planList[i]);
        const firstNum = batchPlans[0].chapterNumber;
        const lastNum = batchPlans[batchPlans.length - 1].chapterNumber;

        setChapterStatuses((prev) => {
          const next = { ...prev };
          indices.forEach((i) => {
            next[i] = "generating";
          });
          return next;
        });
        setStatusLabel(
          includeImages
            ? `در حال نگارش یکپارچه فصول ${toPersianDigits(firstNum)} تا ${toPersianDigits(
                lastNum
              )} از ${toPersianDigits(planList.length)} و یافتن تصاویر علمی...`
            : `در حال نگارش یکپارچه فصول ${toPersianDigits(firstNum)} تا ${toPersianDigits(
                lastNum
              )} از ${toPersianDigits(planList.length)}...`
        );

        try {
          const batchResult = await requestChaptersBatch(
            initialPaper,
            batchPlans,
            writtenChapters,
            attachedImages
          );
          if (session !== generationSessionRef.current) return;

          if (batchResult.length > 0) {
            mergeWrittenChapters(batchResult);
          }

          setChapterStatuses((prev) => {
            const next = { ...prev };
            indices.forEach((i) => {
              const num = planList[i].chapterNumber;
              const gotIt = batchResult.some((c) => c.chapterNumber === num);
              next[i] = gotIt ? "done" : "pending";
            });
            return next;
          });
        } catch (err) {
          if (session !== generationSessionRef.current) return;
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("سقف سهمیه روزانه")) {
            dailyQuotaErrorMessage = msg;
            setChapterStatuses((prev) => {
              const next = { ...prev };
              indices.forEach((i) => {
                next[i] = "error";
              });
              return next;
            });
            break;
          }
          setChapterStatuses((prev) => {
            const next = { ...prev };
            indices.forEach((i) => {
              next[i] = "pending";
            });
            return next;
          });
        }
      }

      // Precision single-chapter automatic recovery for any missing chapters (up to 2 silent rounds)
      const writeOneChapter = async (
        idx: number,
        markErrorOnFail: boolean
      ): Promise<boolean> => {
        if (session !== generationSessionRef.current) return false;
        const plan = planList[idx];
        setChapterStatuses((prev) => ({ ...prev, [idx]: "generating" }));
        setStatusLabel(
          `در حال تکمیل خودکار فصل ${toPersianDigits(plan.chapterNumber)}: ${plan.title}...`
        );

        try {
          const ch = await requestChapter(
            initialPaper,
            plan,
            writtenChapters,
            attachedImages
          );
          if (session !== generationSessionRef.current) return false;
          mergeWrittenChapters([ch]);
          setChapterStatuses((prev) => ({ ...prev, [idx]: "done" }));
          return true;
        } catch (err) {
          if (session !== generationSessionRef.current) return false;
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("سقف سهمیه روزانه")) {
            dailyQuotaErrorMessage = msg;
          }
          setChapterStatuses((prev) => ({
            ...prev,
            [idx]: markErrorOnFail || dailyQuotaErrorMessage ? "error" : "pending",
          }));
          return false;
        }
      };

      let pendingRecovery = planList
        .map((p, idx) => ({ p, idx }))
        .filter(
          ({ p }) => !writtenChapters.some((c) => c.chapterNumber === p.chapterNumber)
        )
        .map(({ idx }) => idx);

      const recoveryWaitsMs = [3500, 6000];
      for (
        let round = 0;
        round < recoveryWaitsMs.length &&
        pendingRecovery.length > 0 &&
        !dailyQuotaErrorMessage &&
        session === generationSessionRef.current;
        round++
      ) {
        const isLastRound = round === recoveryWaitsMs.length - 1;
        setStatusLabel(
          `در حال تکمیل خودکار ${toPersianDigits(
            pendingRecovery.length
          )} فصل باقیمانده...`
        );
        await new Promise((r) => setTimeout(r, recoveryWaitsMs[round]));
        if (session !== generationSessionRef.current) return;

        const stillFailed: number[] = [];
        for (let rIdx = 0; rIdx < pendingRecovery.length; rIdx++) {
          if (session !== generationSessionRef.current || dailyQuotaErrorMessage) {
            break;
          }
          const idx = pendingRecovery[rIdx];
          if (rIdx > 0) {
            await new Promise((r) => setTimeout(r, 2000));
            if (session !== generationSessionRef.current) return;
          }
          const ok = await writeOneChapter(idx, isLastRound);
          if (!ok) {
            stillFailed.push(idx);
          }
        }
        pendingRecovery = stillFailed;
      }

      if (session === generationSessionRef.current) {
        if (dailyQuotaErrorMessage) {
          setErrorMsg(dailyQuotaErrorMessage);
        } else if (writtenChapters.length < planList.length) {
          setErrorMsg(
            "تعداد معدودی از فصول به دلیل شلوغی موقت تکمیل نشدند؛ با یک کلیک روی «تکمیل خودکار فصل‌های ناتمام» ادامه دهید."
          );
        } else {
          setErrorMsg(null);
        }
        setIsGenerating(false);
        setStatusLabel(null);
      }
    } catch (err) {
      if (session !== generationSessionRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تولید تحقیق علمی"
      );
      setIsGenerating(false);
      setStatusLabel(null);
    }
  };

  const handleRetryAllFailedChapters = async () => {
    const current = paperRef.current;
    if (!current || isGenerating) return;
    const missingIndices = current.chaptersPlan
      .map((plan, idx) => ({ plan, idx }))
      .filter(
        ({ plan }) =>
          !current.chapters.some((c) => c.chapterNumber === plan.chapterNumber)
      )
      .map(({ idx }) => idx);

    if (missingIndices.length === 0) {
      setErrorMsg(null);
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    try {
      for (let i = 0; i < missingIndices.length; i++) {
        const idx = missingIndices[i];
        const plan = paperRef.current?.chaptersPlan[idx];
        if (!plan) continue;
        setStatusLabel(
          `در حال تکمیل فصل ${toPersianDigits(plan.chapterNumber)}: ${plan.title}...`
        );
        if (i > 0) {
          await new Promise((r) => setTimeout(r, 2200));
        }
        await handleRegenerateChapter(idx);
      }
      const finalPaper = paperRef.current;
      if (
        finalPaper &&
        finalPaper.chapters.length >= finalPaper.chaptersPlan.length
      ) {
        setErrorMsg(null);
      }
    } finally {
      setIsGenerating(false);
      setStatusLabel(null);
    }
  };

  const handleRegenerateChapter = async (
    chapterIdx: number,
    customInstruction = ""
  ) => {
    const current = paperRef.current;
    if (!current || !current.chaptersPlan[chapterIdx]) return;
    const plan = current.chaptersPlan[chapterIdx];

    setChapterStatuses((prev) => ({ ...prev, [chapterIdx]: "generating" }));
    setErrorMsg(null);

    try {
      const attachedImages =
        media.images?.map((img) => ({
          base64: img.base64,
          mimeType: img.mimeType,
        })) || [];
      const prior = current.chapters.filter(
        (c) => c.chapterNumber < plan.chapterNumber
      );
      const chapter = await requestChapter(
        current,
        plan,
        prior,
        attachedImages,
        customInstruction
      );

      const latest = paperRef.current;
      if (latest) {
        const merged = [
          ...latest.chapters.filter(
            (c) => c.chapterNumber !== chapter.chapterNumber
          ),
          chapter,
        ].sort((a, b) => a.chapterNumber - b.chapterNumber);
        const next = { ...latest, chapters: merged };
        paperRef.current = next;
        setPaper(next);
        persistPaper(next, activeSaveIdRef.current);
      }
      setChapterStatuses((prev) => ({ ...prev, [chapterIdx]: "done" }));
    } catch (err) {
      setChapterStatuses((prev) => ({ ...prev, [chapterIdx]: "error" }));
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `خطا در بازنویسی فصل ${toPersianDigits(plan.chapterNumber)}`
      );
    }
  };

  const handleUpdateCoverMetadata = (
    patch: Partial<
      Pick<
        FullResearchPaperData,
        | "coverTheme"
        | "universityName"
        | "facultyName"
        | "courseName"
        | "professorName"
        | "studentName"
        | "studentId"
        | "academicTerm"
      >
    >
  ) => {
    const prev = paperRef.current;
    if (!prev) return;
    const next = { ...prev, ...patch };
    paperRef.current = next;
    setPaper(next);
    persistPaper(next, activeSaveIdRef.current);
  };

  // --- Figure Photo Picker / Upload Handlers ---
  const searchPickerImages = async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setPickerLoading(true);
    setPickerError(null);
    try {
      const res = await fetch("/api/media/academic-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean, limit: 6 }),
      });
      const data = (await res.json()) as {
        images?: RemoteFigureCandidate[];
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || "جست‌وجوی تصویر ناموفق بود.");
      }
      setPickerResults(data.images || []);
      if (!data.images || data.images.length === 0) {
        setPickerError(
          "تصویری با این عبارت پیدا نشد. عبارت انگلیسی علمی‌تر (مثلاً Optical microscope) وارد کنید یا عکس را از دستگاه خود آپلود نمایید."
        );
      }
    } catch (err) {
      setPickerError(
        err instanceof Error ? err.message : "خطا در جست‌وجوی تصویر علمی"
      );
    } finally {
      setPickerLoading(false);
    }
  };

  const openFigurePicker = (target: ImagePickerTarget) => {
    setPickerTarget(target);
    setPickerQuery(target.initialQuery);
    setPickerCaption(target.initialCaption);
    setPickerResults([]);
    setPickerError(null);
    if (target.initialQuery.trim()) {
      void searchPickerImages(target.initialQuery);
    }
  };

  const applyFigureSelection = (
    imageUrl: string,
    sourceCredit?: string
  ) => {
    if (!pickerTarget) return;
    const captionText =
      pickerCaption.trim() || pickerTarget.initialCaption || "شکل علمی پژوهش";
    const queryText = pickerQuery.trim() || pickerTarget.initialQuery;

    const prev = paperRef.current;
    if (prev) {
      const nextChapters = prev.chapters.map((ch) => {
        if (ch.chapterNumber !== pickerTarget.chapterNumber) return ch;
        const currentFigs = ch.figures || [];
        if (pickerTarget.figureId) {
          return {
            ...ch,
            figures: currentFigs.map((f) =>
              f.id === pickerTarget.figureId
                ? {
                    ...f,
                    imageUrl,
                    caption: captionText,
                    imageQuery: queryText,
                    sourceCredit: sourceCredit || f.sourceCredit,
                  }
                : f
            ),
          };
        }
        const added: ResearchPaperFigure = {
          id: `fig_custom_${Date.now()}`,
          caption: captionText,
          imageQuery: queryText,
          imageUrl,
          sourceCredit: sourceCredit || "تصویر علمی منتخب پژوهشگر",
        };
        return { ...ch, figures: [...currentFigs, added] };
      });
      const next = { ...prev, chapters: nextChapters };
      paperRef.current = next;
      setPaper(next);
      persistPaper(next, activeSaveIdRef.current);
    }
    setPickerTarget(null);
  };

  const handleUploadFigureFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !pickerTarget) return;
    try {
      const dataUrl = await readUploadedImageAsDataUrl(file);
      applyFigureSelection(dataUrl, "تصویر بارگذاری‌شده توسط پژوهشگر");
    } catch (err) {
      setPickerError(
        err instanceof Error ? err.message : "خطا در خواندن تصویر"
      );
    }
  };

  const handleRemoveFigure = (chapterNumber: number, figureId: string) => {
    const prev = paperRef.current;
    if (!prev) return;
    const next = {
      ...prev,
      chapters: prev.chapters.map((ch) =>
        ch.chapterNumber === chapterNumber
          ? {
              ...ch,
              figures: (ch.figures || []).filter((f) => f.id !== figureId),
            }
          : ch
      ),
    };
    paperRef.current = next;
    setPaper(next);
    persistPaper(next, activeSaveIdRef.current);
  };

  // --- Brand-Free Print-Grade A4 PDF Export ---
  const handleExportPdf = async () => {
    if (!paper) return;
    if (activeTab !== "document") {
      setActiveTab("document");
      await new Promise((r) => setTimeout(r, 260));
    }
    if (!pdfContainerRef.current) return;

    setIsExportingPdf(true);
    setPdfProgress("در حال صفحه‌آرایی چاپی...");
    try {
      await exportElementToPdf({
        element: pdfContainerRef.current,
        fileName: paper.persianTitle,
        hideHeader: true,
        hideFooterOnFirstPage: true,
        showBrandPrefix: false,
        onProgress: (done, total) =>
          setPdfProgress(
            `در حال آماده‌سازی بخش ${toPersianDigits(done)} از ${toPersianDigits(
              total
            )}...`
          ),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تهیه فایل چاپی تحقیق"
      );
    } finally {
      setIsExportingPdf(false);
      setPdfProgress(null);
    }
  };

  const handleCopyFullMarkdown = async () => {
    if (!paper) return;
    const parts: string[] = [
      `# ${paper.persianTitle}`,
      paper.englishTitle ? `## ${paper.englishTitle}` : "",
      `## چکیده\n${paper.persianAbstract}`,
      paper.persianKeywords.length
        ? `**کلیدواژه‌ها:** ${paper.persianKeywords.join("، ")}`
        : "",
      paper.englishAbstract ? `## Abstract\n${paper.englishAbstract}` : "",
      ...paper.chapters.map(
        (ch) =>
          `# فصل ${toPersianDigits(ch.chapterNumber)}: ${ch.title}\n\n${
            ch.bodyMarkdown
          }${
            ch.chapterConclusion
              ? `\n\n**جمع‌بندی فصل:** ${ch.chapterConclusion}`
              : ""
          }`
      ),
      paper.overallConclusion
        ? `# جمع‌بندی نهایی\n${paper.overallConclusion}`
        : "",
      paper.references.length
        ? `# فهرست منابع (${paper.citationStyle})\n${paper.references
            .map((r) => `${r.citationKey} ${r.formattedCitation}`)
            .join("\n")}`
        : "",
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(parts.join("\n\n"));
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleCopyReference = async (ref: ResearchPaperReference) => {
    try {
      await navigator.clipboard.writeText(ref.formattedCitation);
      setCopiedRefId(ref.id);
      window.setTimeout(() => setCopiedRefId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleReset = () => {
    generationSessionRef.current += 1;
    setIsGenerating(false);
    setStatusLabel(null);
    setErrorMsg(null);
    setPaper(null);
    setChapterStatuses({});
    setSavedNotice(false);
  };

  const applyPreset = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setPaperType(preset.paperType);
    setCitationStyle(preset.citationStyle);
    setTopic(preset.topic);
    setCourseName(preset.courseName);
    setIncludeImages(true);
    setMedia((prev) => ({ ...prev, sourceText: preset.extraNotes }));
    setErrorMsg(null);
  };

  return (
    <div className="space-y-6">
      {/* Clean Workspace Header */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ScrollText className="w-6 h-6 text-[#0F4C81] shrink-0" />
            <span>استودیوی ساخت تحقیق، مقاله و پروپوزال دانشگاهی</span>
          </h2>
          <p className="text-sm text-slate-500 max-w-2xl leading-relaxed">
            نگارش چندفصلی با تصاویر علمی واقعی، نمودار مقایسه‌ای، جدول‌های تحلیلی، چکیده دوزبانه، استناددهی استاندارد و خروجی چاپی تمیز بدون هیچ‌گونه نشان یا سرصفحه تبلیغاتی.
          </p>
        </div>

        {paper && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>شروع تحقیق جدید</span>
          </button>
        )}
      </div>

      {/* Research Blueprint Configuration Panel */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
        {/* Document Type Selector */}
        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700">
            قالب پژوهش
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {PAPER_TYPES.map((item) => {
              const active = paperType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPaperType(item.id)}
                  className={`text-right p-3.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? "border-[#0F4C81] bg-[#0F4C81]/[0.05] text-[#0F4C81]"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  <div className="text-sm font-bold">{item.label}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {item.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Sample Presets */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-500">
            نمونه موضوعات آماده (شامل درج خودکار تصاویر علمی):
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Core Topic, Course & Level */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              موضوع تحقیق یا عنوان پژوهش *
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="مثلاً: انواع میکروسکوپ و کاربرد آن‌ها همراه با تصویر هر میکروسکوپ..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/10"
            />
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              نام درس یا رشته
            </label>
            <input
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="مثلاً: زیست‌شناسی، فیزیک، برق..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/10"
            />
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              مقطع تحصیلی
            </label>
            <select
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value as AcademicLevel)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            >
              {LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Citation Style, Depth & Visual Layout Options */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              شیوه استناددهی (رفرنس‌نویسی)
            </label>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              {CITATION_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => setCitationStyle(style)}
                  className={`flex-1 min-w-[82px] px-2.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    citationStyle === style
                      ? "bg-white text-[#0F4C81] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              حجم و تعداد فصول تحقیق
            </label>
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {DEPTH_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDepth(opt.id)}
                  className={`flex-1 px-2.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    depth === opt.id
                      ? "bg-white text-[#0F4C81] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label} ({opt.chaptersLabel})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scientific Figures Toggle & Page Design Theme */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={includeImages}
              onChange={(e) => setIncludeImages(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#0F4C81] cursor-pointer"
            />
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#0F4C81]" />
                <span>درج خودکار تصاویر و شکل‌های علمی واقعی در متن تحقیق</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                عکس‌های واقعی مرتبط (مانند تصویر هر نوع میکروسکوپ، دستگاه یا پدیده علمی) را از منابع معتبر علمی پیدا و با زیرنویس شماره‌گذاری‌شده داخل سند و خروجی چاپی درج می‌کند.
              </p>
            </div>
          </label>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-[#0F4C81]" />
              <span>قالب صفحه‌آرایی و جلد چاپی</span>
            </label>
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {COVER_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setCoverTheme(t.id);
                    if (paper) handleUpdateCoverMetadata({ coverTheme: t.id });
                  }}
                  className={`flex-1 px-2.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    coverTheme === t.id
                      ? "bg-white text-[#0F4C81] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Official Cover Page Details */}
        <div className="border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowCoverFields((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
          >
            {showCoverFields ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            <span>
              مشخصات صفحه جلد رسمی دانشگاهی (نام دانشگاه، دانشکده، استاد، دانشجو — اختیاری)
            </span>
          </button>

          {showCoverFields && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-4">
              <input
                type="text"
                value={universityName}
                onChange={(e) => setUniversityName(e.target.value)}
                placeholder="نام دانشگاه (مثلاً: دانشگاه تهران)"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder="نام دانشکده (مثلاً: دانشکده علوم پایه)"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={professorName}
                onChange={(e) => setProfessorName(e.target.value)}
                placeholder="نام استاد راهنما یا استاد درس"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="نام و نام خانوادگی پژوهشگر / دانشجو"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="شماره دانشجویی (اختیاری)"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={academicTerm}
                onChange={(e) => setAcademicTerm(e.target.value)}
                placeholder="نیمسال تحصیلی"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          )}
        </div>

        {/* Reference Materials / Notes Upload */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              دستورات ویژه، نکات استاد، عکس‌های مورد انتظار یا متن منبع (اختیاری)
            </label>
            <textarea
              rows={3}
              value={media.sourceText || ""}
              onChange={(e) =>
                setMedia((prev) => ({ ...prev, sourceText: e.target.value }))
              }
              placeholder="مثلاً: عکس هر نوع میکروسکوپ را بگذار، مزایا و معایب هر کدام را در جدول مقایسه کن، یا سرفصل و جزوه استاد را اینجا وارد و ضمیمه کن..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/10 resize-y"
            />
          </div>
          <MultimodalComposer
            media={media}
            onMediaChange={setMedia}
            disabled={isGenerating}
            onTranscriptReceived={(text) =>
              setMedia((prev) => ({
                ...prev,
                sourceText: prev.sourceText
                  ? `${prev.sourceText}\n\n${text}`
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
          />
        </div>

        {errorMsg && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {paper &&
              completedChapterCount < plannedChapterCount &&
              !isGenerating && (
                <button
                  type="button"
                  onClick={handleRetryAllFailedChapters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0c3d68] rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تکمیل خودکار فصل‌های ناتمام</span>
                </button>
              )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerate}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0c3d68] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال نگارش تحقیق و آماده‌سازی تصاویر...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>ساخت تحقیق حرفه‌ای و آماده تحویل</span>
              </>
            )}
          </button>

          {statusLabel && (
            <span className="text-xs font-medium text-[#0F4C81] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{statusLabel}</span>
            </span>
          )}
        </div>
      </section>

      {/* Generated Research Paper Workspace */}
      {paper && (
        <section className="space-y-5">
          {/* Action Toolbar & Quiet Metadata */}
          <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  {paper.persianTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span>
                    {PAPER_TYPES.find((t) => t.id === paper.paperType)?.label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {toPersianDigits(completedChapterCount)} از{" "}
                    {toPersianDigits(plannedChapterCount)} فصل
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{toPersianDigits(totalFigureCount)} تصویر علمی</span>
                  <span aria-hidden="true">·</span>
                  <span>حدود {toPersianDigits(totalWordCount)} کلمه</span>
                  <span aria-hidden="true">·</span>
                  <span>تخمین {toPersianDigits(estimatedPages)} صفحه</span>
                  {savedNotice && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        ذخیره شد
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportResearchPaperToWord(paper)}
                  disabled={paper.chapters.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0c3d68] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>دانلود فایل ورد قابل ویرایش</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={isExportingPdf || paper.chapters.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{pdfProgress || "دانلود پی‌دی‌اف تمیز (بدون نشان)"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyFullMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {copiedAll ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedAll ? "کپی شد" : "کپی متن کامل"}</span>
                </button>
              </div>
            </div>

            {/* Live Chapter Progress Strip */}
            {plannedChapterCount > 0 && (
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F4C81] transition-all duration-500"
                    style={{
                      width: `${Math.round(
                        (completedChapterCount / plannedChapterCount) * 100
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  {paper.chaptersPlan.map((plan, idx) => {
                    const st = chapterStatuses[idx] || "pending";
                    return (
                      <div
                        key={plan.chapterNumber}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span
                          className={
                            st === "done"
                              ? "text-emerald-700 font-medium"
                              : st === "generating"
                              ? "text-[#0F4C81] font-semibold"
                              : st === "error"
                              ? "text-red-600 font-semibold"
                              : "text-slate-400"
                          }
                        >
                          فصل {toPersianDigits(plan.chapterNumber)}
                          {st === "done"
                            ? " ✓"
                            : st === "generating"
                            ? " (در حال نگارش...)"
                            : st === "error"
                            ? " (خطا)"
                            : ""}
                        </span>
                        {st === "error" && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateChapter(idx)}
                            className="text-[11px] font-semibold text-[#0F4C81] underline cursor-pointer"
                          >
                            تلاش مجدد
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {!isGenerating &&
                    completedChapterCount < plannedChapterCount && (
                      <button
                        type="button"
                        onClick={handleRetryAllFailedChapters}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-[#0F4C81] hover:bg-[#0c3d68] px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>تکمیل همه فصول ناتمام</span>
                      </button>
                    )}
                </div>
              </div>
            )}

            {/* Viewer Navigation Tabs + Live Theme Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[
                  {
                    id: "document",
                    label: "نمای چاپی کامل سند",
                    icon: FileText,
                  },
                  {
                    id: "frontmatter",
                    label: "ویرایش صفحه جلد و چکیده‌ها",
                    icon: BookOpenCheck,
                  },
                  {
                    id: "references",
                    label: `منابع (${toPersianDigits(paper.references.length)})`,
                    icon: BookMarked,
                  },
                  {
                    id: "chapters",
                    label: "مدیریت، تصاویر و بسط فصول",
                    icon: ListTree,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setActiveTab(
                          tab.id as
                            | "document"
                            | "frontmatter"
                            | "references"
                            | "chapters"
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        active
                          ? "bg-white text-[#0F4C81] shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 text-[11px]">
                {COVER_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setCoverTheme(t.id);
                      handleUpdateCoverMetadata({ coverTheme: t.id });
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      activeTheme === t.id
                        ? "bg-[#0F4C81] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* TAB 1: PUBLICATION-GRADE A4 PRINT DOCUMENT (100% BRAND-FREE) */}
          {activeTab === "document" && (
            <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-3 sm:p-6 lg:p-8">
              <div
                ref={pdfContainerRef}
                className="max-w-[820px] mx-auto bg-white shadow-sm border border-slate-200/90 rounded-xl px-6 py-8 sm:px-12 sm:py-12 space-y-10 text-slate-900"
              >
                {/* PAGE 1: OFFICIAL PERSIAN UNIVERSITY COVER SHEET */}
                <div
                  data-pdf-block
                  data-pdf-page-break="after"
                  className={
                    activeTheme === "classic_university"
                      ? "border-[4px] border-double border-[#0F4C81] rounded-sm px-6 py-10 sm:px-10 sm:py-14 text-center space-y-8 bg-white"
                      : activeTheme === "journal_editorial"
                      ? "border-t-4 border-b-2 border-[#0F4C81] px-4 py-10 sm:px-8 sm:py-12 text-center space-y-7 bg-white"
                      : "border-r-4 border-[#0F4C81] bg-slate-50/40 px-7 py-10 sm:px-10 sm:py-14 text-right space-y-8 rounded-l-lg"
                  }
                >
                  <p
                    className={`text-base sm:text-lg font-bold text-[#0F4C81] tracking-wide ${
                      activeTheme === "modern_academic" ? "text-right" : "text-center"
                    }`}
                  >
                    به نام خداوند جان و خرد
                  </p>

                  {(paper.universityName || paper.facultyName) && (
                    <div className="space-y-1">
                      {paper.universityName && (
                        <p className="text-lg font-extrabold text-slate-900">
                          {paper.universityName}
                        </p>
                      )}
                      {paper.facultyName && (
                        <p className="text-sm font-medium text-slate-600">
                          {paper.facultyName}
                        </p>
                      )}
                    </div>
                  )}

                  <div
                    className={`py-6 space-y-3.5 ${
                      activeTheme === "modern_academic"
                        ? "border-y border-slate-200"
                        : "border-y border-slate-200 max-w-2xl mx-auto"
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0F4C81] tracking-wide">
                      {PAPER_TYPES.find((t) => t.id === paper.paperType)?.label} ·
                      مقطع {paper.academicLevel}
                    </p>
                    <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-950 leading-[1.75]">
                      {paper.persianTitle}
                    </h1>
                    {paper.englishTitle && (
                      <p
                        dir="ltr"
                        className={`text-sm sm:text-base font-medium text-slate-600 font-serif leading-relaxed ${
                          activeTheme === "modern_academic"
                            ? "text-left"
                            : "text-center"
                        }`}
                      >
                        {paper.englishTitle}
                      </p>
                    )}
                  </div>

                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-8 text-xs sm:text-sm text-right pt-3 ${
                      activeTheme === "modern_academic"
                        ? "max-w-xl"
                        : "max-w-lg mx-auto"
                    }`}
                  >
                    {paper.courseName && (
                      <div className="border-b border-slate-100 pb-2">
                        <span className="text-slate-500">عنوان درس: </span>
                        <span className="font-bold text-slate-900">
                          {paper.courseName}
                        </span>
                      </div>
                    )}
                    {paper.professorName && (
                      <div className="border-b border-slate-100 pb-2">
                        <span className="text-slate-500">استاد راهنما: </span>
                        <span className="font-bold text-slate-900">
                          {paper.professorName}
                        </span>
                      </div>
                    )}
                    {paper.studentName && (
                      <div className="border-b border-slate-100 pb-2">
                        <span className="text-slate-500">پژوهشگر: </span>
                        <span className="font-bold text-slate-900">
                          {paper.studentName}
                          {paper.studentId ? ` (${paper.studentId})` : ""}
                        </span>
                      </div>
                    )}
                    <div className="border-b border-slate-100 pb-2">
                      <span className="text-slate-500">شیوه استناددهی: </span>
                      <span className="font-bold text-slate-900">
                        {paper.citationStyle}
                      </span>
                    </div>
                    {paper.academicTerm && (
                      <div className="border-b border-slate-100 pb-2 sm:col-span-2">
                        <span className="text-slate-500">نیمسال تحصیلی: </span>
                        <span className="font-bold text-slate-900">
                          {paper.academicTerm}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* TABLE OF CONTENTS + LIST OF FIGURES & TABLES */}
                <div data-pdf-block className="space-y-6 pb-4">
                  <div className="space-y-3">
                    <h2 className="text-base font-extrabold text-[#0F4C81] border-b-2 border-[#0F4C81]/20 pb-2">
                      فهرست مطالب
                    </h2>
                    <div className="divide-y divide-slate-100 text-sm">
                      {paper.chaptersPlan.map((plan) => (
                        <div
                          key={plan.chapterNumber}
                          className="py-2 flex items-baseline justify-between gap-4"
                        >
                          <span className="font-semibold text-slate-800">
                            فصل {toPersianDigits(plan.chapterNumber)}:{" "}
                            {plan.title}
                          </span>
                          <span className="text-xs text-slate-400 shrink-0">
                            {plan.subheadings.length > 0
                              ? `${toPersianDigits(plan.subheadings.length)} زیربخش`
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {allFiguresIndex.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <h3 className="text-sm font-bold text-[#0F4C81] border-b border-slate-200 pb-1.5">
                        فهرست شکل‌ها و تصاویر علمی
                      </h3>
                      <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {allFiguresIndex.map((f, i) => (
                          <div
                            key={i}
                            className="py-1.5 flex items-baseline gap-3"
                          >
                            <span className="font-bold text-[#0F4C81] shrink-0">
                              {f.label}
                            </span>
                            <span className="text-slate-700">{f.caption}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {allTablesIndex.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <h3 className="text-sm font-bold text-[#0F4C81] border-b border-slate-200 pb-1.5">
                        فهرست جدول‌ها
                      </h3>
                      <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {allTablesIndex.map((t, i) => (
                          <div
                            key={i}
                            className="py-1.5 flex items-baseline gap-3"
                          >
                            <span className="font-bold text-[#0F4C81] shrink-0">
                              {t.label}
                            </span>
                            <span className="text-slate-700">{t.caption}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* PERSIAN & ENGLISH ABSTRACTS */}
                <div
                  data-pdf-block
                  className="space-y-5 border-t border-slate-200 pt-6"
                >
                  <div className="space-y-2.5 bg-slate-50/70 border border-slate-200/80 rounded-lg p-5">
                    <h2 className="text-base font-extrabold text-[#0F4C81]">
                      چکیده
                    </h2>
                    <p className="text-[14.5px] leading-[2.2] text-slate-800 text-justify">
                      {paper.persianAbstract}
                    </p>
                    {paper.persianKeywords.length > 0 && (
                      <p className="text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                        <span className="font-bold text-slate-900">
                          کلیدواژه‌ها:{" "}
                        </span>
                        {paper.persianKeywords.join("، ")}
                      </p>
                    )}
                  </div>

                  {paper.englishAbstract && (
                    <div
                      dir="ltr"
                      className="space-y-2 bg-slate-50/50 border border-slate-200/70 rounded-lg p-5 text-left"
                    >
                      <h2 className="text-sm font-bold text-[#0F4C81] tracking-wide uppercase">
                        Abstract
                      </h2>
                      <p className="text-[13.5px] leading-7 text-slate-700 text-justify font-serif">
                        {paper.englishAbstract}
                      </p>
                      {paper.englishKeywords.length > 0 && (
                        <p className="text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                          <strong className="text-slate-800">Keywords: </strong>
                          {paper.englishKeywords.join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* RESEARCH QUESTIONS, HYPOTHESES & METHODOLOGY */}
                {(paper.researchQuestions.length > 0 ||
                  paper.methodologySummary) && (
                  <div
                    data-pdf-block
                    className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 pt-6"
                  >
                    {paper.researchQuestions.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-extrabold text-[#0F4C81]">
                          پرسش‌های اصلی پژوهش
                        </h3>
                        <ol className="list-decimal pr-5 space-y-1.5 text-sm leading-7 text-slate-700">
                          {paper.researchQuestions.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <div className="space-y-3">
                      {paper.hypotheses.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-extrabold text-[#0F4C81]">
                            فرضیه‌ها و گزاره‌های تحلیلی
                          </h3>
                          <ul className="list-disc pr-5 space-y-1 text-sm leading-7 text-slate-700">
                            {paper.hypotheses.map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {paper.methodologySummary && (
                        <div className="space-y-1">
                          <h3 className="text-xs font-extrabold text-[#0F4C81]">
                            روش‌شناسی پژوهش
                          </h3>
                          <p className="text-sm leading-7 text-slate-700 text-justify">
                            {paper.methodologySummary}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* CHAPTERS — EACH SUB-COMPONENT IS A CLEAN [data-pdf-block] SO NOTHING CLIPS OR OVERFLOWS */}
                {paper.chapters.map((ch) => (
                  <div key={ch.chapterNumber} className="space-y-6">
                    {/* Chapter Header Block */}
                    <header
                      data-pdf-block
                      data-pdf-page-break="before"
                      className="border-b-2 border-[#0F4C81] pb-3 pt-2 flex items-end justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-[#0F4C81] tracking-wide">
                          فصل {toPersianDigits(ch.chapterNumber)}
                        </p>
                        <h2 className="text-xl sm:text-[22px] font-extrabold text-slate-950 leading-snug">
                          {ch.title}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openFigurePicker({
                            chapterNumber: ch.chapterNumber,
                            initialQuery: ch.title,
                            initialCaption: `تصویر علمی مرتبط با ${ch.title}`,
                          })
                        }
                        className="no-print inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F4C81] bg-[#0F4C81]/8 hover:bg-[#0F4C81]/15 rounded-lg shrink-0 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>افزودن تصویر</span>
                      </button>
                    </header>

                    {/* Chapter Prose Body */}
                    <div
                      data-pdf-block
                      className="text-[15px] leading-[2.25] text-slate-800 text-justify"
                    >
                      <AcademicMarkdown content={ch.bodyMarkdown} />
                    </div>

                    {/* Chapter Embedded Scientific Figures */}
                    {(ch.figures || [])
                      .filter((fig) => Boolean(fig.imageUrl))
                      .map((fig, fIdx) => (
                        <figure
                          key={fig.id}
                          data-pdf-block
                          className="my-5 border border-slate-200 rounded-xl bg-white p-4 sm:p-5 space-y-3"
                        >
                          <div className="bg-slate-50/70 border border-slate-100 rounded-lg p-3 flex items-center justify-center">
                            <img
                              src={fig.imageUrl}
                              alt={fig.caption}
                              className="max-h-72 w-auto max-w-full object-contain rounded"
                            />
                          </div>
                          <figcaption className="space-y-1.5 text-center">
                            <p className="text-xs sm:text-[13px] font-bold text-[#0F4C81]">
                              شکل {toPersianDigits(ch.chapterNumber)}-
                              {toPersianDigits(fIdx + 1)}: {fig.caption}
                            </p>
                            {fig.explanation && (
                              <p className="text-xs leading-relaxed text-slate-600 text-justify max-w-2xl mx-auto">
                                {fig.explanation}
                              </p>
                            )}
                          </figcaption>

                          <div className="no-print flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() =>
                                openFigurePicker({
                                  chapterNumber: ch.chapterNumber,
                                  figureId: fig.id,
                                  initialQuery: fig.imageQuery,
                                  initialCaption: fig.caption,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0F4C81] bg-[#0F4C81]/8 hover:bg-[#0F4C81]/15 rounded-md cursor-pointer"
                            >
                              <Search className="w-3 h-3" />
                              <span>تغییر یا آپلود عکس</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveFigure(ch.chapterNumber, fig.id)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حذف</span>
                            </button>
                          </div>
                        </figure>
                      ))}

                    {/* Chapter Quantitative Comparison Chart */}
                    {ch.chartData && ch.chartData.items?.length >= 2 && (
                      <div
                        data-pdf-block
                        className="my-4 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/50 space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                          <h4 className="text-xs sm:text-sm font-bold text-[#0F4C81] flex items-center gap-1.5">
                            <BarChart3 className="w-4 h-4 shrink-0" />
                            <span>
                              نمودار {toPersianDigits(ch.chapterNumber)}-۱:{" "}
                              {ch.chartData.title}
                            </span>
                          </h4>
                          {ch.chartData.unit && (
                            <span className="text-[11px] text-slate-500 font-medium">
                              واحد: {ch.chartData.unit}
                            </span>
                          )}
                        </div>
                        <div className="space-y-2.5">
                          {(() => {
                            const maxVal = Math.max(
                              1,
                              ...ch.chartData.items.map((it) =>
                                Math.abs(Number(it.value) || 0)
                              )
                            );
                            return ch.chartData.items.map((item, idx) => {
                              const pct = Math.max(
                                6,
                                Math.round(
                                  ((Math.abs(Number(item.value)) || 0) / maxVal) *
                                    100
                                )
                              );
                              return (
                                <div key={idx} className="space-y-1">
                                  <div className="flex items-center justify-between gap-3 text-xs">
                                    <span className="font-semibold text-slate-800">
                                      {item.label}
                                    </span>
                                    <span className="font-bold text-[#0F4C81] tabular-nums">
                                      {item.displayValue ||
                                        toPersianDigits(item.value)}
                                    </span>
                                  </div>
                                  <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-[#0F4C81] rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    )}

                    {/* Chapter Key Formula */}
                    {ch.keyFormulaLatex && (
                      <div
                        data-pdf-block
                        className="py-3.5 px-5 bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        <p className="text-xs font-bold text-[#0F4C81] mb-2">
                          رابطه / مدل کلیدی فصل {toPersianDigits(ch.chapterNumber)}
                        </p>
                        <AcademicMarkdown
                          content={ch.keyFormulaLatex}
                          displayMath
                        />
                      </div>
                    )}

                    {/* Chapter Academic Tables */}
                    {(ch.tables || []).map((tbl, tIdx) => (
                      <div key={tIdx} data-pdf-block className="space-y-2 my-4">
                        <p className="text-xs sm:text-[13px] font-bold text-[#0F4C81]">
                          جدول {toPersianDigits(ch.chapterNumber)}-
                          {toPersianDigits(tIdx + 1)}: {tbl.caption}
                        </p>
                        <div className="overflow-x-auto border border-slate-300 rounded-lg">
                          <table className="w-full text-xs sm:text-[13px] text-right border-collapse">
                            <thead className="bg-[#0F4C81]/8 text-[#0F4C81]">
                              <tr>
                                {tbl.headers.map((h, hi) => (
                                  <th
                                    key={hi}
                                    className="px-3.5 py-2.5 font-bold border-b border-slate-300"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {tbl.rows.map((row, ri) => (
                                <tr
                                  key={ri}
                                  className={
                                    ri % 2 === 1 ? "bg-slate-50/70" : "bg-white"
                                  }
                                >
                                  {row.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className="px-3.5 py-2.5 text-slate-700 leading-relaxed align-top"
                                    >
                                      <AcademicMarkdown content={cell} inline />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}

                    {/* Chapter Analytical Insight & Conclusion */}
                    {(ch.analyticalInsight || ch.chapterConclusion) && (
                      <div data-pdf-block className="space-y-3">
                        {ch.analyticalInsight && (
                          <div className="bg-slate-50 border-r-4 border-[#0F4C81] border-y border-l border-slate-200 rounded-l-lg px-4 py-3.5 space-y-1">
                            <p className="text-xs font-bold text-[#0F4C81]">
                              تحلیل و دستاورد کلیدی فصل
                            </p>
                            <div className="text-sm leading-[2.05] text-slate-800 text-justify">
                              <AcademicMarkdown
                                content={ch.analyticalInsight}
                                inline
                              />
                            </div>
                          </div>
                        )}

                        {ch.chapterConclusion && (
                          <div className="text-sm leading-[2.15] text-slate-700 text-justify pt-1">
                            <span className="font-bold text-slate-900">
                              جمع‌بندی فصل {toPersianDigits(ch.chapterNumber)}:{" "}
                            </span>
                            <AcademicMarkdown
                              content={ch.chapterConclusion}
                              inline
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {isGenerating && completedChapterCount < plannedChapterCount && (
                  <div className="no-print py-6 text-center space-y-2 text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0F4C81] mx-auto" />
                    <p>{statusLabel || "در حال نگارش فصل بعدی..."}</p>
                  </div>
                )}

                {/* OVERALL CONCLUSION & FUTURE WORK */}
                {paper.overallConclusion && (
                  <div
                    data-pdf-block
                    data-pdf-page-break="before"
                    className="space-y-4 pt-4"
                  >
                    <h2 className="text-lg font-extrabold text-[#0F4C81] border-b-2 border-[#0F4C81] pb-2">
                      جمع‌بندی نهایی و پیشنهادهای پژوهشی
                    </h2>
                    <div className="text-[15px] leading-[2.2] text-slate-800 text-justify">
                      <AcademicMarkdown content={paper.overallConclusion} />
                    </div>
                    {paper.futureRecommendations &&
                      paper.futureRecommendations.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            پیشنهادها برای پژوهش‌های آتی
                          </h3>
                          <ul className="list-disc pr-5 space-y-1.5 text-sm leading-7 text-slate-700 text-justify">
                            {paper.futureRecommendations.map((rec, i) => (
                              <li key={i}>{rec}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}

                {/* ACADEMIC REFERENCES */}
                {paper.references.length > 0 && (
                  <div
                    data-pdf-block
                    data-pdf-page-break="before"
                    className="space-y-4 pt-4"
                  >
                    <h2 className="text-lg font-extrabold text-[#0F4C81] border-b-2 border-[#0F4C81] pb-2">
                      فهرست منابع و مآخذ ({paper.citationStyle})
                    </h2>
                    <div className="space-y-2.5 text-[13.5px] leading-7 text-slate-700">
                      {paper.references.map((ref) => (
                        <div
                          key={ref.id}
                          dir="auto"
                          className="flex items-start gap-2"
                        >
                          <span className="font-bold text-[#0F4C81] shrink-0">
                            {ref.citationKey}
                          </span>
                          <span>{ref.formattedCitation}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: LIVE EDITABLE COVER PAGE & BILINGUAL ABSTRACTS */}
          {activeTab === "frontmatter" && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ویرایش مشخصات صفحه جلد رسمی
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  تغییرات شما بلافاصله در نمای چاپی، فایل پی‌دی‌اف و فایل ورد اعمال می‌شود.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    نام دانشگاه
                  </label>
                  <input
                    type="text"
                    value={paper.universityName}
                    onChange={(e) => {
                      setUniversityName(e.target.value);
                      handleUpdateCoverMetadata({
                        universityName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    نام دانشکده
                  </label>
                  <input
                    type="text"
                    value={paper.facultyName || ""}
                    onChange={(e) => {
                      setFacultyName(e.target.value);
                      handleUpdateCoverMetadata({
                        facultyName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    نام درس
                  </label>
                  <input
                    type="text"
                    value={paper.courseName}
                    onChange={(e) => {
                      setCourseName(e.target.value);
                      handleUpdateCoverMetadata({ courseName: e.target.value });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    استاد راهنما / درس
                  </label>
                  <input
                    type="text"
                    value={paper.professorName}
                    onChange={(e) => {
                      setProfessorName(e.target.value);
                      handleUpdateCoverMetadata({
                        professorName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    نام دانشجو / پژوهشگر
                  </label>
                  <input
                    type="text"
                    value={paper.studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      handleUpdateCoverMetadata({
                        studentName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    شماره دانشجویی
                  </label>
                  <input
                    type="text"
                    value={paper.studentId || ""}
                    onChange={(e) => {
                      setStudentId(e.target.value);
                      handleUpdateCoverMetadata({ studentId: e.target.value });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-[#0F4C81]">
                    چکیده فارسی
                  </h4>
                  <p className="text-sm leading-8 text-slate-700 text-justify">
                    {paper.persianAbstract}
                  </p>
                </div>
                {paper.englishAbstract && (
                  <div
                    dir="ltr"
                    className="space-y-1.5 text-left pt-3 border-t border-slate-100"
                  >
                    <h4 className="text-sm font-bold text-[#0F4C81]">
                      English Abstract
                    </h4>
                    <p className="text-sm leading-7 text-slate-700 text-justify font-serif">
                      {paper.englishAbstract}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: REFERENCES MANAGER */}
          {activeTab === "references" && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  فهرست منابع و استنادات ({paper.citationStyle})
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  هر منبع را با یک کلیک کپی کنید و پیش از تحویل نهایی، اطلاعات کتابشناختی را بررسی نمایید.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {paper.references.map((ref) => (
                  <div
                    key={ref.id}
                    className="py-3.5 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <p
                        dir="auto"
                        className="text-sm text-slate-800 leading-relaxed"
                      >
                        <span className="font-bold text-[#0F4C81] ml-1.5">
                          {ref.citationKey}
                        </span>
                        {ref.formattedCitation}
                      </p>
                      {ref.relevanceNote && (
                        <p className="text-xs text-slate-500">
                          کاربرد در پژوهش: {ref.relevanceNote}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyReference(ref)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
                    >
                      {copiedRefId === ref.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedRefId === ref.id ? "کپی شد" : "کپی"}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: CHAPTER MANAGEMENT, FIGURES & CUSTOM REWRITE */}
          {activeTab === "chapters" && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  مدیریت فصول، افزودن تصاویر علمی و بازنویسی تخصصی
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  می‌توانید به هر فصل تصویر علمی جدید اضافه کنید یا دستور ویژه‌ای بنویسید و همان فصل را عمیق‌تر بازنویسی نمایید.
                </p>
              </div>
              <div className="divide-y divide-slate-200">
                {paper.chaptersPlan.map((plan, idx) => {
                  const st = chapterStatuses[idx] || "pending";
                  const existing = paper.chapters.find(
                    (c) => c.chapterNumber === plan.chapterNumber
                  );
                  const figCount = (existing?.figures || []).filter(
                    (f) => f.imageUrl
                  ).length;
                  return (
                    <div key={plan.chapterNumber} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold text-slate-900">
                            فصل {toPersianDigits(plan.chapterNumber)}:{" "}
                            {plan.title}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {plan.goal}
                            {existing?.wordCount
                              ? ` · حدود ${toPersianDigits(
                                  existing.wordCount
                                )} کلمه · ${toPersianDigits(figCount)} تصویر`
                              : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {existing && (
                            <button
                              type="button"
                              onClick={() =>
                                openFigurePicker({
                                  chapterNumber: plan.chapterNumber,
                                  initialQuery:
                                    plan.suggestedFigures?.[0] || plan.title,
                                  initialCaption: `شکل مرتبط با ${plan.title}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>افزودن عکس</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={st === "generating"}
                            onClick={() =>
                              handleRegenerateChapter(
                                idx,
                                rewriteNotes[idx] || ""
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {st === "generating" ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {existing
                                ? "بازنویسی / بسط این فصل"
                                : "تولید این فصل"}
                            </span>
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={rewriteNotes[idx] || ""}
                        onChange={(e) =>
                          setRewriteNotes((prev) => ({
                            ...prev,
                            [idx]: e.target.value,
                          }))
                        }
                        placeholder="دستور اختیاری برای این فصل (مثلاً: جزئیات فنی و مقایسه عددی بیشتر و تصویر میکروسکوپ فلورسانس اضافه کن)"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* INLINE ACADEMIC IMAGE SEARCH & UPLOAD MODAL */}
      {pickerTarget && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-900">
                  انتخاب یا بارگذاری تصویر علمی برای فصل{" "}
                  {toPersianDigits(pickerTarget.chapterNumber)}
                </h3>
                <p className="text-[11px] text-slate-500">
                  تصویر علمی مرتبط را جست‌وجو کنید یا مستقیم از دستگاه خود انتخاب نمایید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerTarget(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  عنوان (زیرنویس فارسی شکل در تحقیق)
                </label>
                <input
                  type="text"
                  value={pickerCaption}
                  onChange={(e) => setPickerCaption(e.target.value)}
                  placeholder="مثلاً: میکروسکوپ الکترونی روبشی و اجزای اصلی آن"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void searchPickerImages(pickerQuery);
                  }}
                  placeholder="عبارت جست‌وجوی علمی (بهتر است انگلیسی باشد، مثلاً: Optical microscope)"
                  className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
                <button
                  type="button"
                  disabled={pickerLoading}
                  onClick={() => void searchPickerImages(pickerQuery)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0c3d68] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {pickerLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>جست‌وجو</span>
                </button>
                <button
                  type="button"
                  onClick={() => figureUploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>آپلود از دستگاه</span>
                </button>
                <input
                  ref={figureUploadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadFigureFile}
                  className="hidden"
                />
              </div>

              {pickerError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {pickerError}
                </div>
              )}

              {pickerLoading && (
                <div className="py-10 text-center space-y-2 text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0F4C81] mx-auto" />
                  <p>در حال جست‌وجو و دریافت تصاویر علمی...</p>
                </div>
              )}

              {!pickerLoading && pickerResults.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pickerResults.map((cand, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        applyFigureSelection(cand.imageUrl, cand.sourceCredit)
                      }
                      className="group text-right border border-slate-200 hover:border-[#0F4C81] rounded-xl overflow-hidden bg-white transition-all cursor-pointer flex flex-col"
                    >
                      <div className="h-32 bg-slate-50 flex items-center justify-center p-2">
                        <img
                          src={cand.imageUrl}
                          alt={cand.title}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="p-2 border-t border-slate-100 text-[11px] text-slate-600 truncate group-hover:text-[#0F4C81] font-medium">
                        {cand.title}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
