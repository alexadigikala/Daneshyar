import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Volume2,
  VolumeX,
  Send,
  Sparkles,
  RotateCcw,
  BookOpenCheck,
  GraduationCap,
  Paperclip,
  X,
  FileText,
  Image as ImageIcon,
  Play,
  Pause,
  MessageSquare,
  Loader2,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import {
  AttachedImageItem,
  VoiceTutorChalkboard,
  VoiceTutorReply,
} from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { createWavBlobUrl } from "../utils/wavHelper";

interface VoiceTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  spokenText?: string;
  chalkboard?: VoiceTutorChalkboard;
  followUpSuggestions?: string[];
  audioUrl?: string;
  attachmentNames?: string[];
}

const VOICE_OPTIONS = [
  { id: "Charon", label: "استاد (صدای بم و رسمی)" },
  { id: "Kore", label: "استاد (صدای شفاف و ملایم)" },
  { id: "Fenrir", label: "استاد (پرانرژی و کلاسی)" },
  { id: "Aoede", label: "استاد (آرام و شمرده)" },
];

const QUICK_STARTERS = [
  {
    label: "فیزیک ۱: تفاوت تکانه و انرژی جنبشی",
    course: "فیزیک پایه ۱ (هالیدی)",
    prompt:
      "استاد، من همیشه تو برخوردها قاطی می‌کنم کجا تکانه پایسته است و کجا انرژی جنبشی! خیلی شهودی با مثال برام توضیح میدی؟",
  },
  {
    label: "ریاضی ۱: شهود قضیه اساسی حسابان",
    course: "ریاضی عمومی ۱ (توماس)",
    prompt:
      "چرا انتگرال معین دقیقاً برابر اختلاف مقدار پادمشتق در دو سر بازه میشه؟ حس هندسی پشت قضیه اساسی حسابان چیه؟",
  },
  {
    label: "مدارهای الکتریکی: تئونن و نورتن",
    course: "مدارهای الکتریکی ۱",
    prompt:
      "در مدارهایی که منبع وابسته دارند چطوری مقاومت معادل تئونن رو حساب کنیم که اشتباه نشه؟",
  },
  {
    label: "امتحان شفاهی از فصل کار و انرژی",
    course: "فیزیک پایه ۱ — آمادگی امتحان شفاهی",
    prompt:
      "استاد می‌خوام از فصل کار و انرژی ازم امتحان شفاهی بگیری؛ با یک سوال مفهومی و چالشی شروع کن.",
    mode: "oral_exam" as const,
  },
];

