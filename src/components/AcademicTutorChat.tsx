import { useEffect, useRef, useState } from "react";
import {
  Send,
  Loader2,
  Trash2,
  Volume2,
  MessageSquareText,
  BookOpen,
  FileText,
} from "lucide-react";
import {
  AcademicLevel,
  AttachedMedia,
  ModuleLaunchPreset,
} from "../types/study";
import { MultimodalComposer } from "./MultimodalComposer";
import { AcademicMarkdown } from "./AcademicMarkdown";
import { createWavBlobUrl } from "../utils/wavHelper";

interface ChatAttachmentPreview {
  previewUrl: string;
  fileName: string;
  isPdf: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  attachments?: ChatAttachmentPreview[];
  audioUrl?: string;
}

interface AcademicTutorChatProps {
  launchPreset?: ModuleLaunchPreset | null;
}

const STARTER_PROMPTS = [
  "قانون دوم نیوتن، اصطکاک و نیروی عمودی تکیه‌گاه در فیزیک ۱ هالیدی را از صفر با مثال عددی توضیح بده",
  "قضیه اساسی حسابان، انتگرال‌گیری به روش تغییر متغیر و جز به جز در ریاضی توماس را گام‌به‌گام آموزش بده",
  "تحلیل گره و مش و پاسخ فرکانسی مدارهای RLC در کتاب مدار سادیکو را همراه با دام‌های امتحانی شرح بده",
  "قضیه کار و انرژی، تکانه خطی و برخوردهای کشسان و ناکشسان را با حل چند مثال تشریحی یاد بده",
];

