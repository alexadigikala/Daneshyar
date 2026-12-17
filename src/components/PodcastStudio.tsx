import { useEffect, useMemo, useRef, useState } from "react";
import {
  Headphones,
  Play,
  Pause,
  Download,
  Loader2,
  Volume2,
  BookOpen,
  Sparkles,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  PenLine,
  Eye,
  EyeOff,
  AlertTriangle,
  Compass,
  Zap,
  RefreshCw,
  Clock,
  Globe,
  PackageCheck,
  FileAudio,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  InternationalSourceStyle,
  ModuleLaunchPreset,
  PodcastChapter,
  PodcastData,
  PodcastOutlinePart,
  PodcastSegment,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import {
  createWavBlob,
  createWavBlobUrl,
  getWavDurationSeconds,
  mergeWavBase64Clips,
  mergeWavBlobs,
} from "../utils/wavHelper";
import {
  buildOfflinePodcastClassroomHtml,
  OfflinePartAudioSource,
} from "../utils/podcastOfflineExporter";

interface PodcastStudioProps {
  initialData?: PodcastData | null;
  launchPreset?: ModuleLaunchPreset | null;
  onSaveItem: (
    title: string,
    subtitle: string,
    data: PodcastData,
    saveId?: string
  ) => void;
}

interface QaEntry {
  question: string;
  writtenAnswer: string;
  spokenSummary: string;
  audioUrl?: string;
}

interface SegmentWindow {
  index: number;
  start: number;
  end: number;
}

interface PartAudioCache {
  url: string;
  wavBlob: Blob;
  timings: SegmentWindow[];
  durationSec: number;
}

type PartGenerationStatus = "pending" | "generating" | "done" | "error";

const SAMPLE_TOPICS = [
  {
    topic:
      "فصل ۱: اندازه‌گیری، یکاها و تحلیل ابعادی (تشخیص یکای کمیت‌های جدید)",
    book: "فیزیک پایه ۱ هالیدی — جلد اول",
  },
  {
    topic: "حرکت با شتاب ثابت در یک بعد و سقوط آزاد (تحلیل نمودارها و روش‌های حل)",
    book: "فیزیک پایه ۱ هالیدی — جلد اول",
  },
  {
    topic:
      "مشتق، انتگرال‌گیری به روش تغییر متغیر و جز به جز و کاربردهای هندسی",
    book: "حساب دیفرانسیل و انتگرال توماس (ریاضی عمومی ۱)",
  },
  {
    topic:
      "تحلیل گره، تحلیل مش و پاسخ گذرا در مدارهای مرتبه اول و دوم RLC",
    book: "مبانی مدارهای الکتریکی سادیکو",
  },
];

const PERSIAN_LETTERS = ["الف", "ب", "ج", "د"];

async function fetchJsonWithRetry<T = Record<string, unknown>>(
  url: string,
  payload: unknown,
  fallbackError: string,
  maxAttempts = 3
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
        const isTransient =
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504 ||
          res.status === 429 ||
          !data ||
          (hasPayloadError &&
            (String(data?.error).includes("شلوغ") ||
              String(data?.error).includes("موقتاً")));
        const msg = hasPayloadError
          ? String(data?.error)
          : res.status === 504 || rawText.trim().startsWith("<")
          ? "زمان پاسخ‌دهی سرور به پایان رسید. لطفاً دکمه تلاش مجدد را بزنید."
          : fallbackError;
        lastError = new Error(msg);
        if (isTransient && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        throw lastError;
      }

      return data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(fallbackError);
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error(fallbackError);
}

/**
 * Splits segments into safe batches so each Gemini TTS request stays under ~1,600 chars
 * and 2-3 turns, preventing clipping or long-audio timeout on 12-16 minute lecture parts.
 */
function chunkSegmentsForTts(segments: PodcastSegment[]): PodcastSegment[][] {
  const groups: PodcastSegment[][] = [];
  let current: PodcastSegment[] = [];
  let currentChars = 0;

  for (const seg of segments) {
    const len = (seg.text || "").length;
    if (
      current.length > 0 &&
      (current.length >= 2 || currentChars + len > 1550)
    ) {
      groups.push(current);
      current = [seg];
      currentChars = len;
    } else {
      current.push(seg);
      currentChars += len;
    }
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

export function PodcastStudio({
  initialData,
  launchPreset,
  onSaveItem,
}: PodcastStudioProps) {
  const [sourceMode, setSourceMode] = useState<"textbook" | "student_sources">(
    "textbook"
  );
  const [topic, setTopic] = useState("");
  const [textbook, setTextbook] = useState("");
  const [studentSourceText, setStudentSourceText] = useState("");
  const [format, setFormat] = useState<"dialogue" | "lecture">(
    initialData?.format || "dialogue"
  );
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [targetDurationMin, setTargetDurationMin] = useState<60 | 90>(90);
  const [internationalSourceStyle, setInternationalSourceStyle] =
    useState<InternationalSourceStyle>(
      initialData?.internationalSourceStyle || "global_mix"
    );
  const [media, setMedia] = useState<AttachedMedia>({});

  const [podcast, setPodcast] = useState<PodcastData | null>(
    initialData || null
  );
  const [activePartIdx, setActivePartIdx] = useState(0);
  const [partStatuses, setPartStatuses] = useState<
    Record<number, PartGenerationStatus>
  >({});
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [generationStatusLabel, setGenerationStatusLabel] = useState<
    string | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Per-part audio cache + unified active player + synced blackboard
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const qaAudioRef = useRef<HTMLAudioElement | null>(null);
  const generationSessionRef = useRef(0);
  const activeSaveIdRef = useRef<string | null>(null);
  const podcastRef = useRef<PodcastData | null>(podcast);
  podcastRef.current = podcast;

  const [partAudioMap, setPartAudioMap] = useState<
    Record<number, PartAudioCache>
  >({});
  const partAudioMapRef = useRef<Record<number, PartAudioCache>>({});
  partAudioMapRef.current = partAudioMap;

  const [synthesizingPartIdx, setSynthesizingPartIdx] = useState<number | null>(
    null
  );
  const [audioProgressText, setAudioProgressText] = useState<string | null>(
    null
  );
  const [exportingBundleMode, setExportingBundleMode] = useState<
    null | "classroom_html" | "full_wav"
  >(null);
  const [exportProgressLabel, setExportProgressLabel] = useState<string | null>(
    null
  );
  const cancelExportRef = useRef(false);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState(0);
  const [showAllBoardSteps, setShowAllBoardSteps] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Interactive Quiz, Practice & Q&A state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [revealedPractice, setRevealedPractice] = useState<
    Record<number, boolean>
  >({});
  const [studyTab, setStudyTab] = useState<
    "transcript" | "methods" | "practice" | "qa"
  >("transcript");
  const [qaInput, setQaInput] = useState("");
  const [qaList, setQaList] = useState<QaEntry[]>([]);
  const [isAskingQa, setIsAskingQa] = useState(false);
  const [synthesizingQaIdx, setSynthesizingQaIdx] = useState<number | null>(
    null
  );

  // Cleanup created WAV blob URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(partAudioMapRef.current).forEach((entry) => {
        if (entry?.url) URL.revokeObjectURL(entry.url);
      });
    };
  }, []);

  const clearAudioCache = () => {
    Object.values(partAudioMapRef.current).forEach((entry) => {
      if (entry?.url) URL.revokeObjectURL(entry.url);
    });
    setPartAudioMap({});
    setSynthesizingPartIdx(null);
    setAudioProgressText(null);
  };

  const resetClassroomState = () => {
    generationSessionRef.current += 1;
    clearAudioCache();
    setPodcast(null);
    setActivePartIdx(0);
    setPartStatuses({});
    setActiveSegmentIdx(0);
    setQuizAnswers({});
    setRevealedPractice({});
    setQaList([]);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setIsGeneratingScript(false);
    setGenerationStatusLabel(null);
  };

  const chapters = podcast?.chapters || [];
  const outlineList = podcast?.outlineParts || [];
  const getChapterByPartIndex = (idx: number): PodcastChapter | undefined => {
    if (outlineList.length === 0) return chapters[idx];
    return chapters.find((c) => c.chapterNumber === idx + 1);
  };

  const activeChapter: PodcastChapter | null = useMemo(() => {
    if (!chapters.length) return null;
    const ch =
      (outlineList.length > 0
        ? chapters.find((c) => c.chapterNumber === activePartIdx + 1)
        : chapters[activePartIdx]) || chapters[0];
    if (!ch) return null;
    return {
      ...ch,
      segments: (ch.segments || []).map((seg) => ({
        ...seg,
        displayName: seg.speaker === "Student" ? "دانشجو" : "استاد",
      })),
    };
  }, [chapters, outlineList.length, activePartIdx]);

  // Aggregate course-wide knowledge across all generated parts
  const courseStudyDeck = useMemo(() => {
    if (!podcast || !podcast.chapters?.length) return null;
    const boardEquations = Array.from(
      new Set(podcast.chapters.flatMap((ch) => ch.boardEquations || []))
    );
    const keyTakeaways = Array.from(
      new Set(podcast.chapters.flatMap((ch) => ch.keyTakeaways || []))
    );
    const testTips = Array.from(
      new Set(podcast.chapters.flatMap((ch) => ch.testTips || []))
    );
    const chapterQuiz = podcast.chapters.flatMap((ch) => ch.chapterQuiz || []);
    const practiceProblems = podcast.chapters.flatMap(
      (ch) => ch.practiceProblems || []
    );
    const commonMistakesAndTraps = podcast.chapters.flatMap(
      (ch) => ch.commonMistakesAndTraps || []
    );
    const alternativeMethodsGuide = podcast.chapters.flatMap(
      (ch) => ch.alternativeMethodsGuide || []
    );
    const loadedMinutes = podcast.chapters.reduce(
      (sum, ch) => sum + (Number(ch.durationEstimateMin) || 0),
      0
    );
    const totalSegmentsCount = podcast.chapters.reduce(
      (sum, ch) => sum + (ch.segments?.length || 0),
      0
    );
    const totalWords = podcast.chapters.reduce(
      (sum, ch) =>
        sum +
        (ch.segments || []).reduce(
          (w, seg) => w + (seg.text ? seg.text.trim().split(/\s+/).length : 0),
          0
        ),
      0
    );

    return {
      boardEquations,
      keyTakeaways,
      testTips,
      chapterQuiz,
      practiceProblems,
      commonMistakesAndTraps,
      alternativeMethodsGuide,
      loadedMinutes,
      totalSegmentsCount,
      totalWords,
    };
  }, [podcast]);

  const activePartAudio = partAudioMap[activePartIdx] || null;
  const activeTimings = activePartAudio?.timings || [];
  const activeAudioUrl = activePartAudio?.url || null;

  // Chalkboard entries for the active part
  const boardEntries = useMemo(() => {
    if (!activeChapter) return [];
    return activeChapter.segments
      .map((seg, segIdx) => ({
        segIdx,
        speaker: seg.speaker,
        stepTitle: seg.boardStep?.stepTitle || "",
        equations: seg.boardStep?.equations || [],
        derivationNote: seg.boardStep?.derivationNote || "",
      }))
      .filter(
        (entry) =>
          entry.equations.length > 0 || Boolean(entry.derivationNote?.trim())
      );
  }, [activeChapter]);

  const activeBoardEntry = useMemo(() => {
    if (boardEntries.length === 0) return null;
    const upToCurrent = boardEntries.filter(
      (b) => b.segIdx <= activeSegmentIdx
    );
    return upToCurrent[upToCurrent.length - 1] || boardEntries[0];
  }, [boardEntries, activeSegmentIdx]);

  const visibleBoardTrail = useMemo(() => {
    if (showAllBoardSteps) return boardEntries;
    return boardEntries.filter((b) => b.segIdx <= activeSegmentIdx);
  }, [boardEntries, activeSegmentIdx, showAllBoardSteps]);

  useEffect(() => {
    if (initialData) {
      generationSessionRef.current += 1;
      clearAudioCache();
      setPodcast(initialData);
      setFormat(initialData.format || "dialogue");
      setInternationalSourceStyle(
        initialData.internationalSourceStyle || "global_mix"
      );
      setActivePartIdx(0);
      const doneMap: Record<number, PartGenerationStatus> = {};
      (initialData.chapters || []).forEach((_, idx) => {
        doneMap[idx] = "done";
      });
      setPartStatuses(doneMap);
      setActiveSegmentIdx(0);
      setQuizAnswers({});
      setRevealedPractice({});
      setQaList([]);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setIsGeneratingScript(false);
      setGenerationStatusLabel(null);
    }
  }, [initialData]);

  useEffect(() => {
    if (launchPreset) {
      resetClassroomState();
      setTopic(launchPreset.topic);
      setTextbook(launchPreset.textbook);
      if (launchPreset.extraNotes) {
        setStudentSourceText(launchPreset.extraNotes.trim());
      }
      setSourceMode(launchPreset.sourceMode || "textbook");
      setErrorMsg(null);
    }
  }, [launchPreset]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const playUrlOnAudioRef = (url: string, startTimeSec = 0) => {
    window.setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.load();
        audioRef.current.playbackRate = playbackRate;
        if (startTimeSec > 0) {
          audioRef.current.currentTime = startTimeSec;
        }
        void audioRef.current.play().catch(() => {});
      }
    }, 45);
  };

  const synthesizePartAudio = async (
    partIndex: number,
    segments: PodcastSegment[],
    podcastFormat: "dialogue" | "lecture",
    autoPlayOnReady = false,
    sessionAtStart?: number
  ): Promise<PartAudioCache | null> => {
    if (segments.length === 0) return null;
    if (partAudioMapRef.current[partIndex]) {
      return partAudioMapRef.current[partIndex];
    }

    setSynthesizingPartIdx(partIndex);
    setErrorMsg(null);

    try {
      const groups = chunkSegmentsForTts(segments);
      const totalChunks = groups.length;
      const base64Clips: string[] = new Array(totalChunks);

      // Synthesize 2 TTS requests in parallel at a time
      for (let i = 0; i < groups.length; i += 2) {
        if (
          sessionAtStart !== undefined &&
          sessionAtStart !== generationSessionRef.current
        ) {
          return null;
        }

        const batchIndices = [i];
        if (i + 1 < groups.length) batchIndices.push(i + 1);

        setAudioProgressText(
          `در حال تولید صوت بخش ${partIndex + 1} (${Math.min(
            i + batchIndices.length,
            totalChunks
          )} از ${totalChunks})...`
        );

        await Promise.all(
          batchIndices.map(async (idx) => {
            const data = await fetchJsonWithRetry<{ audioBase64?: string }>(
              "/api/ai/podcast-audio",
              {
                segments: groups[idx],
                format: podcastFormat,
              },
              "خطا در تولید صوت کلاس",
              3
            );
            base64Clips[idx] = data.audioBase64 as string;
          })
        );
      }

      if (
        sessionAtStart !== undefined &&
        sessionAtStart !== generationSessionRef.current
      ) {
        return null;
      }

      // Compute exact millisecond-accurate segment windows
      const windows: SegmentWindow[] = [];
      let cursor = 0;
      let globalSegIdx = 0;
      for (let k = 0; k < groups.length; k++) {
        const chunkSegs = groups[k];
        const chunkDur = getWavDurationSeconds(base64Clips[k]);
        const weights = chunkSegs.map((s) => Math.max(s.text.length, 25));
        const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
        for (let m = 0; m < chunkSegs.length; m++) {
          const segDur = (weights[m] / totalWeight) * chunkDur;
          windows.push({
            index: globalSegIdx,
            start: cursor,
            end: cursor + segDur,
          });
          cursor += segDur;
          globalSegIdx++;
        }
      }

      let finalBlob: Blob;
      if (base64Clips.length === 1) {
        finalBlob = createWavBlob(base64Clips[0]);
      } else {
        const merged = mergeWavBase64Clips(base64Clips);
        if (!merged) {
          throw new Error("خطا در ترکیب فایل صوتی بخش");
        }
        finalBlob = merged;
      }
      const finalUrl = URL.createObjectURL(finalBlob);

      const cached: PartAudioCache = {
        url: finalUrl,
        wavBlob: finalBlob,
        timings: windows,
        durationSec: cursor,
      };
      setPartAudioMap((prev) => ({ ...prev, [partIndex]: cached }));
      partAudioMapRef.current = {
        ...partAudioMapRef.current,
        [partIndex]: cached,
      };
      setAudioProgressText(null);

      if (autoPlayOnReady) {
        playUrlOnAudioRef(finalUrl, 0);
      }

      return cached;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با موتور صوتی"
      );
      setAudioProgressText(null);
      return null;
    } finally {
      setSynthesizingPartIdx(null);
    }
  };

  const handleSelectPart = (idx: number, autoPlay = false) => {
    const targetChapter = getChapterByPartIndex(idx);
    if (!targetChapter) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setActivePartIdx(idx);
    setActiveSegmentIdx(0);
    setCurrentTime(0);
    setIsPlaying(false);

    const existingAudio = partAudioMapRef.current[idx];
    if (existingAudio) {
      setDuration(existingAudio.durationSec);
      if (autoPlay) {
        playUrlOnAudioRef(existingAudio.url, 0);
      }
    } else {
      setDuration(0);
      if (autoPlay && podcast) {
        void synthesizePartAudio(
          idx,
          targetChapter.segments,
          podcast.format,
          true,
          generationSessionRef.current
        );
      }
    }
  };

  const handleTogglePlay = async () => {
    if (!activeChapter || !podcast) return;

    if (activeAudioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        if (!audioRef.current.src || audioRef.current.src !== activeAudioUrl) {
          audioRef.current.src = activeAudioUrl;
          audioRef.current.load();
        }
        audioRef.current.playbackRate = playbackRate;
        await audioRef.current.play().catch(() => {});
      }
      return;
    }

    await synthesizePartAudio(
      activePartIdx,
      activeChapter.segments,
      podcast.format,
      true,
      generationSessionRef.current
    );
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
    if (!podcast) return;
    const maxIdx = Math.max(outlineList.length, chapters.length);
    for (let nextIdx = activePartIdx + 1; nextIdx < maxIdx; nextIdx++) {
      if (getChapterByPartIndex(nextIdx)) {
        handleSelectPart(nextIdx, true);
        break;
      }
    }
  };

  const handleJumpToSegment = (segIdx: number) => {
    setActiveSegmentIdx(segIdx);
    const win = activeTimings.find((w) => w.index === segIdx);
    if (win && audioRef.current && activeAudioUrl) {
      if (!audioRef.current.src || audioRef.current.src !== activeAudioUrl) {
        audioRef.current.src = activeAudioUrl;
        audioRef.current.load();
      }
      audioRef.current.currentTime = win.start;
      setCurrentTime(win.start);
      audioRef.current.playbackRate = playbackRate;
      void audioRef.current.play().catch(() => {});
    }
  };

  const handleTimeUpdate = (t: number) => {
    setCurrentTime(t);
    if (activeTimings.length > 0) {
      const matched = activeTimings.find((w) => t >= w.start && t < w.end);
      if (matched && matched.index !== activeSegmentIdx) {
        setActiveSegmentIdx(matched.index);
      }
    }
  };

  const requestPartScript = async (
    partPlan: PodcastOutlinePart,
    allParts: PodcastOutlinePart[],
    podcastTitle: string,
    previousSummary: string,
    attachedImages: Array<{ base64: string; mimeType: string }>
  ): Promise<PodcastChapter> => {
    return fetchJsonWithRetry<PodcastChapter>(
      "/api/ai/podcast-part",
      {
        topic: topic.trim(),
        textbook: textbook.trim(),
        format,
        sourceMode,
        studentSourceText: studentSourceText.trim(),
        academicLevel,
        internationalSourceStyle,
        podcastTitle,
        partPlan,
        allPartsSummary: allParts.map((p) => ({
          partNumber: p.partNumber,
          title: p.title,
        })),
        previousCoveredSummary: previousSummary,
        images: attachedImages,
      },
      `خطا در تولید بخش ${partPlan.partNumber} تدریس`,
      3
    );
  };

  const buildPreviousSummary = (doneChapters: PodcastChapter[]): string => {
    return doneChapters
      .map(
        (ch) =>
          `بخش ${ch.chapterNumber} (${ch.title}): ${(ch.keyTakeaways || [])
            .slice(0, 2)
            .join("؛ ")}`
      )
      .join("\n");
  };

  const handleRetryPart = async (partIdx: number) => {
    const currentPodcast = podcastRef.current;
    if (!currentPodcast?.outlineParts?.[partIdx]) return;
    const session = generationSessionRef.current;
    const partPlan = currentPodcast.outlineParts[partIdx];

    setPartStatuses((prev) => ({ ...prev, [partIdx]: "generating" }));
    setErrorMsg(null);

    try {
      const attachedImages =
        media.images?.map((img) => ({
          base64: img.base64,
          mimeType: img.mimeType,
        })) || [];
      const priorChapters = currentPodcast.chapters.filter(
        (c) => c.chapterNumber < partPlan.partNumber
      );
      const chapter = await requestPartScript(
        partPlan,
        currentPodcast.outlineParts,
        currentPodcast.podcastTitle,
        buildPreviousSummary(priorChapters),
        attachedImages
      );
      if (session !== generationSessionRef.current) return;

      setPodcast((prev) => {
        if (!prev) return prev;
        const nextChapters = [
          ...prev.chapters.filter(
            (c) => c.chapterNumber !== chapter.chapterNumber
          ),
          chapter,
        ].sort((a, b) => a.chapterNumber - b.chapterNumber);
        const updatedPodcast = { ...prev, chapters: nextChapters };
        const sumMin = nextChapters.reduce(
          (s, c) => s + (c.durationEstimateMin || 0),
          0
        );
        if (activeSaveIdRef.current) {
          onSaveItem(
            updatedPodcast.podcastTitle,
            `${updatedPodcast.textbookRef} · دوره ${nextChapters.length} بخشی (${sumMin} دقیقه)`,
            updatedPodcast,
            activeSaveIdRef.current
          );
        }
        return updatedPodcast;
      });
      setPartStatuses((prev) => ({ ...prev, [partIdx]: "done" }));
    } catch (err) {
      setPartStatuses((prev) => ({ ...prev, [partIdx]: "error" }));
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `خطا در تولید بخش ${partIdx + 1}`
      );
    }
  };

  const handleGeneratePodcast = async () => {
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];

    if (
      !topic.trim() &&
      !studentSourceText.trim() &&
      attachedImages.length === 0
    ) {
      setErrorMsg(
        "لطفاً مبحث تدریس، متن جزوه خودتان یا عکس‌های جزوه/کتاب را وارد کنید."
      );
      return;
    }

    resetClassroomState();
    const session = generationSessionRef.current;
    const stableSaveId = `podcast_${Date.now()}`;
    activeSaveIdRef.current = stableSaveId;
    setIsGeneratingScript(true);
    setGenerationStatusLabel(
      `در حال طراحی سرفصل دوره ${targetDurationMin} دقیقه‌ای و تقسیم‌بندی فصل...`
    );
    setErrorMsg(null);

    try {
      // 1. Design full 5- or 6-part syllabus outline (60-90 minutes)
      const outlineData = await fetchJsonWithRetry<{
        podcastTitle?: string;
        textbookRef?: string;
        overview?: string;
        targetDurationMin?: number;
        parts?: PodcastOutlinePart[];
      }>(
        "/api/ai/podcast-outline",
        {
          topic: topic.trim(),
          textbook: textbook.trim(),
          format,
          sourceMode,
          studentSourceText: studentSourceText.trim(),
          academicLevel,
          targetDurationMin,
          internationalSourceStyle,
          images: attachedImages,
        },
        "خطا در طراحی برنامه دوره",
        3
      );
      if (session !== generationSessionRef.current) return;

      const outlineParts: PodcastOutlinePart[] = Array.isArray(
        outlineData.parts
      )
        ? outlineData.parts
        : [];
      if (outlineParts.length === 0) {
        throw new Error("برنامه سرفصل‌های دوره دریافت نشد.");
      }

      const initialStatuses: Record<number, PartGenerationStatus> = {};
      outlineParts.forEach((_, i) => {
        initialStatuses[i] = i === 0 ? "generating" : "pending";
      });
      setPartStatuses(initialStatuses);

      const basePodcast: PodcastData = {
        podcastTitle:
          outlineData.podcastTitle || topic.trim() || "دوره جامع تدریس",
        textbookRef:
          outlineData.textbookRef || textbook.trim() || "منابع دانشگاهی مرتبط",
        overview: outlineData.overview || "",
        format,
        targetDurationMin: outlineData.targetDurationMin || targetDurationMin,
        internationalSourceStyle,
        outlineParts,
        chapters: [],
      };

      // 2. Generate Part 1 immediately so the student enters the classroom right away
      const doneChapters: PodcastChapter[] = [];
      setGenerationStatusLabel(
        `در حال تدریس و تدوین بخش ۱ از ${outlineParts.length}: ${outlineParts[0].title}...`
      );

      const firstChapter = await requestPartScript(
        outlineParts[0],
        outlineParts,
        basePodcast.podcastTitle,
        "",
        attachedImages
      );
      if (session !== generationSessionRef.current) return;

      doneChapters.push(firstChapter);
      const withPartOne: PodcastData = {
        ...basePodcast,
        chapters: [...doneChapters],
      };
      setPodcast(withPartOne);
      setPartStatuses((prev) => ({ ...prev, 0: "done" }));
      setIsGeneratingScript(false);
      setGenerationStatusLabel(
        outlineParts.length > 1
          ? `بخش ۱ آماده پخش است؛ در حال تکمیل بخش ۲ از ${outlineParts.length} در پس‌زمینه...`
          : null
      );

      const totalMinutesSoFar = doneChapters.reduce(
        (s, c) => s + (c.durationEstimateMin || 0),
        0
      );
      onSaveItem(
        withPartOne.podcastTitle,
        `${withPartOne.textbookRef} · دوره ${outlineParts.length} بخشی (${totalMinutesSoFar} دقیقه)`,
        withPartOne,
        stableSaveId
      );

      // Start synthesizing Part 1 audio immediately while writing Parts 2..N
      if (firstChapter.segments?.length > 0) {
        void synthesizePartAudio(
          0,
          firstChapter.segments,
          format,
          false,
          session
        );
      }

      // 3. Sequentially generate Parts 2..N in background without blocking Part 1
      for (let i = 1; i < outlineParts.length; i++) {
        if (session !== generationSessionRef.current) return;
        const plan = outlineParts[i];

        setPartStatuses((prev) => ({ ...prev, [i]: "generating" }));
        setGenerationStatusLabel(
          `در حال تدوین بخش ${i + 1} از ${outlineParts.length}: ${plan.title}...`
        );

        try {
          const ch = await requestPartScript(
            plan,
            outlineParts,
            basePodcast.podcastTitle,
            buildPreviousSummary(doneChapters),
            attachedImages
          );
          if (session !== generationSessionRef.current) return;

          doneChapters.push(ch);
          const updatedPodcast: PodcastData = {
            ...basePodcast,
            chapters: [...doneChapters],
          };
          setPodcast(updatedPodcast);
          setPartStatuses((prev) => ({ ...prev, [i]: "done" }));

          const sumMin = doneChapters.reduce(
            (s, c) => s + (c.durationEstimateMin || 0),
            0
          );
          onSaveItem(
            updatedPodcast.podcastTitle,
            `${updatedPodcast.textbookRef} · دوره ${doneChapters.length} بخشی (${sumMin} دقیقه)`,
            updatedPodcast,
            stableSaveId
          );
        } catch {
          if (session !== generationSessionRef.current) return;
          setPartStatuses((prev) => ({ ...prev, [i]: "error" }));
        }
      }

      if (session === generationSessionRef.current) {
        setGenerationStatusLabel(null);
      }
    } catch (err) {
      if (session !== generationSessionRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با هوش مصنوعی"
      );
      setIsGeneratingScript(false);
      setGenerationStatusLabel(null);
    }
  };

  const handleAskProfessor = async () => {
    if (!activeChapter || !podcast || !qaInput.trim()) return;
    const question = qaInput.trim();
    setIsAskingQa(true);
    setErrorMsg(null);

    try {
      const chapterContext = [
        ...(activeChapter.boardEquations || []),
        ...(activeChapter.testTips || []),
        ...activeChapter.segments.map((s) => `${s.displayName}: ${s.text}`),
      ].join("\n");

      const data = await fetchJsonWithRetry<{
        writtenAnswer?: string;
        spokenSummary?: string;
      }>(
        "/api/ai/podcast-qa",
        {
          podcastTitle: podcast.podcastTitle,
          chapterTitle: activeChapter.title,
          chapterContext,
          question,
        },
        "خطا در دریافت پاسخ استاد",
        3
      );

      setQaList((prev) => [
        ...prev,
        {
          question,
          writtenAnswer: data.writtenAnswer || "",
          spokenSummary: data.spokenSummary || "",
        },
      ]);
      setQaInput("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در پرسش از استاد"
      );
    } finally {
      setIsAskingQa(false);
    }
  };

  const handlePlayQaAudio = async (qaIndex: number, entry: QaEntry) => {
    if (entry.audioUrl && qaAudioRef.current) {
      qaAudioRef.current.src = entry.audioUrl;
      qaAudioRef.current.load();
      void qaAudioRef.current.play().catch(() => {});
      return;
    }

    setSynthesizingQaIdx(qaIndex);
    setErrorMsg(null);
    try {
      const data = await fetchJsonWithRetry<{ audioBase64?: string }>(
        "/api/ai/podcast-audio",
        {
          format: "lecture",
          segments: [{ speaker: "Professor", text: entry.spokenSummary }],
        },
        "خطا در تولید صوت پاسخ",
        3
      );
      const url = createWavBlobUrl(data.audioBase64 || "");
      setQaList((prev) =>
        prev.map((item, idx) =>
          idx === qaIndex ? { ...item, audioUrl: url } : item
        )
      );
      if (qaAudioRef.current) {
        qaAudioRef.current.src = url;
        qaAudioRef.current.load();
        void qaAudioRef.current.play().catch(() => {});
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در پخش صوت پاسخ استاد"
      );
    } finally {
      setSynthesizingQaIdx(null);
    }
  };

  const formatSec = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "00:00";
    const m = Math.floor(s / 60)
      .toString()
      .padStart(2, "0");
    const sec = Math.floor(s % 60)
      .toString()
      .padStart(2, "0");
    return `${m}:${sec}`;
  };

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = dlUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);
  };

  const ensureAllChapterAudios = async (
    currentPodcast: PodcastData,
    session: number
  ): Promise<Record<number, OfflinePartAudioSource>> => {
    const sortedChapters = [...(currentPodcast.chapters || [])].sort(
      (a, b) => a.chapterNumber - b.chapterNumber
    );
    const resultMap: Record<number, OfflinePartAudioSource> = {};

    for (let i = 0; i < sortedChapters.length; i++) {
      if (cancelExportRef.current || session !== generationSessionRef.current) {
        break;
      }
      const ch = sortedChapters[i];
      const partIdx =
        currentPodcast.outlineParts && currentPodcast.outlineParts.length > 0
          ? Math.max(0, ch.chapterNumber - 1)
          : i;

      let cached = partAudioMapRef.current[partIdx];
      if (!cached && ch.segments?.length > 0) {
        setExportProgressLabel(
          `در حال تولید و آماده‌سازی صوت بخش ${i + 1} از ${sortedChapters.length} (${ch.title})...`
        );
        const generated = await synthesizePartAudio(
          partIdx,
          ch.segments,
          currentPodcast.format,
          false,
          session
        );
        if (generated) {
          cached = generated;
        }
      }

      if (cached) {
        resultMap[partIdx] = {
          wavBlob: cached.wavBlob,
          timings: cached.timings,
          durationSec: cached.durationSec,
        };
      }
    }

    return resultMap;
  };

  const handleExportFullOfflineClassroom = async () => {
    const currentPodcast = podcastRef.current;
    if (!currentPodcast || !currentPodcast.chapters.length || exportingBundleMode) {
      return;
    }

    cancelExportRef.current = false;
    setExportingBundleMode("classroom_html");
    setErrorMsg(null);
    const session = generationSessionRef.current;

    try {
      setExportProgressLabel("در حال بررسی و تکمیل صوت تمام بخش‌های کلاس...");
      const readyAudioMap = await ensureAllChapterAudios(currentPodcast, session);
      if (cancelExportRef.current || session !== generationSessionRef.current) {
        return;
      }

      const { blob, fileName } = await buildOfflinePodcastClassroomHtml(
        currentPodcast,
        readyAudioMap,
        (label) => setExportProgressLabel(label)
      );
      if (cancelExportRef.current || session !== generationSessionRef.current) {
        return;
      }
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "خطا در بسته‌بندی فایل آفلاین کلاس"
      );
    } finally {
      setExportingBundleMode(null);
      setExportProgressLabel(null);
    }
  };

  const handleExportFullMergedAudio = async () => {
    const currentPodcast = podcastRef.current;
    if (!currentPodcast || !currentPodcast.chapters.length || exportingBundleMode) {
      return;
    }

    cancelExportRef.current = false;
    setExportingBundleMode("full_wav");
    setErrorMsg(null);
    const session = generationSessionRef.current;

    try {
      setExportProgressLabel("در حال آماده‌سازی صوت یکپارچه تمام بخش‌های دوره...");
      const readyAudioMap = await ensureAllChapterAudios(currentPodcast, session);
      if (cancelExportRef.current || session !== generationSessionRef.current) {
        return;
      }

      const sortedChapters = [...currentPodcast.chapters].sort(
        (a, b) => a.chapterNumber - b.chapterNumber
      );
      const blobs: Blob[] = [];
      for (let i = 0; i < sortedChapters.length; i++) {
        const ch = sortedChapters[i];
        const partIdx =
          currentPodcast.outlineParts && currentPodcast.outlineParts.length > 0
            ? Math.max(0, ch.chapterNumber - 1)
            : i;
        if (readyAudioMap[partIdx]?.wavBlob) {
          blobs.push(readyAudioMap[partIdx].wavBlob);
        }
      }

      if (blobs.length === 0) {
        throw new Error("فایل صوتی آماده‌ای برای ادغام یافت نشد.");
      }

      setExportProgressLabel("در حال چسباندن تمام بخش‌ها به یک فایل صوتی پیوسته...");
      const merged = await mergeWavBlobs(blobs, 0.7);
      if (!merged) {
        throw new Error("خطا در ترکیب فایل‌های صوتی دوره.");
      }
      const cleanName =
        currentPodcast.podcastTitle
          .replace(/[\\/:*?"<>|]/g, " ")
          .replace(/\s+/g, "-")
          .trim()
          .slice(0, 44) || "podcast-full";
      triggerBlobDownload(merged, `${cleanName}-کل-دوره.wav`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "خطا در ساخت فایل صوتی کامل دوره"
      );
    } finally {
      setExportingBundleMode(null);
      setExportProgressLabel(null);
    }
  };

  const activeBoardPosition = activeBoardEntry
    ? boardEntries.findIndex((b) => b.segIdx === activeBoardEntry.segIdx)
    : -1;

  const totalPartsDisplay = Math.max(outlineList.length, chapters.length);

  return (
    <div className="space-y-6">
      <audio ref={qaAudioRef} className="hidden" />

      {/* Studio Configuration Panel */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              کلاس درس صوتی جامع و تخته سیاه زنده (۶۰ تا ۹۰ دقیقه تدریس کامل)
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              هر فصل را در ۵ یا ۶ بخش پیوسته و عمیق (بین ۶۰ تا ۹۰ دقیقه واقعی) همراه با تخته سیاه همگام، ده‌ها مثال حل‌شده، روش‌های حل متفاوت و نکات تستی آموزش ببینید.
            </p>
          </div>
          {(podcast || isGeneratingScript) && (
            <button
              type="button"
              onClick={resetClassroomState}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>شروع تدریس جدید</span>
            </button>
          )}
        </div>

        {!podcast && (
          <>
            <div className="flex flex-wrap items-center gap-2 p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setSourceMode("textbook")}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sourceMode === "textbook"
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                تدریس از کتاب مرجع و مبحث
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("student_sources")}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sourceMode === "student_sources"
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                تدریس دقیق از روی جزوه و منابع خودِ من
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  مبحث یا فصل کامل تدریس
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="مثلاً: حرکت با شتاب ثابت، مدارهای RLC، حد و انتگرال یا ساختمان داده‌ها"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  کتاب مبنا / مرجع اصلی (اختیاری)
                </label>
                <input
                  type="text"
                  value={textbook}
                  onChange={(e) => setTextbook(e.target.value)}
                  placeholder="مثلاً: فیزیک پایه ۱ هالیدی، حساب دیفرانسیل توماس، مدار سادیکو یا مکانیک وایت"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] transition-colors"
                />
              </div>
            </div>

            {sourceMode === "student_sources" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  متن جزوه، خلاصه اسلایدها یا نکات سر کلاس خودتان (علاوه بر عکس‌های جزوه)
                </label>
                <textarea
                  rows={4}
                  value={studentSourceText}
                  onChange={(e) => setStudentSourceText(e.target.value)}
                  placeholder="متن جزوه یا سرفصل‌های استاد دانشگاهتان را اینجا بنویسید یا عکس صفحات جزوه را پایین آپلود کنید تا استاد هوشمند دقیقاً از روی آن‌ها با تخته سیاه زنده تدریس کند..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] leading-relaxed"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  مدت‌زمان و عمق تدریس فصل
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTargetDurationMin(90)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      targetDurationMin === 90
                        ? "bg-white text-[#0F4C81] shadow-sm font-semibold"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ۷۵ تا ۹۰ دقیقه (۶ بخش)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetDurationMin(60)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      targetDurationMin === 60
                        ? "bg-white text-[#0F4C81] shadow-sm font-semibold"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ۶۰ دقیقه (۵ بخش)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  سبک تدریس صوتی
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFormat("dialogue")}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      format === "dialogue"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    گفت‌وگوی استاد و دانشجو
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("lecture")}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      format === "lecture"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    تدریس تک‌نفره استاد
                  </button>
                </div>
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

            <div className="p-4 sm:p-5 bg-slate-50/80 border border-slate-200/90 rounded-xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Globe className="w-4 h-4 text-[#0F4C81]" />
                  <span>
                    استفاده از منابع و شیوه تدریس اساتید دانشگاه‌های برتر جهان (کاملاً ترجمه‌شده به فارسی)
                  </span>
                </label>
                <span className="text-[11px] text-slate-500">
                  تدریس صوتی کاملاً فارسی است — بدون صوت انگلیسی
                </span>
              </div>
              <select
                value={internationalSourceStyle}
                onChange={(e) =>
                  setInternationalSourceStyle(
                    e.target.value as InternationalSourceStyle
                  )
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              >
                <option value="global_mix">
                  ترکیب کتاب مرجع + دیدگاه و شهود اساتید آکسفورد، MIT و کمبریج (ترجمه‌شده به فارسی)
                </option>
                <option value="oxford_cambridge">
                  تمرکز بر سبک تدریس و مثال‌های اساتید آکسفورد و کمبریج (ترجمه‌شده به فارسی)
                </option>
                <option value="mit_stanford">
                  تمرکز بر سبک حل مسئله و آزمایش‌های فکری MIT و استنفورد (ترجمه‌شده به فارسی)
                </option>
                <option value="none">
                  فقط کتاب مرجع دانشگاهی و جزوه خودم
                </option>
              </select>
            </div>

            <MultimodalComposer
              media={media}
              onMediaChange={(next) => {
                setMedia(next);
                if ((next.images?.length || 0) > 0) {
                  setSourceMode("student_sources");
                }
              }}
              onTranscriptReceived={(text) =>
                setTopic((prev) => (prev ? `${prev} ${text}` : text))
              }
              onSourceTextImported={(text) => {
                setSourceMode("student_sources");
                setStudentSourceText((prev) =>
                  prev ? `${prev}\n\n${text}` : text
                );
              }}
              disabled={isGeneratingScript}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>نمونه سریع:</span>
                {SAMPLE_TOPICS.map((item, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setTopic(item.topic);
                      setTextbook(item.book);
                    }}
                    className="text-[#0F4C81] hover:underline cursor-pointer"
                  >
                    {item.topic.split("(")[0].trim()}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isGeneratingScript}
                onClick={handleGeneratePodcast}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGeneratingScript ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال آماده‌سازی جلسه اول دوره...</span>
                  </>
                ) : (
                  <>
                    <Headphones className="w-4 h-4" />
                    <span>
                      شروع تدریس جامع ({targetDurationMin === 90 ? "۷۵ تا ۹۰ دقیقه" : "۶۰ دقیقه"})
                    </span>
                  </>
                )}
              </button>
            </div>

            {isGeneratingScript && generationStatusLabel && (
              <div className="flex items-center gap-2.5 text-xs text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-xl px-4 py-3">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{generationStatusLabel}</span>
              </div>
            )}
          </>
        )}

        {errorMsg && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Live Classroom Cockpit */}
      {podcast && activeChapter && courseStudyDeck && (
        <div className="space-y-8">
          {/* Course Roadmap + Continuous Audio Player */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                  <span>
                    {podcast.format === "dialogue"
                      ? "گفت‌وگوی استاد و دانشجو"
                      : "تدریس تک‌نفره استاد"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{podcast.textbookRef}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0F4C81] font-semibold">
                    <Clock className="w-3.5 h-3.5" />
                    حدود {courseStudyDeck.loadedMinutes} دقیقه آماده ({chapters.length}
                    {totalPartsDisplay > chapters.length
                      ? ` از ${totalPartsDisplay}`
                      : ""}{" "}
                    بخش · {courseStudyDeck.totalWords.toLocaleString("fa-IR")} کلمه)
                  </span>
                  {podcast.internationalSourceStyle !== "none" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Globe className="w-3.5 h-3.5" />
                        {podcast.internationalSourceStyle === "oxford_cambridge"
                          ? "همراه با تدریس ترجمه‌شده سبک آکسفورد و کمبریج"
                          : podcast.internationalSourceStyle === "mit_stanford"
                          ? "همراه با تدریس ترجمه‌شده سبک MIT و استنفورد"
                          : "همراه با دیدگاه اساتید برتر جهان (ترجمه‌شده به فارسی)"}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 leading-snug">
                  {podcast.podcastTitle}
                </h3>
                {podcast.overview && (
                  <p className="text-sm text-slate-600 leading-relaxed pt-0.5">
                    {podcast.overview}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={
                    Boolean(exportingBundleMode) ||
                    Boolean(generationStatusLabel)
                  }
                  onClick={() => void handleExportFullOfflineClassroom()}
                  title={
                    generationStatusLabel
                      ? "پس از تکمیل نگارش تمام بخش‌ها فعال می‌شود"
                      : "دانلود یک فایل آفلاین شامل تمام بخش‌ها، صدا، تخته سیاه زنده، متن و آزمونک"
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingBundleMode === "classroom_html" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PackageCheck className="w-3.5 h-3.5" />
                  )}
                  <span>دانلود یکجای کل کلاس (صوت + تخته زنده)</span>
                </button>

                <button
                  type="button"
                  disabled={
                    Boolean(exportingBundleMode) ||
                    Boolean(generationStatusLabel)
                  }
                  onClick={() => void handleExportFullMergedAudio()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F4C81] bg-white border border-[#0F4C81]/30 rounded-lg hover:bg-[#0F4C81]/5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingBundleMode === "full_wav" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileAudio className="w-3.5 h-3.5" />
                  )}
                  <span>دانلود صوت یکپارچه کل دوره</span>
                </button>

                {activeAudioUrl && (
                  <a
                    href={activeAudioUrl}
                    download={`${podcast.podcastTitle.slice(0, 32)}-part${activePartIdx + 1}.wav`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>صوت بخش {activePartIdx + 1}</span>
                  </a>
                )}
              </div>
            </div>

            {exportingBundleMode && exportProgressLabel && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-xl px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span className="font-medium">{exportProgressLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelExportRef.current = true;
                    setExportingBundleMode(null);
                    setExportProgressLabel(null);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  لغو دانلود
                </button>
              </div>
            )}

            {generationStatusLabel && (
              <div className="flex items-center gap-2.5 text-xs text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/15 rounded-xl px-4 py-2.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{generationStatusLabel}</span>
              </div>
            )}

            {/* Multi-Part Continuous Syllabus Strip */}
            {totalPartsDisplay > 1 && (
              <div className="space-y-2.5 pt-2">
                <p className="text-xs font-semibold text-slate-600">
                  بخش‌های پیوسته دوره (پخش خودکار به بخش بعدی پس از پایان هر بخش فعال است):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {Array.from({ length: totalPartsDisplay }).map((_, idx) => {
                    const ch = getChapterByPartIndex(idx);
                    const plan = outlineList[idx];
                    const status: PartGenerationStatus = ch
                      ? "done"
                      : partStatuses[idx] || "pending";
                    const isSelected = idx === activePartIdx;
                    const partTitle = ch?.title || plan?.title || `بخش ${idx + 1}`;
                    const partMin =
                      ch?.durationEstimateMin || plan?.targetMinutes || 14;
                    const hasCachedAudio = Boolean(partAudioMap[idx]);

                    return (
                      <div
                        key={idx}
                        className={`rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-2 ${
                          isSelected
                            ? "border-[#0F4C81] bg-[#0F4C81]/6"
                            : status === "done"
                            ? "border-slate-200 bg-white hover:border-slate-300"
                            : "border-slate-200/70 bg-slate-50/70"
                        }`}
                      >
                        <button
                          type="button"
                          disabled={status !== "done"}
                          onClick={() => handleSelectPart(idx, false)}
                          className="text-right w-full space-y-1 cursor-pointer disabled:cursor-default"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`font-bold ${
                                isSelected ? "text-[#0F4C81]" : "text-slate-700"
                              }`}
                            >
                              بخش {idx + 1}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {status === "done"
                                ? `~${partMin} دقیقه${hasCachedAudio ? " · صوت آماده" : ""}`
                                : status === "generating"
                                ? "در حال نگارش..."
                                : status === "error"
                                ? "خطا در دریافت"
                                : "در صف تولید"}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-relaxed">
                            {partTitle}
                          </p>
                        </button>

                        {status === "error" && (
                          <button
                            type="button"
                            onClick={() => void handleRetryPart(idx)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F4C81] hover:underline self-start cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>تلاش مجدد این بخش</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <audio
              ref={audioRef}
              src={activeAudioUrl || undefined}
              onTimeUpdate={(e) =>
                handleTimeUpdate((e.target as HTMLAudioElement).currentTime)
              }
              onLoadedMetadata={(e) =>
                setDuration((e.target as HTMLAudioElement).duration)
              }
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={handleAudioEnded}
            />

            <div className="pt-5 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    disabled={synthesizingPartIdx === activePartIdx}
                    onClick={() => void handleTogglePlay()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {synthesizingPartIdx === activePartIdx ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال ساخت صوت بخش {activePartIdx + 1}...</span>
                      </>
                    ) : isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>توقف موقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>
                          {activeAudioUrl
                            ? `پخش بخش ${activePartIdx + 1}`
                            : `تولید و پخش بخش ${activePartIdx + 1}`}
                        </span>
                      </>
                    )}
                  </button>

                  <span className="text-xs text-slate-500">
                    {synthesizingPartIdx !== null
                      ? audioProgressText || "در حال آماده‌سازی فایل صوتی..."
                      : activeAudioUrl
                      ? `بخش ${activePartIdx + 1}: نوبت ${activeSegmentIdx + 1} از ${
                          activeChapter.segments.length
                        }`
                      : `${activeChapter.title} (${activeChapter.segments.length} نوبت · ~${activeChapter.durationEstimateMin} دقیقه)`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPlaybackRate((r) =>
                      r === 1 ? 1.2 : r === 1.2 ? 1.4 : r === 1.4 ? 0.85 : 1
                    )
                  }
                  className="px-3 py-1.5 text-xs font-mono font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 tabular-nums cursor-pointer"
                >
                  {playbackRate}x
                </button>
              </div>

              <div className="flex items-center gap-3" dir="ltr">
                <span className="text-xs font-mono text-slate-500 tabular-nums w-11 text-right">
                  {formatSec(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  disabled={!activeAudioUrl}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (audioRef.current) {
                      audioRef.current.currentTime = val;
                      handleTimeUpdate(val);
                    }
                  }}
                  className="flex-1 accent-[#0F4C81] cursor-pointer disabled:opacity-40"
                />
                <span className="text-xs font-mono text-slate-500 tabular-nums w-11">
                  {formatSec(duration)}
                </span>
              </div>
            </div>
          </div>

          {/* FULL-WIDTH LIVE SYNCHRONIZED CHALKBOARD */}
          <section className="bg-[#0B192C] text-slate-50 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-7 py-5 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-4 bg-[#081322]">
              <div className="flex items-center gap-3">
                <PenLine className="w-4 h-4 text-sky-400 shrink-0" />
                <h4 className="text-base font-bold text-white">
                  تخته سیاه زنده کلاس · بخش {activePartIdx + 1}
                </h4>
                <span className="text-xs text-slate-400 hidden sm:inline">
                  · {activeChapter.title}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {boardEntries.length > 0 && (
                  <>
                    <span className="text-xs text-slate-300 tabular-nums ml-1">
                      گام {activeBoardPosition + 1} از {boardEntries.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeBoardPosition <= 0}
                      onClick={() => {
                        const prev = boardEntries[activeBoardPosition - 1];
                        if (prev) handleJumpToSegment(prev.segIdx);
                      }}
                      aria-label="گام قبلی تخته"
                      className="p-2 text-slate-300 bg-slate-800/80 rounded-lg hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        activeBoardPosition < 0 ||
                        activeBoardPosition >= boardEntries.length - 1
                      }
                      onClick={() => {
                        const next = boardEntries[activeBoardPosition + 1];
                        if (next) handleJumpToSegment(next.segIdx);
                      }}
                      aria-label="گام بعدی تخته"
                      className="p-2 text-slate-300 bg-slate-800/80 rounded-lg hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllBoardSteps((v) => !v)}
                  className="px-3.5 py-2 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg hover:bg-sky-500/20 cursor-pointer"
                >
                  {showAllBoardSteps ? "فقط تا همین لحظه" : "نمایش کل تخته"}
                </button>
              </div>
            </div>

            <div className="p-7 sm:p-10 space-y-8">
              {activeBoardEntry ? (
                <div className="min-h-[260px] p-6 sm:p-8 rounded-2xl bg-[#07111E] border border-slate-800/80 space-y-6 flex flex-col justify-between">
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                      <span
                        className={`text-base font-bold ${
                          activeBoardEntry.stepTitle.includes("دام") ||
                          activeBoardEntry.stepTitle.includes("اشتباه")
                            ? "text-amber-300"
                            : activeBoardEntry.stepTitle.includes("تستی")
                            ? "text-yellow-300"
                            : activeBoardEntry.stepTitle.includes("مثال") ||
                              activeBoardEntry.stepTitle.includes("روش دوم")
                            ? "text-emerald-300"
                            : "text-sky-300"
                        }`}
                      >
                        {activeBoardEntry.stepTitle || "در حال تدریس روی تخته"}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        نوبت {activeBoardEntry.segIdx + 1}
                      </span>
                    </div>

                    {activeBoardEntry.equations.length > 0 && (
                      <div className="blackboard-math space-y-5">
                        {activeBoardEntry.equations.map((eq, i) => (
                          <AcademicMarkdown key={i} content={eq} displayMath />
                        ))}
                      </div>
                    )}
                  </div>

                  {activeBoardEntry.derivationNote && (
                    <div className="blackboard-math text-[15.5px] leading-[2.05] text-slate-100 pt-5 border-t border-slate-800/90">
                      <AcademicMarkdown
                        content={activeBoardEntry.derivationNote}
                        className="text-[15.5px] leading-[2.05] text-slate-100"
                      />
                    </div>
                  )}
                </div>
              ) : activeChapter.boardEquations.length > 0 ? (
                <div className="min-h-[240px] p-6 sm:p-8 rounded-2xl bg-[#07111E] border border-slate-800/80 blackboard-math space-y-5">
                  {activeChapter.boardEquations.map((eq, i) => (
                    <AcademicMarkdown key={i} content={eq} displayMath />
                  ))}
                </div>
              ) : (
                <div className="min-h-[200px] p-8 rounded-2xl bg-[#07111E] border border-slate-800/80 flex items-center justify-center">
                  <p className="text-sm text-slate-400">
                    معادلات و نکات محوری درس هنگام تدریس اینجا نوشته می‌شوند.
                  </p>
                </div>
              )}

              {visibleBoardTrail.length > 1 && (
                <div className="space-y-4 pt-6 border-t border-slate-800">
                  <p className="text-xs font-medium text-slate-400">
                    روند گام‌به‌گام تخته بخش جاری (برای پرش صدا روی هر گام کلیک کنید):
                  </p>
                  <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-800/90 rounded-2xl border border-slate-800 bg-[#081322]/70">
                    {visibleBoardTrail.map((entry) => {
                      const isCurrent =
                        activeBoardEntry?.segIdx === entry.segIdx;
                      return (
                        <button
                          key={entry.segIdx}
                          type="button"
                          onClick={() => handleJumpToSegment(entry.segIdx)}
                          className={`w-full text-right p-5 space-y-3 transition-colors cursor-pointer ${
                            isCurrent
                              ? "bg-sky-500/12"
                              : "hover:bg-slate-800/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span
                              className={
                                isCurrent
                                  ? "font-bold text-sky-300"
                                  : "font-semibold text-slate-200"
                              }
                            >
                              {entry.stepTitle ||
                                `نکته تخته ${entry.segIdx + 1}`}
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums">
                              نوبت {entry.segIdx + 1}
                            </span>
                          </div>
                          {entry.equations.length > 0 && (
                            <div className="blackboard-math text-sm space-y-2">
                              {entry.equations.map((eq, i) => (
                                <AcademicMarkdown
                                  key={i}
                                  content={eq}
                                  displayMath
                                />
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* CLEAN 4-TAB STUDY DECK */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="border-b border-slate-200 px-7 flex flex-wrap gap-6 bg-slate-50/50">
              {[
                {
                  id: "transcript" as const,
                  label: `متن کلاس بخش ${activePartIdx + 1} (${activeChapter.segments.length})`,
                },
                {
                  id: "methods" as const,
                  label: `نکات تستی، روش‌ها و دام‌ها (${
                    courseStudyDeck.testTips.length +
                    courseStudyDeck.alternativeMethodsGuide.length
                  })`,
                },
                {
                  id: "practice" as const,
                  label: `آزمونک و تمرین‌ها (${
                    courseStudyDeck.chapterQuiz.length +
                    courseStudyDeck.practiceProblems.length
                  })`,
                },
                {
                  id: "qa" as const,
                  label: `پرسش از استاد${
                    qaList.length > 0 ? ` (${qaList.length})` : ""
                  }`,
                },
              ].map((tab) => {
                const isActive = studyTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStudyTab(tab.id)}
                    className={`py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? "border-[#0F4C81] text-[#0F4C81]"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-7 sm:p-10">
              {/* TAB 1: Active Part Synchronized Transcript */}
              {studyTab === "transcript" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      روی هر نوبت گفتار کلیک کنید تا پخش صوت و تخته سیاه بخش {activePartIdx + 1} به همان لحظه برود.
                    </p>
                    {activeChapter.partGoal && (
                      <span className="text-xs font-medium text-[#0F4C81]">
                        هدف بخش: {activeChapter.partGoal}
                      </span>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {activeChapter.segments.map((seg, i) => {
                      const isProf = seg.speaker === "Professor";
                      const isCurrent = i === activeSegmentIdx;
                      return (
                        <div
                          key={i}
                          onClick={() => handleJumpToSegment(i)}
                          className={`py-5 px-4 -mx-4 rounded-xl transition-colors cursor-pointer ${
                            isCurrent ? "bg-[#0F4C81]/5" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span
                              className={`text-xs font-bold ${
                                isProf ? "text-[#0F4C81]" : "text-emerald-700"
                              }`}
                            >
                              {isProf ? "استاد" : "دانشجو"}
                            </span>
                            <span className="text-xs text-slate-400 tabular-nums">
                              {isCurrent ? "در حال پخش" : `نوبت ${i + 1}`}
                            </span>
                          </div>
                          <div className="text-[15.5px] leading-[2.05] text-slate-800">
                            <AcademicMarkdown content={seg.text} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: Course-Wide Test Tips, Alternative Methods, Traps & Reference Formulas */}
              {studyTab === "methods" && (
                <div className="space-y-10">
                  {courseStudyDeck.testTips.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <Zap className="w-4 h-4 text-amber-500" />
                        <span>نکات تستی طلایی و سرعت‌بخش‌های امتحانی کل فصل</span>
                      </div>
                      <div className="divide-y divide-slate-200/80 bg-amber-50/40 border border-amber-200/80 rounded-xl px-5">
                        {courseStudyDeck.testTips.map((tip, i) => (
                          <div key={i} className="py-3.5 text-sm text-slate-800 leading-relaxed flex items-start gap-2.5">
                            <span className="font-bold text-amber-700 tabular-nums shrink-0">
                              {i + 1}.
                            </span>
                            <div className="flex-1 min-w-0">
                              <AcademicMarkdown content={tip} inline />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {courseStudyDeck.alternativeMethodsGuide.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-base font-bold text-[#0F4C81]">
                        <Compass className="w-4 h-4 text-[#0F4C81]" />
                        <span>روش‌های حل متفاوت و انتخاب سریع‌ترین راه</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {courseStudyDeck.alternativeMethodsGuide.map((m, i) => (
                          <div
                            key={i}
                            className="p-5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2"
                          >
                            <p className="text-sm font-bold text-slate-900">
                              {m.title}
                            </p>
                            <div className="text-sm text-slate-700 leading-relaxed">
                              <AcademicMarkdown content={m.whenToUse} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {courseStudyDeck.commonMistakesAndTraps.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-base font-bold text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>دام‌های طراحان سوال و اشتباهات رایج</span>
                      </div>
                      <div className="divide-y divide-amber-200/60 bg-amber-50/50 border border-amber-200 rounded-xl px-5">
                        {courseStudyDeck.commonMistakesAndTraps.map((item, i) => (
                          <div key={i} className="py-4 space-y-2">
                            <div className="text-sm font-bold text-amber-950">
                              <AcademicMarkdown content={item.trap} />
                            </div>
                            <div className="text-sm text-slate-800">
                              <span className="font-semibold text-emerald-800 ml-1.5">
                                راه‌حل صحیح:
                              </span>
                              <AcademicMarkdown content={item.correction} inline />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {courseStudyDeck.boardEquations.length > 0 && (
                    <div className="space-y-4">
                      <h4 className="text-base font-bold text-slate-900">
                        فرمول‌ها، روابط و نکات محوری کل فصل
                      </h4>
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 px-5">
                        {courseStudyDeck.boardEquations.map((eq, i) => (
                          <div key={i} className="py-3.5">
                            <AcademicMarkdown content={eq} displayMath />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {courseStudyDeck.keyTakeaways.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <BookOpen className="w-4 h-4 text-[#0F4C81]" />
                        <span>جمع‌بندی و پیشنهادهای استاد</span>
                      </div>
                      <ul className="space-y-3 text-sm leading-relaxed text-slate-700 list-disc pr-5">
                        {courseStudyDeck.keyTakeaways.map((tip, i) => (
                          <li key={i}>
                            <AcademicMarkdown content={tip} inline />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Course-Wide Quiz & Graded Practice */}
              {studyTab === "practice" && (
                <div className="space-y-10">
                  {courseStudyDeck.chapterQuiz.length > 0 && (
                    <div className="space-y-6">
                      <h4 className="text-base font-bold text-slate-900">
                        سنجش یادگیری جامع فصل ({courseStudyDeck.chapterQuiz.length} تست)
                      </h4>
                      <div className="divide-y divide-slate-200 space-y-6">
                        {courseStudyDeck.chapterQuiz.map((q, qIdx) => {
                          const picked = quizAnswers[qIdx];
                          const isAnswered = picked !== undefined;
                          const isRight = picked === q.correctIndex;

                          return (
                            <div key={qIdx} className="pt-6 first:pt-0 space-y-4">
                              <div className="text-[15px] font-semibold text-slate-900">
                                <span className="text-[#0F4C81] font-bold ml-1.5 tabular-nums">
                                  {qIdx + 1}.
                                </span>
                                <AcademicMarkdown content={q.question} inline />
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {q.options.map((opt, oIdx) => {
                                  let style =
                                    "bg-white border-slate-200 hover:bg-slate-50 text-slate-800";
                                  if (isAnswered) {
                                    if (oIdx === q.correctIndex) {
                                      style =
                                        "bg-emerald-50 border-emerald-500 text-emerald-950 font-medium";
                                    } else if (oIdx === picked) {
                                      style =
                                        "bg-red-50 border-red-400 text-red-900";
                                    }
                                  }
                                  return (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      onClick={() =>
                                        setQuizAnswers((prev) => ({
                                          ...prev,
                                          [qIdx]: oIdx,
                                        }))
                                      }
                                      className={`w-full text-right p-3.5 rounded-xl border text-sm flex items-start gap-2.5 cursor-pointer ${style}`}
                                    >
                                      <span className="font-bold shrink-0">
                                        {PERSIAN_LETTERS[oIdx] || oIdx + 1})
                                      </span>
                                      <div className="flex-1 min-w-0">
                                        <AcademicMarkdown content={opt} inline />
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              {isAnswered && (
                                <div className="bg-slate-50 rounded-xl p-4 text-xs space-y-1.5">
                                  <div className="font-bold flex items-center gap-1.5">
                                    {isRight ? (
                                      <span className="text-emerald-700 inline-flex items-center gap-1">
                                        <CheckCircle2 className="w-4 h-4" />
                                        آفرین، پاسخ صحیح است
                                      </span>
                                    ) : (
                                      <span className="text-red-700 inline-flex items-center gap-1">
                                        <XCircle className="w-4 h-4" />
                                        پاسخ نادرست — گزینه{" "}
                                        {PERSIAN_LETTERS[q.correctIndex]} صحیح است
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-slate-700 text-sm">
                                    <AcademicMarkdown content={q.explanation} />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {courseStudyDeck.practiceProblems.length > 0 && (
                    <div className="space-y-5 pt-6 border-t border-slate-200">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">
                          تمرین‌های پیشنهادی استاد برای تسلط کامل ({courseStudyDeck.practiceProblems.length} تمرین)
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">
                          ابتدا خودتان حل کنید، سپس راهنما و پاسخ نهایی را ببینید.
                        </p>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {courseStudyDeck.practiceProblems.map((item, pIdx) => {
                          const isShown = Boolean(revealedPractice[pIdx]);
                          return (
                            <div key={pIdx} className="py-4 space-y-3">
                              <div className="text-sm font-semibold text-slate-900 leading-relaxed">
                                <span className="text-[#0F4C81] font-bold ml-1.5 tabular-nums">
                                  تمرین {pIdx + 1}.
                                </span>
                                <AcademicMarkdown content={item.problem} inline />
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPractice((prev) => ({
                                    ...prev,
                                    [pIdx]: !prev[pIdx],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
                              >
                                {isShown ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>پنهان کردن راهنما و پاسخ</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>مشاهده راهنما و پاسخ نهایی</span>
                                  </>
                                )}
                              </button>

                              {isShown && (
                                <div className="p-4 bg-slate-50 rounded-xl space-y-2.5 text-sm">
                                  {item.hint && (
                                    <div className="text-slate-700">
                                      <span className="font-bold text-slate-900 ml-1.5">
                                        راهنمای شروع:
                                      </span>
                                      <AcademicMarkdown content={item.hint} inline />
                                    </div>
                                  )}
                                  <div className="text-emerald-950 pt-2 border-t border-slate-200">
                                    <span className="font-bold ml-1.5">
                                      پاسخ نهایی:
                                    </span>
                                    <AcademicMarkdown
                                      content={item.finalAnswer}
                                      inline
                                    />
                                  </div>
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

              {/* TAB 4: Ask Professor */}
              {studyTab === "qa" && (
                <div className="space-y-6">
                  <div>
                    <h4 className="text-base font-bold text-slate-900">
                      پرسش از استاد درباره بخش {activePartIdx + 1} ({activeChapter.title})
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      هر جای اثبات، فرمول یا نکته تستی مبهم بود بپرسید تا توضیح متنی و صوتی بگیرید.
                    </p>
                  </div>

                  {qaList.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {qaList.map((entry, idx) => (
                        <div key={idx} className="py-4 space-y-3">
                          <p className="text-sm font-bold text-[#0F4C81]">
                            پرسش شما: {entry.question}
                          </p>
                          <div className="text-sm text-slate-800">
                            <AcademicMarkdown content={entry.writtenAnswer} />
                          </div>
                          <button
                            type="button"
                            disabled={synthesizingQaIdx === idx}
                            onClick={() => void handlePlayQaAudio(idx, entry)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F4C81] bg-white border border-[#0F4C81]/30 rounded-lg hover:bg-[#0F4C81]/5 cursor-pointer disabled:opacity-50"
                          >
                            {synthesizingQaIdx === idx ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {entry.audioUrl
                                ? "پخش دوباره صوت پاسخ"
                                : "شنیدن پاسخ صوتی استاد"}
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <input
                      type="text"
                      value={qaInput}
                      onChange={(e) => setQaInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAskProfessor();
                        }
                      }}
                      placeholder="مثلاً: استاد چرا در این روش دوم از میانگین سرعت استفاده کردیم؟"
                      className="flex-1 min-w-[260px] px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
                    />
                    <button
                      type="button"
                      disabled={isAskingQa || !qaInput.trim()}
                      onClick={handleAskProfessor}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-xl hover:bg-[#0c3d68] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isAskingQa ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>پرسش از استاد</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {!podcast && !isGeneratingScript && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2.5">
          <Sparkles className="w-6 h-6 text-[#0F4C81] mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            دوره کامل ۶۰ تا ۹۰ دقیقه‌ای تدریس دانشگاهی با تخته سیاه زنده
          </p>
          <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
            هر فصل در ۵ تا ۶ بخش پیوسته از شهود مفهومی و اثبات فرمول تا حل ۱۵ تا ۲۰ مثال متنوع، روش‌های حل جایگزین و نکات تستی تدریس می‌شود و پس از پایان هر بخش، پخش خودکار به بخش بعدی ادامه پیدا می‌کند.
          </p>
        </div>
      )}
    </div>
  );
}
