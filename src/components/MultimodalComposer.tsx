import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Mic,
  Square,
  Upload,
  X,
  Loader2,
  FileText,
  FileUp,
} from "lucide-react";
import { AttachedImageItem, AttachedMedia } from "../types/study";

interface MultimodalComposerProps {
  media: AttachedMedia;
  onMediaChange: (next: AttachedMedia) => void;
  onTranscriptReceived: (text: string) => void;
  onSourceTextImported?: (text: string) => void;
  allowMultipleImages?: boolean;
  allowTextFileUpload?: boolean;
  allowPdfUpload?: boolean;
  disabled?: boolean;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB per PDF
const MAX_TOTAL_BYTES = 22 * 1024 * 1024; // 22 MB total attachments

function formatFileSizeFa(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} کیلوبایت`;
}

export function MultimodalComposer({
  media,
  onMediaChange,
  onTranscriptReceived,
  onSourceTextImported,
  allowMultipleImages = true,
  allowTextFileUpload = true,
  allowPdfUpload = true,
  disabled = false,
}: MultimodalComposerProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const textFileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isReadingPdf, setIsReadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentFiles = media.images || [];
  const pdfCount = currentFiles.filter(
    (f) => f.mimeType === "application/pdf"
  ).length;
  const imageCount = currentFiles.length - pdfCount;

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const commaIdx = result.indexOf(",");
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error("خطا در خواندن فایل"));
      reader.readAsDataURL(file);
    });

  const handleImagesPick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const maxAllowed = allowMultipleImages ? 6 : 1;
    const incoming = Array.from(files);

    const added: AttachedImageItem[] = [];
    for (const file of incoming) {
      if (!file.type.startsWith("image/")) {
        setErrorMsg("لطفاً فقط فایل تصویری (JPG, PNG, WebP) انتخاب کنید.");
        continue;
      }
      if (currentFiles.length + added.length >= maxAllowed) {
        setErrorMsg(
          allowMultipleImages
            ? "حداکثر ۶ فایل (عکس و پی‌دی‌اف) قابل ضمیمه است."
            : "در این بخش ۱ فایل قابل انتخاب است."
        );
        break;
      }
      try {
        const base64 = await readFileAsBase64(file);
        const previewUrl = URL.createObjectURL(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          base64,
          mimeType: file.type,
          previewUrl,
          fileName: file.name,
          fileSizeBytes: file.size,
        });
      } catch {
        setErrorMsg("امکان بارگذاری یکی از تصاویر وجود نداشت.");
      }
    }

    if (added.length > 0) {
      const nextFiles = allowMultipleImages
        ? [...currentFiles, ...added].slice(0, 6)
        : [added[0]];
      onMediaChange({
        ...media,
        images: nextFiles,
      });
    }
  };

  const handlePdfPick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setIsReadingPdf(true);

    try {
      const maxAllowed = allowMultipleImages ? 6 : 1;
      const maxPdfs = allowMultipleImages ? 2 : 1;
      const incoming = Array.from(files);
      const existingBytes = currentFiles.reduce(
        (sum, f) => sum + (f.fileSizeBytes || 0),
        0
      );

      let addedBytes = 0;
      let addedPdfCount = 0;
      const added: AttachedImageItem[] = [];

      for (const file of incoming) {
        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
          setErrorMsg("لطفاً فقط فایل با فرمت پی‌دی‌اف انتخاب کنید.");
          continue;
        }
        if (file.size > MAX_PDF_BYTES) {
          setErrorMsg(
            `حجم فایل «${file.name}» بیش از ۱۵ مگابایت است. لطفاً نسخه فشرده‌تر یا فصل مورد نظر را انتخاب کنید.`
          );
          continue;
        }
        if (pdfCount + addedPdfCount >= maxPdfs) {
          setErrorMsg(
            allowMultipleImages
              ? "حداکثر ۲ فایل پی‌دی‌اف به‌طور هم‌زمان قابل بارگذاری است."
              : "در این بخش ۱ فایل پی‌دی‌اف قابل انتخاب است."
          );
          break;
        }
        if (currentFiles.length + added.length >= maxAllowed) {
          setErrorMsg("حداکثر ۶ فایل ضمیمه مجاز است.");
          break;
        }
        if (existingBytes + addedBytes + file.size > MAX_TOTAL_BYTES) {
          setErrorMsg(
            "مجموع حجم فایل‌های ضمیمه‌شده نباید از ۲۲ مگابایت بیشتر شود."
          );
          break;
        }

        const base64 = await readFileAsBase64(file);
        added.push({
          id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          base64,
          mimeType: "application/pdf",
          previewUrl: "",
          fileName: file.name,
          fileSizeBytes: file.size,
        });
        addedBytes += file.size;
        addedPdfCount += 1;
      }

      if (added.length > 0) {
        const nextFiles = allowMultipleImages
          ? [...currentFiles, ...added].slice(0, 6)
          : [added[0]];
        onMediaChange({
          ...media,
          images: nextFiles,
        });
      }
    } catch {
      setErrorMsg("امکان خواندن فایل پی‌دی‌اف انتخاب‌شده وجود نداشت.");
    } finally {
      setIsReadingPdf(false);
    }
  };

  const removeAttachment = (id: string) => {
    const target = currentFiles.find((f) => f.id === id);
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const nextFiles = currentFiles.filter((img) => img.id !== id);
    onMediaChange({
      ...media,
      images: nextFiles,
    });
  };

  const handleTextFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      if (!text.trim()) {
        setErrorMsg("فایل متنی انتخاب‌شده خالی است.");
        return;
      }
      if (onSourceTextImported) {
        onSourceTextImported(text.trim());
      } else {
        onTranscriptReceived(text.trim());
      }
    } catch {
      setErrorMsg("خطا در خواندن فایل متنی.");
    }
  };

  const transcribeAudioBlob = async (blob: Blob, mimeType: string) => {
    setIsTranscribing(true);
    setErrorMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          const idx = result.indexOf(",");
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error("خطا در پردازش صوت"));
        reader.readAsDataURL(blob);
      });

      const res = await fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: mimeType || "audio/webm",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در تبدیل ویس به متن");
      }
      if (data.text) {
        onTranscriptReceived(data.text);
      } else {
        setErrorMsg("متنی در ویس شناسایی نشد. دوباره تلاش کنید.");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ارتباط با سرور تبدیل گفتار"
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        "مرورگر شما از ضبط صدا پشتیبانی نمی‌کند. می‌توانید فایل ویس آپلود کنید."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType: preferredType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, { type: preferredType });
        setIsRecording(false);
        setRecordingSeconds(0);
        if (blob.size > 0) {
          await transcribeAudioBlob(blob, preferredType);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg("دسترسی به میکروفون مجاز نشد. می‌توانید فایل صوتی آپلود کنید.");
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAudioUpload = async (file: File | undefined) => {
    if (!file) return;
    await transcribeAudioBlob(file, file.type || "audio/mp3");
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          ref={pdfInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple={allowMultipleImages}
          className="hidden"
          onChange={(e) => {
            void handlePdfPick(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple={allowMultipleImages}
          className="hidden"
          onChange={(e) => {
            void handleImagesPick(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            void handleAudioUpload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={textFileInputRef}
          type="file"
          accept=".txt,.md,.tex,.csv"
          className="hidden"
          onChange={(e) => {
            void handleTextFileUpload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        {allowPdfUpload && (
          <button
            type="button"
            disabled={disabled || isTranscribing || isReadingPdf}
            onClick={() => pdfInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/6 border border-[#0F4C81]/25 rounded-lg hover:bg-[#0F4C81]/12 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isReadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileUp className="w-4 h-4" />
            )}
            <span>
              {allowMultipleImages
                ? `آپلود فایل پی‌دی‌اف جزوه / اسلاید (${pdfCount}/۲)`
                : "آپلود فایل پی‌دی‌اف جزوه / اسلاید"}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled || isTranscribing}
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImagePlus className="w-4 h-4 text-[#0F4C81]" />
          <span>
            {allowMultipleImages
              ? `آپلود عکس جزوه / کتاب (${imageCount}/۶)`
              : "ارسال عکس (جزوه / سوال)"}
          </span>
        </button>

        {allowTextFileUpload && (
          <button
            type="button"
            disabled={disabled || isTranscribing}
            onClick={() => textFileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-500" />
            <span>آپلود فایل متن جزوه</span>
          </button>
        )}

        {!isRecording ? (
          <button
            type="button"
            disabled={disabled || isTranscribing}
            onClick={startRecording}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTranscribing ? (
              <Loader2 className="w-4 h-4 text-[#0F4C81] animate-spin" />
            ) : (
              <Mic className="w-4 h-4 text-[#0F4C81]" />
            )}
            <span>
              {isTranscribing ? "در حال تبدیل ویس به متن..." : "ضبط ویس"}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-red-600 border border-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span className="tabular-nums">
              توقف ضبط ({formatDuration(recordingSeconds)})
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled || isTranscribing || isRecording}
          onClick={() => audioInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-4 h-4 text-slate-500" />
          <span>آپلود فایل صوتی</span>
        </button>
      </div>

      {errorMsg && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </div>
      )}

      {currentFiles.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {currentFiles.map((item, idx) => {
            const isPdf = item.mimeType === "application/pdf";
            return (
              <div
                key={item.id}
                className={`flex items-center gap-2.5 p-2 rounded-lg max-w-[290px] border ${
                  isPdf
                    ? "bg-[#0F4C81]/5 border-[#0F4C81]/25"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                {isPdf ? (
                  <div className="w-11 h-11 rounded-md bg-[#0F4C81] text-white flex flex-col items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                    <span className="text-[9px] font-bold tracking-tight mt-0.5">
                      PDF
                    </span>
                  </div>
                ) : (
                  <img
                    src={item.previewUrl}
                    alt={`صفحه ${idx + 1} منبع ضمیمه‌شده`}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-md object-cover border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {item.fileName || `پیوست ${idx + 1}`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {isPdf
                      ? `فایل پی‌دی‌اف${
                          item.fileSizeBytes
                            ? ` · ${formatFileSizeFa(item.fileSizeBytes)}`
                            : ""
                        } · آماده تحلیل مستقیم`
                      : `صفحه ${idx + 1} · آماده تحلیل`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(item.id)}
                  aria-label="حذف فایل پیوست"
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-md transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