export function AcademicTutorChat({ launchPreset }: AcademicTutorChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [textbook, setTextbook] = useState("");
  const [academicLevel, setAcademicLevel] =
    useState<AcademicLevel>("کارشناسی");
  const [media, setMedia] = useState<AttachedMedia>({});

  const [isStreaming, setIsStreaming] = useState(false);
  const [synthesizingMsgId, setSynthesizingMsgId] = useState<string | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (launchPreset) {
      setTextbook(launchPreset.textbook);
      setInput(
        `می‌خواهم مبحث «${launchPreset.topic}» را عمیق و مرحله‌به‌مرحله یاد بگیرم. لطفاً از پایه با مثال تدریس کن.`
      );
    }
  }, [launchPreset]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    const attachedImages =
      media.images?.map((img) => ({
        base64: img.base64,
        mimeType: img.mimeType,
      })) || [];
    const attachmentPreviews: ChatAttachmentPreview[] =
      media.images?.map((item) => ({
        previewUrl: item.previewUrl,
        fileName: item.fileName,
        isPdf: item.mimeType === "application/pdf",
      })) || [];

    if ((!textToSend && attachedImages.length === 0) || isStreaming) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text:
        textToSend ||
        "لطفاً فایل‌ها یا تصاویر ضمیمه‌شده را با دقت بررسی و تدریس کن.",
      attachments:
        attachmentPreviews.length > 0 ? attachmentPreviews : undefined,
    };

    const assistantId = `m_${Date.now() + 1}`;
    const historyPayload = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "model", text: "" },
    ]);
    if (!overrideText) setInput("");
    setMedia({});
    setIsStreaming(true);

    try {
      const response = await fetch("/api/ai/tutor-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.text,
          history: historyPayload,
          textbook: textbook.trim(),
          academicLevel,
          images: attachedImages,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "خطا در ارتباط با استاد هوشمند");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let pendingChunkText = "";
      let flushScheduled = false;

      const flushPendingChunks = () => {
        flushScheduled = false;
        if (!pendingChunkText) return;
        const toAppend = pendingChunkText;
        pendingChunkText = "";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: m.text + toAppend } : m
          )
        );
      };

      const scheduleFlush = () => {
        if (flushScheduled) return;
        flushScheduled = true;
        requestAnimationFrame(flushPendingChunks);
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          let evt: {
            chunk?: string;
            error?: string;
            done?: boolean;
          } | null = null;
          try {
            evt = JSON.parse(jsonStr) as {
              chunk?: string;
              error?: string;
              done?: boolean;
            };
          } catch {
            evt = null;
          }
          if (evt?.error) {
            throw new Error(evt.error);
          }
          if (evt?.chunk) {
            pendingChunkText += evt.chunk;
            scheduleFlush();
          }
        }
      }
      flushPendingChunks();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در دریافت پاسخ استاد"
      );
      setMessages((prev) =>
        prev.filter((m) => m.id !== assistantId || m.text.length > 0)
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const handlePlayMessageAudio = async (msg: ChatMessage) => {
    if (msg.audioUrl && audioRef.current) {
      audioRef.current.src = msg.audioUrl;
      await audioRef.current.play().catch(() => {});
      return;
    }

    setSynthesizingMsgId(msg.id);
    setErrorMsg(null);
    try {
      // Strip markdown/latex symbols lightly for cleaner Persian speech
      const cleanSpeechText = msg.text
        .replace(/```[\s\S]*?```/g, " کد برنامه را در صفحه ببینید. ")
        .replace(/\$\$[\s\S]*?\$\$/g, " فرمول در متن نوشته شده است. ")
        .replace(/[#*_`]/g, "")
        .slice(0, 1400);

      const res = await fetch("/api/ai/podcast-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "lecture",
          segments: [{ speaker: "Professor", text: cleanSpeechText }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در تبدیل پاسخ به صوت");
      }
      const url = createWavBlobUrl(data.audioBase64);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, audioUrl: url } : m))
      );
      if (audioRef.current) {
        audioRef.current.src = url;
        await audioRef.current.play().catch(() => {});
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در پخش صوتی پاسخ"
      );
    } finally {
      setSynthesizingMsgId(null);
    }
  };

  return (
    <div className="space-y-5">
      <audio ref={audioRef} className="hidden" />

      {/* Tutor Context Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              استاد آنلاین و گفت‌وگوی درسی
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              پاسخ‌گویی گام‌به‌گام برای تمام دروس تخصصی و عمومی با متن، عکس جزوه و ویس
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>گفت‌وگوی جدید</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="relative">
            <BookOpen className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={textbook}
              onChange={(e) => setTextbook(e.target.value)}
              placeholder="کتاب مبنا یا نام درس (مثلاً: فیزیک پایه ۱ هالیدی، ریاضی توماس، مدار سادیکو)"
              className="w-full pr-10 pl-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
            />
          </div>
          <select
            value={academicLevel}
            onChange={(e) => setAcademicLevel(e.target.value as AcademicLevel)}
            className="px-3.5 py-2.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81] focus:bg-white"
          >
            <option value="کارشناسی">مقطع: کارشناسی</option>
            <option value="کارشناسی ارشد">مقطع: کارشناسی ارشد</option>
            <option value="دکتری و پژوهش">مقطع: دکتری و پژوهش</option>
            <option value="کنکور ارشد / المپیاد">
              مقطع: کنکور ارشد / المپیاد
            </option>
          </select>
        </div>
      </section>

      {/* Conversation Feed */}
      <section
        className={`bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6 ${
          messages.length > 0
            ? "min-h-[380px] max-h-[64vh] overflow-y-auto"
            : ""
        }`}
      >
        {messages.length === 0 ? (
          <div className="py-5 sm:py-10 text-center space-y-5 sm:space-y-6">
            <MessageSquareText className="w-8 h-8 text-[#0F4C81] mx-auto" />
            <div className="space-y-2">
              <h3 className="text-base font-bold text-slate-900">
                سوال درسی خود را بپرسید یا عکس جزوه را ارسال کنید
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                این بخش برای تدریس و رفع اشکال دروس تخصصی و پایه دانشگاه طراحی شده؛ از فیزیک هالیدی، ریاضی عمومی، معادلات دیفرانسیل و مهندسی برق و کامپیوتر تا مکانیک، شیمی و علوم پزشکی.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto text-right">
              {STARTER_PROMPTS.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => void sendMessage(p)}
                  className="p-4 text-xs text-slate-700 bg-slate-50/70 border border-slate-200/80 rounded-xl hover:bg-slate-100/70 hover:border-slate-300 transition-colors text-right leading-relaxed cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`p-5 rounded-2xl ${
                  isUser
                    ? "bg-[#0F4C81]/6 mr-auto max-w-2xl"
                    : "bg-slate-50/70 border border-slate-100 max-w-4xl"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span
                    className={`text-xs font-bold ${
                      isUser ? "text-[#0F4C81]" : "text-slate-900"
                    }`}
                  >
                    {isUser ? "شما" : "استاد دانش‌یار"}
                  </span>

                  {!isUser && msg.text && !isStreaming && (
                    <button
                      type="button"
                      disabled={synthesizingMsgId === msg.id}
                      onClick={() => void handlePlayMessageAudio(msg)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-[#0F4C81] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                    >
                      {synthesizingMsgId === msg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>
                        {msg.audioUrl ? "پخش صوتی" : "شنیدن توضیح"}
                      </span>
                    </button>
                  )}
                </div>

                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 mb-3">
                    {msg.attachments.map((att, idx) =>
                      att.isPdf ? (
                        <div
                          key={idx}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#0F4C81]/25 text-xs font-semibold text-[#0F4C81]"
                        >
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate max-w-[220px]">
                            {att.fileName || `فایل پی‌دی‌اف ${idx + 1}`}
                          </span>
                        </div>
                      ) : (
                        <img
                          key={idx}
                          src={att.previewUrl}
                          alt={`تصویر پیوست ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-24 h-24 rounded-xl object-cover border border-slate-200"
                        />
                      )
                    )}
                  </div>
                )}

                {msg.text ? (
                  <AcademicMarkdown content={msg.text} />
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F4C81]" />
                    <span>در حال تحلیل و نگارش پاسخ علمی...</span>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </section>

      {errorMsg && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="سوال درسی خود را بنویسید (برای خط جدید Shift+Enter بزنید)..."
            className="flex-1 min-w-[260px] px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
          />
          <button
            type="button"
            disabled={
              isStreaming ||
              (!input.trim() && (media.images?.length || 0) === 0)
            }
            onClick={() => void sendMessage()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-50 cursor-pointer self-end"
          >
            {isStreaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>ارسال سوال</span>
          </button>
        </div>

        <MultimodalComposer
          media={media}
          onMediaChange={setMedia}
          onTranscriptReceived={(text) =>
            setInput((prev) => (prev ? `${prev} ${text}` : text))
          }
          onSourceTextImported={(text) =>
            setInput((prev) => (prev ? `${prev}\n${text}` : text))
          }
          disabled={isStreaming}
        />
      </section>
    </div>
  );
}