export function VoiceTutorStudio() {
  const [courseContext, setCourseContext] = useState("");
  const [mode, setMode] = useState<"tutor" | "oral_exam">("tutor");
  const [voiceName, setVoiceName] = useState("Charon");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [activeBoard, setActiveBoard] = useState<VoiceTutorChalkboard | null>(
    null
  );
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  const [textInput, setTextInput] = useState("");
  const [deskFiles, setDeskFiles] = useState<AttachedImageItem[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevels, setMicLevels] = useState<number[]>([
    18, 28, 40, 24, 34, 20, 30, 18,
  ]);
  const [stage, setStage] = useState<
    "idle" | "transcribing" | "thinking" | "synthesizing"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [pendingPlayTurnId, setPendingPlayTurnId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, stage]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return () => {
      stopAudioPlayback();
      cleanupRecordingResources();
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const cleanupRecordingResources = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const stopAudioPlayback = () => {
    const el = audioElRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsAudioPlaying(false);
    setPlayingTurnId(null);
  };

  const playTurnAudio = (
    turnId: string,
    url: string,
    board?: VoiceTutorChalkboard
  ) => {
    const el = audioElRef.current;
    if (!el) return;

    if (playingTurnId === turnId && isAudioPlaying) {
      el.pause();
      setIsAudioPlaying(false);
      return;
    }

    if (board) {
      setActiveBoard(board);
      setActiveStepIdx(0);
    }

    setPendingPlayTurnId(null);
    el.src = url;
    el.playbackRate = playbackRate;
    setPlayingTurnId(turnId);
    setIsAudioPlaying(true);
    void el.play().catch(() => {
      setIsAudioPlaying(false);
      setPendingPlayTurnId(turnId);
    });
  };

  const handleAudioTimeUpdate = () => {
    const el = audioElRef.current;
    if (!el || !activeBoard || !activeBoard.steps.length) return;
    if (!el.duration || !Number.isFinite(el.duration)) return;
    const ratio = el.currentTime / el.duration;
    const idx = Math.min(
      activeBoard.steps.length - 1,
      Math.floor(ratio * activeBoard.steps.length)
    );
    setActiveStepIdx(idx);
  };

  const handleFilePick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const added: AttachedImageItem[] = [];

    for (const file of Array.from(files).slice(0, 3)) {
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      const isImg = file.type.startsWith("image/");
      if (!isPdf && !isImg) continue;
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg("حجم هر فایل باید کمتر از ۱۵ مگابایت باشد.");
        continue;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("خطا در خواندن فایل"));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        base64,
        mimeType: isPdf ? "application/pdf" : file.type || "image/jpeg",
        previewUrl: isPdf ? "" : dataUrl,
        fileName: file.name,
        fileSizeBytes: file.size,
      });
    }

    if (added.length > 0) {
      setDeskFiles((prev) => [...prev, ...added].slice(0, 4));
    }
  };

  const sendMessageToVoiceTutor = async (
    rawMessage: string,
    overrideMode?: "tutor" | "oral_exam",
    overrideCourse?: string
  ) => {
    const cleanText = rawMessage.trim();
    if (!cleanText && deskFiles.length === 0) return;

    stopAudioPlayback();
    setErrorMsg(null);

    const effectiveMode = overrideMode || mode;
    const effectiveCourse = overrideCourse ?? courseContext;
    if (overrideMode) setMode(overrideMode);
    if (overrideCourse !== undefined) setCourseContext(overrideCourse);

    const userTurnId = `u-${Date.now()}`;
    const filesToSend = [...deskFiles];
    setDeskFiles([]);
    setTextInput("");

    const userTurn: VoiceTurn = {
      id: userTurnId,
      role: "user",
      text: cleanText || "فایل جزوه / سوال را بررسی کن.",
      attachmentNames: filesToSend.map((f) => f.fileName),
    };

    const nextHistory = [
      ...turns.map((t) => ({ role: t.role, text: t.text })),
      { role: "user" as const, text: userTurn.text },
    ];

    setTurns((prev) => [...prev, userTurn]);
    setStage("thinking");

    try {
      const res = await fetch("/api/ai/voice-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userTurn.text,
          courseContext: effectiveCourse,
          mode: effectiveMode,
          history: nextHistory.slice(-8),
          images: filesToSend.map((f) => ({
            base64: f.base64,
            mimeType: f.mimeType,
          })),
        }),
      });

      const payload = (await res.json()) as VoiceTutorReply & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "پاسخ‌گویی استاد صوتی با خطا مواجه شد.");
      }

      const assistantTurnId = `a-${Date.now()}`;
      const assistantTurn: VoiceTurn = {
        id: assistantTurnId,
        role: "assistant",
        text: payload.writtenExplanation || payload.spokenReply,
        spokenText: payload.spokenReply,
        chalkboard: payload.chalkboard,
        followUpSuggestions: payload.followUpSuggestions || [],
      };

      setTurns((prev) => [...prev, assistantTurn]);
      if (payload.chalkboard) {
        setActiveBoard(payload.chalkboard);
        setActiveStepIdx(0);
      }

      if (autoSpeak && payload.spokenReply?.trim()) {
        setStage("synthesizing");
        try {
          const ttsRes = await fetch("/api/ai/podcast-audio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              format: "lecture",
              voiceName,
              segments: [
                {
                  speaker: "Professor",
                  text: payload.spokenReply,
                },
              ],
            }),
          });
          const ttsJson = (await ttsRes.json()) as {
            audioBase64?: string;
            error?: string;
          };
          if (ttsRes.ok && ttsJson.audioBase64) {
            const url = createWavBlobUrl(ttsJson.audioBase64);
            blobUrlsRef.current.push(url);
            setTurns((prev) =>
              prev.map((t) =>
                t.id === assistantTurnId ? { ...t, audioUrl: url } : t
              )
            );
            playTurnAudio(assistantTurnId, url, payload.chalkboard);
          }
        } catch {
          // Written answer and chalkboard are already visible even if TTS fails
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در برقراری ارتباط با استاد."
      );
    } finally {
      setStage("idle");
    }
  };

  const synthesizeTurnOnDemand = async (turn: VoiceTurn) => {
    if (turn.audioUrl) {
      playTurnAudio(turn.id, turn.audioUrl, turn.chalkboard);
      return;
    }
    const textToSpeak = turn.spokenText || turn.text;
    if (!textToSpeak) return;

    setStage("synthesizing");
    setErrorMsg(null);
    try {
      const ttsRes = await fetch("/api/ai/podcast-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "lecture",
          voiceName,
          segments: [{ speaker: "Professor", text: textToSpeak }],
        }),
      });
      const ttsJson = (await ttsRes.json()) as {
        audioBase64?: string;
        error?: string;
      };
      if (!ttsRes.ok || !ttsJson.audioBase64) {
        throw new Error(ttsJson.error || "تولید صدا انجام نشد.");
      }
      const url = createWavBlobUrl(ttsJson.audioBase64);
      blobUrlsRef.current.push(url);
      setTurns((prev) =>
        prev.map((t) => (t.id === turn.id ? { ...t, audioUrl: url } : t))
      );
      playTurnAudio(turn.id, url, turn.chalkboard);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در پخش صوتی پاسخ استاد."
      );
    } finally {
      setStage("idle");
    }
  };

  const startVoiceRecording = async () => {
    if (isRecording || stage !== "idle") return;
    stopAudioPlayback();
    setErrorMsg(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg(
        "مرورگر شما اجازه دسترسی به میکروفون را پشتیبانی نمی‌کند. می‌توانید سوالتان را پایین تایپ کنید و پاسخ صوتی استاد را بشنوید."
      );
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      setErrorMsg(
        "ضبط صدا در این مرورگر پشتیبانی نمی‌شود. می‌توانید سوالتان را پایین تایپ کنید."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      // Live visualizer bars via Web Audio AnalyserNode (non-fatal if unavailable)
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === "suspended") {
            void ctx.resume().catch(() => {});
          }
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(data);
            const bars: number[] = [];
            for (let i = 0; i < 8; i++) {
              const val = data[i * 2] || 0;
              bars.push(
                Math.max(14, Math.min(100, Math.round((val / 255) * 100)))
              );
            }
            setMicLevels(bars);
            rafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // Visualizer is optional; recording continues normally
      }

      const candidateTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === "function"
          ? candidateTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ""
          : "";

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      const effectiveMime =
        (recorder.mimeType || supportedMime || "audio/webm").split(";")[0];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        cleanupRecordingResources();
        setIsRecording(false);
        setRecordingSeconds(0);

        const blob = new Blob(audioChunksRef.current, { type: effectiveMime });
        if (blob.size < 400) {
          setErrorMsg("صدای ضبط‌شده خیلی کوتاه بود؛ لطفاً دوباره صحبت کنید.");
          return;
        }

        setStage("transcribing");
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const s = String(reader.result || "");
              resolve(s.includes(",") ? s.split(",")[1] : s);
            };
            reader.onerror = () => reject(new Error("خطا در پردازش صدا"));
            reader.readAsDataURL(blob);
          });

          const trRes = await fetch("/api/ai/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: effectiveMime,
            }),
          });
          const rawBody = await trRes.text();
          let trJson: {
            text?: string;
            transcript?: string;
            error?: string;
          } = {};
          try {
            trJson = JSON.parse(rawBody);
          } catch {
            throw new Error("پاسخ سرور در تبدیل گفتار نامعتبر بود. لطفاً دوباره تلاش کنید.");
          }

          const recognizedText = (trJson.transcript || trJson.text || "").trim();
          if (!trRes.ok || !recognizedText) {
            throw new Error(
              trJson.error || "صدای شما واضح دریافت نشد؛ لطفاً کمی نزدیک‌تر صحبت کنید."
            );
          }

          await sendMessageToVoiceTutor(recognizedText);
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : "خطا در تبدیل گفتار به متن."
          );
          setStage("idle");
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      cleanupRecordingResources();
      setIsRecording(false);
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setErrorMsg(
          "میکروفونی روی دستگاه شما شناسایی نشد. می‌توانید سوالتان را پایین تایپ کنید."
        );
      } else {
        setErrorMsg(
          "دسترسی به میکروفون داده نشد. می‌توانید دسترسی میکروفون مرورگر را فعال کنید یا سوالتان را پایین تایپ کنید."
        );
      }
    }
  };

  const stopVoiceRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleResetSession = () => {
    stopAudioPlayback();
    setTurns([]);
    setActiveBoard(null);
    setActiveStepIdx(0);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-5">
      <audio
        ref={audioElRef}
        onTimeUpdate={handleAudioTimeUpdate}
        onEnded={() => {
          setIsAudioPlaying(false);
          setPlayingTurnId(null);
        }}
        className="hidden"
      />

      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F4C81] mb-1">
              <GraduationCap className="w-4 h-4" />
              <span>کلاس خصوصی صوتی با تخته زنده</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              استاد صوتی زنده و مکالمه‌ای
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              میکروفون را بزنید و مثل کلاس خصوصی با صدای خودتان بپرسید؛ استاد با صدای طبیعی فارسی پاسخ می‌دهد و همزمان روی تخته فرمول می‌نویسد.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setMode("tutor")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === "tutor"
                    ? "bg-[#0F4C81] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                تدریس و رفع اشکال
              </button>
              <button
                type="button"
                onClick={() => setMode("oral_exam")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === "oral_exam"
                    ? "bg-amber-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                امتحان شفاهی از من بگیر
              </button>
            </div>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={handleResetSession}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>جلسه جدید</span>
              </button>
            )}
          </div>
        </div>

        {/* Context & Voice Settings Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              نام درس یا مبحث جلسه (اختیاری)
            </label>
            <input
              type="text"
              value={courseContext}
              onChange={(e) => setCourseContext(e.target.value)}
              placeholder="مثلاً: فیزیک پایه ۱ - فصل کار و انرژی، یا معادلات دیفرانسیل"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              صدای استاد
            </label>
            <select
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              سرعت گفتار
            </label>
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            >
              <option value={0.85}>۰.۸۵× آرام</option>
              <option value={1}>۱× طبیعی</option>
              <option value={1.15}>۱.۱۵× کمی سریع</option>
              <option value={1.3}>۱.۳× سریع</option>
            </select>
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              onClick={() => setAutoSpeak((v) => !v)}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                autoSpeak
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-slate-50 text-slate-500 border-slate-200"
              }`}
            >
              {autoSpeak ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>پخش صوتی فعال</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>فقط متن و تخته</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Two-Column Live Studio: Synchronized Chalkboard + Voice Dialogue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Synchronized Chalkboard (7 cols on desktop) */}
        <div className="lg:col-span-7 bg-[#0F172A] text-slate-100 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/90">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpenCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="text-xs font-bold text-slate-100 truncate">
                {activeBoard?.boardTitle || "تخته هوشمند زنده استاد"}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pendingPlayTurnId && !isAudioPlaying && (() => {
                const pendingTurn = turns.find((t) => t.id === pendingPlayTurnId);
                if (!pendingTurn?.audioUrl) return null;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      playTurnAudio(
                        pendingTurn.id,
                        pendingTurn.audioUrl!,
                        pendingTurn.chalkboard
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 rounded-lg hover:bg-emerald-500/30 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>پخش صدای استاد</span>
                  </button>
                );
              })()}
              {isAudioPlaying && (
                <button
                  type="button"
                  onClick={stopAudioPlayback}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-lg hover:bg-rose-500/30 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>توقف صدا</span>
                </button>
              )}
              <span className="text-[11px] text-slate-400">
                {isAudioPlaying
                  ? "استاد در حال تدریس..."
                  : stage === "thinking"
                  ? "در حال نوشتن روی تخته..."
                  : stage === "synthesizing"
                  ? "در حال آماده‌سازی صدا..."
                  : "آماده"}
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-6 min-h-[360px] flex flex-col justify-between space-y-5">
            {!activeBoard ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-5">
                <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center">
                  <Sparkles className="w-7 h-7 text-sky-300" />
                </div>
                <div className="max-w-md space-y-2">
                  <h2 className="text-base font-bold text-white">
                    تخته کلاس آماده سوال صوتی شماست
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    دکمه میکروفون را بزنید و هر مفهومی را بپرسید (یا عکس جزوه را روی میز بگذارید). استاد همزمان با صحبت کردن، فرمول‌ها و گام‌های کلیدی را اینجا می‌نویسد.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl pt-2">
                  {QUICK_STARTERS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={stage !== "idle"}
                      onClick={() =>
                        void sendMessageToVoiceTutor(
                          item.prompt,
                          item.mode || "tutor",
                          item.course
                        )
                      }
                      className="text-right p-3 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="text-xs font-semibold text-sky-300">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                        {item.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {/* Golden Key Concept */}
                  <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/25">
                    <div className="text-[11px] font-semibold text-sky-300 mb-1">
                      ایده محوری روی تخته
                    </div>
                    <div className="text-sm font-medium text-white leading-relaxed">
                      <AcademicMarkdown
                        content={activeBoard.keyConcept}
                        inline
                      />
                    </div>
                  </div>

                  {/* Synchronized Chalkboard Derivation Steps */}
                  <div className="space-y-3">
                    {activeBoard.steps.map((step, idx) => {
                      const isHighlighted = idx === activeStepIdx;
                      return (
                        <button
                          key={`${step.label}-${idx}`}
                          type="button"
                          onClick={() => setActiveStepIdx(idx)}
                          className={`w-full text-right p-4 rounded-xl border transition-all cursor-pointer ${
                            isHighlighted
                              ? "bg-slate-800/95 border-sky-400/60 ring-1 ring-sky-400/30"
                              : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-sky-300">
                              <span className="w-5 h-5 rounded-full bg-sky-500/20 text-sky-300 inline-flex items-center justify-center text-[11px]">
                                {idx + 1}
                              </span>
                              <span>{step.label}</span>
                            </span>
                            {isHighlighted && isAudioPlaying && (
                              <span className="text-[10px] font-semibold text-emerald-300">
                                در حال توضیح
                              </span>
                            )}
                          </div>

                          {step.latex && step.latex.trim() && (
                            <div
                              dir="ltr"
                              className="my-2.5 px-3 py-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-amber-200 overflow-x-auto text-center"
                            >
                              <AcademicMarkdown
                                content={step.latex}
                                displayMath
                              />
                            </div>
                          )}

                          {step.note && (
                            <div className="text-xs text-slate-300 leading-relaxed">
                              <AcademicMarkdown content={step.note} inline />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Oral Check Question */}
                {activeBoard.quickCheckQuestion && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30 flex items-start gap-2.5">
                    <HelpCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-amber-300">
                        {mode === "oral_exam"
                          ? "سوال امتحان شفاهی از شما:"
                          : "پرسش کوتاه استاد برای سنجش یادگیری:"}
                      </div>
                      <div className="text-xs text-amber-100 leading-relaxed">
                        <AcademicMarkdown
                          content={activeBoard.quickCheckQuestion}
                          inline
                        />
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Voice Console & Dialogue Transcript (5 cols on desktop) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          {/* Big Tactile Microphone Console */}
          <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-col items-center text-center space-y-3.5">
            <button
              type="button"
              disabled={stage !== "idle"}
              onClick={() =>
                isRecording ? stopVoiceRecording() : void startVoiceRecording()
              }
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm disabled:opacity-50 ${
                isRecording
                  ? "bg-rose-600 text-white scale-105 ring-4 ring-rose-200"
                  : "bg-[#0F4C81] text-white hover:bg-[#0c3d68] ring-4 ring-[#0F4C81]/15"
              }`}
              aria-label={isRecording ? "پایان ضبط صدا" : "شروع صحبت با استاد"}
            >
              {stage !== "idle" ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : isRecording ? (
                <Square className="w-7 h-7 fill-current" />
              ) : (
                <Mic className="w-8 h-8" />
              )}
            </button>

            {/* Live Waveform Bars */}
            {isRecording ? (
              <div className="space-y-1.5">
                <div className="flex items-end justify-center gap-1 h-8">
                  {micLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-rose-500 transition-all duration-75"
                      style={{ height: `${Math.max(18, lvl)}%` }}
                    />
                  ))}
                </div>
                <p className="text-xs font-bold text-rose-600 tabular-nums">
                  در حال گوش دادن ({recordingSeconds} ثانیه) — برای ارسال دوباره بزنید
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {stage === "transcribing"
                    ? "در حال تشخیص گفتار فارسی شما..."
                    : stage === "thinking"
                    ? "استاد در حال تحلیل و نوشتن روی تخته..."
                    : stage === "synthesizing"
                    ? "در حال تولید صدای طبیعی استاد..."
                    : isAudioPlaying
                    ? "استاد در حال صحبت است (برای پرسیدن سوال جدید میکروفون را بزنید)"
                    : "برای صحبت با استاد، میکروفون را لمس کنید"}
                </p>
              </div>
            )}

            {/* Desk attachments (optional photo/PDF) */}
            <div className="w-full flex flex-wrap items-center justify-center gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,.pdf"
                multiple
                onChange={(e) => {
                  void handleFilePick(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-[#0F4C81]" />
                <span>گذاشتن عکس سوال یا پی‌دی‌اف روی میز</span>
              </button>
            </div>

            {deskFiles.length > 0 && (
              <div className="w-full flex flex-wrap gap-1.5 justify-center">
                {deskFiles.map((f) => (
                  <div
                    key={f.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#0F4C81]/30 rounded-lg text-[11px] text-slate-700"
                  >
                    {f.mimeType === "application/pdf" ? (
                      <FileText className="w-3.5 h-3.5 text-rose-600" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#0F4C81]" />
                    )}
                    <span className="max-w-[140px] truncate">{f.fileName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDeskFiles((prev) =>
                          prev.filter((item) => item.id !== f.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Transcript History */}
          <div className="p-4 space-y-3 max-h-[380px] overflow-y-auto flex-1 bg-white">
            {turns.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                <MessageSquare className="w-7 h-7 mx-auto text-slate-300" />
                <p>متن مکالمه صوتی شما و استاد در اینجا ثبت می‌شود.</p>
              </div>
            ) : (
              turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed space-y-2 ${
                    turn.role === "user"
                      ? "bg-[#0F4C81]/6 border-[#0F4C81]/20 mr-4"
                      : "bg-slate-50 border-slate-200 ml-2"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-bold text-[11px] ${
                        turn.role === "user"
                          ? "text-[#0F4C81]"
                          : "text-slate-800"
                      }`}
                    >
                      {turn.role === "user" ? "شما (دانشجو)" : "استاد دانش‌یار"}
                    </span>
                    {turn.role === "assistant" && (
                      <div className="flex items-center gap-1.5">
                        {turn.chalkboard && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveBoard(turn.chalkboard!);
                              setActiveStepIdx(0);
                            }}
                            className="px-2 py-0.5 text-[10px] font-semibold text-slate-600 bg-white border border-slate-200 rounded hover:border-[#0F4C81] hover:text-[#0F4C81] cursor-pointer"
                          >
                            نمایش روی تخته
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={stage === "synthesizing"}
                          onClick={() => void synthesizeTurnOnDemand(turn)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-[#0F4C81] rounded hover:bg-[#0c3d68] cursor-pointer disabled:opacity-50"
                        >
                          {playingTurnId === turn.id && isAudioPlaying ? (
                            <>
                              <Pause className="w-2.5 h-2.5" />
                              <span>توقف</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-2.5 h-2.5" />
                              <span>شنیدن صدا</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {turn.attachmentNames && turn.attachmentNames.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {turn.attachmentNames.map((name, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] bg-white border border-slate-200 rounded text-slate-600"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          {name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="text-slate-800">
                    <AcademicMarkdown content={turn.text} />
                  </div>

                  {turn.followUpSuggestions &&
                    turn.followUpSuggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {turn.followUpSuggestions.map((s, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={stage !== "idle"}
                            onClick={() => void sendMessageToVoiceTutor(s)}
                            className="text-right px-2.5 py-1 text-[11px] font-medium text-[#0F4C81] bg-white border border-[#0F4C81]/25 rounded-lg hover:bg-[#0F4C81]/5 cursor-pointer disabled:opacity-50"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Text Input Fallback */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessageToVoiceTutor(textInput);
            }}
            className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="یا سوالتان را اینجا تایپ کنید و پاسخ صوتی بشنوید..."
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            />
            <button
              type="submit"
              disabled={
                stage !== "idle" ||
                (!textInput.trim() && deskFiles.length === 0)
              }
              className="inline-flex items-center justify-center p-2.5 bg-[#0F4C81] text-white rounded-lg hover:bg-[#0c3d68] disabled:opacity-40 cursor-pointer"
              aria-label="ارسال سوال"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
