import katex from "katex";
import { PodcastChapter, PodcastData } from "../types/study";
import { normalizeLatexMarkdown } from "../components/AcademicMarkdown";
import { CompactAdpcmAudio, encodeWavBlobToCompactAdpcm } from "./wavHelper";

export interface OfflineSegmentWindow {
  index: number;
  start: number;
  end: number;
}

export interface OfflinePartAudioSource {
  wavBlob: Blob;
  timings: OfflineSegmentWindow[];
  durationSec: number;
}

interface SerializedBoardEntry {
  segIdx: number;
  stepTitle: string;
  equationsHtml: string[];
  derivationHtml: string;
  tone: "trap" | "tip" | "example" | "default";
}

interface SerializedSegment {
  speaker: "Professor" | "Student";
  displayName: string;
  html: string;
}

interface SerializedChapter {
  chapterNumber: number;
  title: string;
  partGoal: string;
  durationEstimateMin: number;
  audio: CompactAdpcmAudio | null;
  timings: OfflineSegmentWindow[];
  durationSec: number;
  segments: SerializedSegment[];
  boardEntries: SerializedBoardEntry[];
  fallbackBoardEquationsHtml: string[];
}

interface SerializedOfflinePayload {
  podcastTitle: string;
  textbookRef: string;
  overview: string;
  formatLabel: string;
  exportedAtFa: string;
  totalMinutes: number;
  totalWords: number;
  chapters: SerializedChapter[];
  studyDeck: {
    testTipsHtml: string[];
    alternativeMethods: Array<{ title: string; whenToUseHtml: string }>;
    traps: Array<{ trapHtml: string; correctionHtml: string }>;
    boardEquationsHtml: string[];
    keyTakeawaysHtml: string[];
    quiz: Array<{
      questionHtml: string;
      optionsHtml: string[];
      correctIndex: number;
      explanationHtml: string;
    }>;
    practice: Array<{
      problemHtml: string;
      hintHtml: string;
      finalAnswerHtml: string;
    }>;
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLatexToOfflineMathML(expr: string, displayMode: boolean): string {
  try {
    const mathml = katex.renderToString(expr.trim(), {
      displayMode,
      output: "mathml",
      strict: false,
      throwOnError: false,
    });
    if (displayMode) {
      return `<div class="math-block" dir="ltr">${mathml}</div>`;
    }
    return `<span class="math-inline" dir="ltr">${mathml}</span>`;
  } catch {
    const safe = escapeHtml(expr.trim());
    return displayMode
      ? `<div class="math-block math-fallback" dir="ltr">${safe}</div>`
      : `<code class="math-inline math-fallback" dir="ltr">${safe}</code>`;
  }
}

/**
 * Converts Persian academic Markdown + LaTeX into self-contained HTML with
 * native MathML equations (100% crisp offline with zero external CDN/fonts).
 */
function renderAcademicToOfflineHtml(raw: string, displayMath = false): string {
  if (!raw || !raw.trim()) return "";
  const normalized = normalizeLatexMarkdown(raw, displayMath);

  const tokens: string[] = [];
  const hold = (html: string) => {
    const key = `@@OFFLINE_HTML_${tokens.length}@@`;
    tokens.push(html);
    return key;
  };

  // 1. Display math $$ ... $$
  let work = normalized.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) =>
    hold(renderLatexToOfflineMathML(inner, true))
  );

  // 2. Inline math $ ... $
  work = work.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_m, inner: string) =>
    hold(renderLatexToOfflineMathML(inner, false))
  );

  // 3. Inline code `...`
  work = work.replace(/`([^`\n]+)`/g, (_m, code: string) =>
    hold(`<code class="inline-code" dir="ltr">${escapeHtml(code)}</code>`)
  );

  // 4. Escape remaining prose safely
  work = escapeHtml(work);

  // 5. Unescape escaped dollar signs \$
  work = work.replace(/\\\$/g, "$");

  // 6. Basic Markdown formatting (bold, italic, headings, lists, paragraphs)
  work = work.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  work = work.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

  const blocks = work
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const htmlBlocks = blocks.map((block) => {
    if (/^@@OFFLINE_HTML_\d+@@$/.test(block)) {
      return block;
    }
    const lines = block.split("\n");
    const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
    if (isBulletList) {
      const items = lines
        .map((l) => `<li>${l.replace(/^\s*[-*•]\s+/, "")}</li>`)
        .join("");
      return `<ul>${items}</ul>`;
    }
    const isOrderedList = lines.every((l) => /^\s*\d+[.)]\s+/.test(l));
    if (isOrderedList) {
      const items = lines
        .map((l) => `<li>${l.replace(/^\s*\d+[.)]\s+/, "")}</li>`)
        .join("");
      return `<ol>${items}</ol>`;
    }
    if (/^###\s+/.test(block)) {
      return `<h4>${block.replace(/^###\s+/, "")}</h4>`;
    }
    if (/^##\s+/.test(block)) {
      return `<h3>${block.replace(/^##\s+/, "")}</h3>`;
    }
    return `<p>${block.replace(/\n/g, "<br/>")}</p>`;
  });

  let finalHtml = htmlBlocks.join("\n");
  tokens.forEach((val, idx) => {
    finalHtml = finalHtml.replace(`@@OFFLINE_HTML_${idx}@@`, () => val);
  });

  return finalHtml;
}

function classifyBoardTone(
  title: string
): "trap" | "tip" | "example" | "default" {
  if (title.includes("دام") || title.includes("اشتباه")) return "trap";
  if (title.includes("تستی")) return "tip";
  if (title.includes("مثال") || title.includes("روش دوم")) return "example";
  return "default";
}

function safeJsonForScriptTag(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, "-")
    .trim()
    .slice(0, 48);
  return cleaned || "danesh-yar-class";
}

export async function buildOfflinePodcastClassroomHtml(
  podcast: PodcastData,
  audioMap: Record<number, OfflinePartAudioSource | undefined>,
  onProgress?: (label: string) => void
): Promise<{ blob: Blob; fileName: string; includedAudioParts: number }> {
  const sortedChapters: PodcastChapter[] = [...(podcast.chapters || [])].sort(
    (a, b) => a.chapterNumber - b.chapterNumber
  );

  const serializedChapters: SerializedChapter[] = [];
  let includedAudioParts = 0;

  for (let i = 0; i < sortedChapters.length; i++) {
    const ch = sortedChapters[i];
    const partIdx =
      podcast.outlineParts && podcast.outlineParts.length > 0
        ? Math.max(0, ch.chapterNumber - 1)
        : i;
    const audioEntry = audioMap[partIdx] || audioMap[i];

    let compactAudio: CompactAdpcmAudio | null = null;
    if (audioEntry?.wavBlob) {
      onProgress?.(
        `در حال فشرده‌سازی و بسته‌بندی صوت و تخته بخش ${i + 1} از ${sortedChapters.length}...`
      );
      await new Promise((r) => window.setTimeout(r, 15));
      compactAudio = await encodeWavBlobToCompactAdpcm(audioEntry.wavBlob, 16000);
      if (compactAudio) includedAudioParts++;
    }

    const segments: SerializedSegment[] = (ch.segments || []).map((seg) => ({
      speaker: seg.speaker,
      displayName: seg.speaker === "Student" ? "دانشجو" : "استاد",
      html: renderAcademicToOfflineHtml(seg.text || ""),
    }));

    const boardEntries: SerializedBoardEntry[] = (ch.segments || [])
      .map((seg, segIdx) => ({
        segIdx,
        stepTitle: seg.boardStep?.stepTitle || "",
        equationsHtml: (seg.boardStep?.equations || []).map((eq) =>
          renderAcademicToOfflineHtml(eq, true)
        ),
        derivationHtml: seg.boardStep?.derivationNote
          ? renderAcademicToOfflineHtml(seg.boardStep.derivationNote)
          : "",
        tone: classifyBoardTone(seg.boardStep?.stepTitle || ""),
      }))
      .filter(
        (entry) => entry.equationsHtml.length > 0 || Boolean(entry.derivationHtml)
      );

    serializedChapters.push({
      chapterNumber: ch.chapterNumber || i + 1,
      title: ch.title || `بخش ${i + 1}`,
      partGoal: ch.partGoal || "",
      durationEstimateMin: Number(ch.durationEstimateMin) || 12,
      audio: compactAudio,
      timings: audioEntry?.timings || [],
      durationSec: audioEntry?.durationSec || 0,
      segments,
      boardEntries,
      fallbackBoardEquationsHtml: (ch.boardEquations || []).map((eq) =>
        renderAcademicToOfflineHtml(eq, true)
      ),
    });
  }

  onProgress?.("در حال ساخت فایل آفلاین یکپارچه کلاس...");
  await new Promise((r) => window.setTimeout(r, 15));

  const boardEquations = Array.from(
    new Set(sortedChapters.flatMap((ch) => ch.boardEquations || []))
  );
  const keyTakeaways = Array.from(
    new Set(sortedChapters.flatMap((ch) => ch.keyTakeaways || []))
  );
  const testTips = Array.from(
    new Set(sortedChapters.flatMap((ch) => ch.testTips || []))
  );
  const chapterQuiz = sortedChapters.flatMap((ch) => ch.chapterQuiz || []);
  const practiceProblems = sortedChapters.flatMap(
    (ch) => ch.practiceProblems || []
  );
  const traps = sortedChapters.flatMap(
    (ch) => ch.commonMistakesAndTraps || []
  );
  const methods = sortedChapters.flatMap(
    (ch) => ch.alternativeMethodsGuide || []
  );

  const totalMinutes = sortedChapters.reduce(
    (s, ch) => s + (Number(ch.durationEstimateMin) || 0),
    0
  );
  const totalWords = sortedChapters.reduce(
    (sum, ch) =>
      sum +
      (ch.segments || []).reduce(
        (w, seg) => w + (seg.text ? seg.text.trim().split(/\s+/).length : 0),
        0
      ),
    0
  );

  const payload: SerializedOfflinePayload = {
    podcastTitle: podcast.podcastTitle || "کلاس درس صوتی دانش‌یار",
    textbookRef: podcast.textbookRef || "منابع دانشگاهی",
    overview: podcast.overview || "",
    formatLabel:
      podcast.format === "dialogue"
        ? "گفت‌وگوی استاد و دانشجو"
        : "تدریس تک‌نفره استاد",
    exportedAtFa: new Date().toLocaleDateString("fa-IR"),
    totalMinutes,
    totalWords,
    chapters: serializedChapters,
    studyDeck: {
      testTipsHtml: testTips.map((t) => renderAcademicToOfflineHtml(t)),
      alternativeMethods: methods.map((m) => ({
        title: m.title,
        whenToUseHtml: renderAcademicToOfflineHtml(m.whenToUse),
      })),
      traps: traps.map((t) => ({
        trapHtml: renderAcademicToOfflineHtml(t.trap),
        correctionHtml: renderAcademicToOfflineHtml(t.correction),
      })),
      boardEquationsHtml: boardEquations.map((eq) =>
        renderAcademicToOfflineHtml(eq, true)
      ),
      keyTakeawaysHtml: keyTakeaways.map((k) => renderAcademicToOfflineHtml(k)),
      quiz: chapterQuiz.map((q) => ({
        questionHtml: renderAcademicToOfflineHtml(q.question),
        optionsHtml: (q.options || []).map((o) => renderAcademicToOfflineHtml(o)),
        correctIndex: q.correctIndex,
        explanationHtml: renderAcademicToOfflineHtml(q.explanation),
      })),
      practice: practiceProblems.map((p) => ({
        problemHtml: renderAcademicToOfflineHtml(p.problem),
        hintHtml: p.hint ? renderAcademicToOfflineHtml(p.hint) : "",
        finalAnswerHtml: renderAcademicToOfflineHtml(p.finalAnswer),
      })),
    },
  };

  const html = generateStandalonePlayerDocument(payload);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const fileName = `${sanitizeFileName(podcast.podcastTitle)}-کلاس-آفلاین-کامل.html`;

  return { blob, fileName, includedAudioParts };
}

function generateStandalonePlayerDocument(
  payload: SerializedOfflinePayload
): string {
  const safeTitle = escapeHtml(payload.podcastTitle);
  const serializedJson = safeJsonForScriptTag(payload);

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — کلاس آفلاین دانش‌یار</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --navy: #0f4c81;
      --navy-hover: #0c3d68;
      --board-bg: #0b192c;
      --board-header: #081322;
      --board-panel: #07111e;
      --board-border: #1e293b;
      --emerald: #059669;
      --amber: #d97706;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: Vazirmatn, "Vazir", "IRANSans", "Segoe UI", Tahoma, system-ui, -apple-system, sans-serif;
      line-height: 1.8;
      -webkit-font-smoothing: antialiased;
    }
    button {
      font-family: inherit;
      cursor: pointer;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
      padding: 0 20px;
      height: 60px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand {
      font-weight: 800;
      font-size: 16px;
      color: var(--navy);
      white-space: nowrap;
    }
    .offline-meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .container {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 16px 64px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 24px;
    }
    .meta-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 8px;
    }
    .meta-accent {
      color: var(--navy);
      font-weight: 700;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 22px;
      font-weight: 800;
      line-height: 1.45;
      color: var(--text);
    }
    .overview {
      margin: 0;
      font-size: 14px;
      color: #475569;
    }
    .parts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 10px;
      margin-top: 18px;
    }
    .part-btn {
      text-align: right;
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      transition: border-color 0.15s, background-color 0.15s;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .part-btn:hover { border-color: #94a3b8; }
    .part-btn.active {
      border-color: var(--navy);
      background: rgba(15, 76, 129, 0.06);
    }
    .part-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
    }
    .part-num { font-weight: 700; color: #334155; }
    .part-btn.active .part-num { color: var(--navy); }
    .part-sub { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .part-title { font-size: 13px; font-weight: 600; color: var(--text); line-height: 1.5; }
    .player-bar {
      margin-top: 20px;
      padding-top: 18px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .player-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .player-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .btn-primary {
      background: var(--navy);
      color: #ffffff;
      border: none;
      border-radius: 12px;
      padding: 10px 20px;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: background-color 0.15s;
    }
    .btn-primary:hover { background: var(--navy-hover); }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-outline {
      background: #f8fafc;
      color: #334155;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .btn-outline:hover { background: #f1f5f9; }
    .seek-row {
      display: flex;
      align-items: center;
      gap: 12px;
      direction: ltr;
    }
    .time-label {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      min-width: 44px;
      text-align: center;
    }
    input[type="range"] {
      flex: 1;
      accent-color: var(--navy);
      cursor: pointer;
    }
    /* CHALKBOARD */
    .board {
      background: var(--board-bg);
      color: #f8fafc;
      border: 1px solid var(--board-border);
      border-radius: 20px;
      overflow: hidden;
    }
    .board-head {
      background: var(--board-header);
      border-bottom: 1px solid var(--board-border);
      padding: 16px 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .board-title {
      font-size: 15px;
      font-weight: 700;
      color: #ffffff;
    }
    .board-sub {
      font-size: 12px;
      color: #94a3b8;
      margin-right: 8px;
    }
    .board-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .board-btn {
      background: rgba(30, 41, 59, 0.85);
      color: #e2e8f0;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
    }
    .board-btn:hover:not(:disabled) { background: #334155; }
    .board-btn:disabled { opacity: 0.35; cursor: default; }
    .board-btn-accent {
      background: rgba(14, 165, 233, 0.14);
      color: #7dd3fc;
      border: 1px solid rgba(56, 189, 248, 0.3);
    }
    .board-body {
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .board-stage {
      min-height: 240px;
      background: var(--board-panel);
      border: 1px solid rgba(30, 41, 59, 0.9);
      border-radius: 16px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
    }
    .board-step-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(30, 41, 59, 0.9);
    }
    .step-title { font-size: 16px; font-weight: 700; color: #7dd3fc; }
    .step-title.tone-trap { color: #fcd34d; }
    .step-title.tone-tip { color: #fde047; }
    .step-title.tone-example { color: #6ee7b7; }
    .board-derivation {
      border-top: 1px solid rgba(30, 41, 59, 0.9);
      padding-top: 16px;
      font-size: 15px;
      line-height: 2.05;
      color: #f1f5f9;
    }
    .board-trail {
      max-height: 360px;
      overflow-y: auto;
      border: 1px solid var(--board-border);
      border-radius: 14px;
      background: rgba(8, 19, 34, 0.72);
    }
    .trail-item {
      width: 100%;
      text-align: right;
      background: transparent;
      border: none;
      border-bottom: 1px solid rgba(30, 41, 59, 0.85);
      color: #e2e8f0;
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .trail-item:last-child { border-bottom: none; }
    .trail-item:hover { background: rgba(30, 41, 59, 0.5); }
    .trail-item.active { background: rgba(14, 165, 233, 0.14); }
    /* MATHML STYLING */
    math {
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", "Times New Roman", serif;
      font-size: 1.12em;
    }
    .math-block {
      margin: 12px 0;
      padding: 12px 16px;
      overflow-x: auto;
      text-align: center;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.04);
      font-size: 1.12rem;
    }
    .board .math-block {
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(51, 65, 85, 0.65);
      color: #f8fafc;
      font-size: 1.2rem;
    }
    .math-inline {
      display: inline-block;
      margin: 0 3px;
      vertical-align: middle;
    }
    .inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.9em;
      background: rgba(15, 23, 42, 0.08);
      padding: 1px 6px;
      border-radius: 5px;
    }
    .board .inline-code { background: rgba(148, 163, 184, 0.16); color: #e2e8f0; }
    /* TABS & DECK */
    .deck {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      overflow: hidden;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      padding: 0 24px;
      border-bottom: 1px solid var(--border);
      background: #f8fafc;
    }
    .tab-btn {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      padding: 14px 2px;
      font-size: 14px;
      font-weight: 600;
      color: var(--muted);
    }
    .tab-btn.active {
      color: var(--navy);
      border-bottom-color: var(--navy);
    }
    .deck-body { padding: 24px; }
    .seg-item {
      padding: 16px;
      border-bottom: 1px solid #f1f5f9;
      border-radius: 12px;
      cursor: pointer;
      transition: background-color 0.15s;
    }
    .seg-item:hover { background: #f8fafc; }
    .seg-item.active { background: rgba(15, 76, 129, 0.06); }
    .seg-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      margin-bottom: 6px;
    }
    .speaker-prof { color: var(--navy); font-weight: 700; }
    .speaker-student { color: var(--emerald); font-weight: 700; }
    .prose p { margin: 0 0 10px; }
    .prose p:last-child { margin-bottom: 0; }
    .section-block { margin-bottom: 28px; }
    .section-block:last-child { margin-bottom: 0; }
    .section-title { font-size: 16px; font-weight: 700; margin: 0 0 12px; color: var(--text); }
    .tip-box {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 12px;
      padding: 14px 18px;
    }
    .tip-row { padding: 8px 0; border-bottom: 1px solid rgba(253, 230, 138, 0.6); font-size: 14px; }
    .tip-row:last-child { border-bottom: none; }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .sub-card {
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
    }
    .quiz-card {
      padding: 18px 0;
      border-bottom: 1px solid var(--border);
    }
    .quiz-card:last-child { border-bottom: none; }
    .quiz-opts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .quiz-opt {
      text-align: right;
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 14px;
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .quiz-opt:hover { background: #f8fafc; }
    .quiz-opt.correct { background: #ecfdf5; border-color: #10b981; color: #064e3b; }
    .quiz-opt.wrong { background: #fef2f2; border-color: #f87171; color: #7f1d1d; }
    .quiz-feedback {
      margin-top: 12px;
      background: #f8fafc;
      border-radius: 10px;
      padding: 12px 14px;
      font-size: 13.5px;
    }
    .practice-reveal {
      margin-top: 10px;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
      font-size: 14px;
    }
    .hidden { display: none !important; }
    @media (max-width: 640px) {
      .card, .board-body, .deck-body { padding: 16px; }
      h1 { font-size: 18px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">دانش‌یار · کلاس آفلاین</div>
    <div class="offline-meta" id="topbarMeta"></div>
  </header>

  <main class="container">
    <section class="card">
      <div class="meta-line" id="courseMeta"></div>
      <h1 id="courseTitle"></h1>
      <p class="overview" id="courseOverview"></p>
      <div class="parts-grid" id="partsGrid"></div>

      <audio id="audioPlayer"></audio>
      <div class="player-bar">
        <div class="player-controls">
          <div class="player-left">
            <button type="button" class="btn-primary" id="playBtn">پخش بخش ۱</button>
            <span class="offline-meta" id="playerStatus"></span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn-outline" id="rateBtn">1x</button>
            <button type="button" class="btn-outline" id="dlWavBtn">ذخیره صوت این بخش</button>
          </div>
        </div>
        <div class="seek-row">
          <span class="time-label" id="curTime">00:00</span>
          <input type="range" id="seekBar" min="0" max="100" step="0.1" value="0" />
          <span class="time-label" id="durTime">00:00</span>
        </div>
      </div>
    </section>

    <section class="board">
      <div class="board-head">
        <div>
          <span class="board-title" id="boardTitle">تخته سیاه زنده کلاس</span>
          <span class="board-sub" id="boardChapterTitle"></span>
        </div>
        <div class="board-actions">
          <span class="board-sub" id="boardStepCounter"></span>
          <button type="button" class="board-btn" id="prevBoardBtn">گام قبلی</button>
          <button type="button" class="board-btn" id="nextBoardBtn">گام بعدی</button>
          <button type="button" class="board-btn board-btn-accent" id="toggleAllBoardBtn">نمایش کل تخته</button>
        </div>
      </div>
      <div class="board-body">
        <div class="board-stage" id="boardStage"></div>
        <div id="boardTrailWrap" class="hidden">
          <div style="font-size:12px;color:#94a3b8;margin-bottom:8px;">روند گام‌به‌گام تخته بخش جاری (روی هر گام کلیک کنید تا صدا به همان لحظه برود):</div>
          <div class="board-trail" id="boardTrail"></div>
        </div>
      </div>
    </section>

    <section class="deck">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="transcript" id="tabTranscript">متن همگام کلاس</button>
        <button type="button" class="tab-btn" data-tab="methods" id="tabMethods">نکات تستی، روش‌ها و فرمول‌ها</button>
        <button type="button" class="tab-btn" data-tab="practice" id="tabPractice">آزمونک و تمرین‌ها</button>
      </div>
      <div class="deck-body" id="deckBody"></div>
    </section>
  </main>

  <script id="classroom-data" type="application/json">${serializedJson}</script>
  <script>
  (function() {
    var DATA = JSON.parse(document.getElementById("classroom-data").textContent);
    var PERSIAN_LETTERS = ["الف", "ب", "ج", "د"];
    var IMA_INDEX = [-1,-1,-1,-1,2,4,6,8,-1,-1,-1,-1,2,4,6,8];
    var IMA_STEP = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];

    var state = {
      partIdx: 0,
      segIdx: 0,
      showAllBoard: false,
      activeTab: "transcript",
      rate: 1,
      quizAnswers: {},
      revealedPractice: {},
      blobUrls: {}
    };

    var audio = document.getElementById("audioPlayer");
    var playBtn = document.getElementById("playBtn");
    var rateBtn = document.getElementById("rateBtn");
    var dlWavBtn = document.getElementById("dlWavBtn");
    var seekBar = document.getElementById("seekBar");
    var curTimeEl = document.getElementById("curTime");
    var durTimeEl = document.getElementById("durTime");
    var playerStatus = document.getElementById("playerStatus");

    function formatSec(s) {
      if (!isFinite(s) || s < 0) return "00:00";
      var m = String(Math.floor(s / 60)).padStart(2, "0");
      var sec = String(Math.floor(s % 60)).padStart(2, "0");
      return m + ":" + sec;
    }

    function decodeAdpcmToWavUrl(adpcm) {
      if (!adpcm || !adpcm.base64) return null;
      var bin = atob(adpcm.base64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var n = adpcm.sampleCount;
      var sr = adpcm.sampleRate || 16000;
      var pcmBytes = n * 2;
      var wav = new ArrayBuffer(44 + pcmBytes);
      var dv = new DataView(wav);
      function writeStr(off, s) {
        for (var j = 0; j < s.length; j++) dv.setUint8(off + j, s.charCodeAt(j));
      }
      writeStr(0, "RIFF");
      dv.setUint32(4, 36 + pcmBytes, true);
      writeStr(8, "WAVE");
      writeStr(12, "fmt ");
      dv.setUint32(16, 16, true);
      dv.setUint16(20, 1, true);
      dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true);
      dv.setUint32(28, sr * 2, true);
      dv.setUint16(32, 2, true);
      dv.setUint16(34, 16, true);
      writeStr(36, "data");
      dv.setUint32(40, pcmBytes, true);

      var predictor = 0;
      var stepIndex = 0;
      var step = IMA_STEP[0];
      var outOff = 44;
      for (var k = 0; k < n; k++) {
        var b = bytes[k >> 1];
        var nibble = (k & 1) === 0 ? (b & 0x0f) : ((b >> 4) & 0x0f);
        var sign = nibble & 8;
        var delta = nibble & 7;
        var vpdiff = step >> 3;
        if (delta & 4) vpdiff += step;
        if (delta & 2) vpdiff += step >> 1;
        if (delta & 1) vpdiff += step >> 2;
        predictor += sign ? -vpdiff : vpdiff;
        if (predictor > 32767) predictor = 32767;
        else if (predictor < -32768) predictor = -32768;
        stepIndex += IMA_INDEX[nibble];
        if (stepIndex < 0) stepIndex = 0;
        else if (stepIndex > 88) stepIndex = 88;
        step = IMA_STEP[stepIndex];
        dv.setInt16(outOff, predictor, true);
        outOff += 2;
      }
      return URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    }

    function getPartAudioUrl(idx) {
      if (state.blobUrls[idx]) return state.blobUrls[idx];
      var ch = DATA.chapters[idx];
      if (!ch || !ch.audio) return null;
      var url = decodeAdpcmToWavUrl(ch.audio);
      if (url) state.blobUrls[idx] = url;
      return url;
    }

    function getActiveChapter() {
      return DATA.chapters[state.partIdx] || DATA.chapters[0];
    }

    function renderHeaderAndParts() {
      document.getElementById("topbarMeta").textContent =
        DATA.chapters.length + " بخش · ذخیره آفلاین " + DATA.exportedAtFa;
      document.getElementById("courseTitle").textContent = DATA.podcastTitle;
      document.getElementById("courseOverview").textContent = DATA.overview || "";
      document.getElementById("courseMeta").innerHTML =
        "<span>" + DATA.formatLabel + "</span>" +
        "<span>·</span><span>" + DATA.textbookRef + "</span>" +
        "<span>·</span><span class='meta-accent'>حدود " + DATA.totalMinutes + " دقیقه (" + DATA.chapters.length + " بخش)</span>";

      var grid = document.getElementById("partsGrid");
      grid.innerHTML = "";
      DATA.chapters.forEach(function(ch, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "part-btn" + (idx === state.partIdx ? " active" : "");
        btn.innerHTML =
          "<div class='part-head'>" +
          "<span class='part-num'>بخش " + (idx + 1) + "</span>" +
          "<span class='part-sub'>~" + ch.durationEstimateMin + " دقیقه" + (ch.audio ? " · صوت دارد" : " · متن و تخته") + "</span>" +
          "</div>" +
          "<div class='part-title'>" + ch.title + "</div>";
        btn.onclick = function() { selectPart(idx, false); };
        grid.appendChild(btn);
      });
    }

    function renderPlayerState() {
      var ch = getActiveChapter();
      var hasAudio = Boolean(ch && ch.audio);
      playBtn.disabled = !hasAudio;
      dlWavBtn.disabled = !hasAudio;
      seekBar.disabled = !hasAudio;
      if (!hasAudio) {
        playBtn.textContent = "این بخش صوت ندارد";
        playerStatus.textContent = "تخته سیاه و متن کامل بخش " + (state.partIdx + 1) + " فعال است";
      } else {
        playBtn.textContent = audio.paused ? ("پخش بخش " + (state.partIdx + 1)) : "توقف موقت";
        playerStatus.textContent = "بخش " + (state.partIdx + 1) + " · نوبت " + (state.segIdx + 1) + " از " + ch.segments.length;
      }
    }

    function renderBoard() {
      var ch = getActiveChapter();
      if (!ch) return;
      document.getElementById("boardTitle").textContent = "تخته سیاه زنده کلاس · بخش " + (state.partIdx + 1);
      document.getElementById("boardChapterTitle").textContent = "· " + ch.title;

      var entries = ch.boardEntries || [];
      var activeEntry = null;
      var activePos = -1;
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].segIdx <= state.segIdx) {
          activeEntry = entries[i];
          activePos = i;
        }
      }
      if (!activeEntry && entries.length > 0) {
        activeEntry = entries[0];
        activePos = 0;
      }

      document.getElementById("boardStepCounter").textContent =
        entries.length > 0 ? ("گام " + (activePos + 1) + " از " + entries.length) : "";
      document.getElementById("prevBoardBtn").disabled = activePos <= 0;
      document.getElementById("nextBoardBtn").disabled = activePos < 0 || activePos >= entries.length - 1;
      document.getElementById("toggleAllBoardBtn").textContent =
        state.showAllBoard ? "فقط تا همین لحظه" : "نمایش کل تخته";

      var stage = document.getElementById("boardStage");
      if (activeEntry) {
        stage.innerHTML =
          "<div>" +
            "<div class='board-step-head'>" +
              "<span class='step-title tone-" + activeEntry.tone + "'>" + (activeEntry.stepTitle || "در حال تدریس روی تخته") + "</span>" +
              "<span style='font-size:12px;color:#94a3b8;'>نوبت " + (activeEntry.segIdx + 1) + "</span>" +
            "</div>" +
            "<div style='margin-top:16px;'>" + activeEntry.equationsHtml.join("") + "</div>" +
          "</div>" +
          (activeEntry.derivationHtml ? "<div class='board-derivation prose'>" + activeEntry.derivationHtml + "</div>" : "");
      } else if (ch.fallbackBoardEquationsHtml.length > 0) {
        stage.innerHTML = "<div>" + ch.fallbackBoardEquationsHtml.join("") + "</div>";
      } else {
        stage.innerHTML = "<div style='color:#94a3b8;text-align:center;padding:40px 0;'>معادلات و نکات محوری این بخش اینجا نمایش داده می‌شوند.</div>";
      }

      var trailWrap = document.getElementById("boardTrailWrap");
      var trailEl = document.getElementById("boardTrail");
      var visible = state.showAllBoard
        ? entries
        : entries.filter(function(e) { return e.segIdx <= state.segIdx; });

      if (visible.length > 1) {
        trailWrap.classList.remove("hidden");
        trailEl.innerHTML = "";
        visible.forEach(function(entry) {
          var isCur = activeEntry && activeEntry.segIdx === entry.segIdx;
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "trail-item" + (isCur ? " active" : "");
          btn.innerHTML =
            "<div style='display:flex;justify-content:space-between;gap:8px;font-size:13px;'>" +
              "<strong style='color:" + (isCur ? "#7dd3fc" : "#e2e8f0") + ";'>" + (entry.stepTitle || ("نکته تخته " + (entry.segIdx + 1))) + "</strong>" +
              "<span style='font-size:11px;color:#94a3b8;'>نوبت " + (entry.segIdx + 1) + "</span>" +
            "</div>" +
            "<div>" + entry.equationsHtml.join("") + "</div>";
          btn.onclick = function() { jumpToSegment(entry.segIdx); };
          trailEl.appendChild(btn);
        });
      } else {
        trailWrap.classList.add("hidden");
      }
    }

    function renderDeck() {
      var ch = getActiveChapter();
      var body = document.getElementById("deckBody");
      document.querySelectorAll(".tab-btn").forEach(function(b) {
        b.classList.toggle("active", b.dataset.tab === state.activeTab);
      });
      document.getElementById("tabTranscript").textContent =
        "متن همگام بخش " + (state.partIdx + 1) + " (" + ch.segments.length + ")";

      if (state.activeTab === "transcript") {
        body.innerHTML = "";
        var hint = document.createElement("div");
        hint.style.cssText = "font-size:12px;color:#64748b;margin-bottom:14px;";
        hint.textContent = "روی هر نوبت گفتار کلیک کنید تا پخش صوت و تخته سیاه به همان لحظه برود.";
        body.appendChild(hint);

        ch.segments.forEach(function(seg, i) {
          var div = document.createElement("div");
          div.className = "seg-item" + (i === state.segIdx ? " active" : "");
          div.innerHTML =
            "<div class='seg-meta'>" +
              "<span class='" + (seg.speaker === "Professor" ? "speaker-prof" : "speaker-student") + "'>" + seg.displayName + "</span>" +
              "<span style='color:#94a3b8;'>" + (i === state.segIdx ? "در حال نمایش" : ("نوبت " + (i + 1))) + "</span>" +
            "</div>" +
            "<div class='prose' style='font-size:15px;'>" + seg.html + "</div>";
          div.onclick = function() { jumpToSegment(i); };
          body.appendChild(div);
        });
        return;
      }

      if (state.activeTab === "methods") {
        var d = DATA.studyDeck;
        var out = "";
        if (d.testTipsHtml.length) {
          out += "<div class='section-block'><h3 class='section-title'>نکات تستی طلایی کل فصل</h3><div class='tip-box'>" +
            d.testTipsHtml.map(function(h, idx) {
              return "<div class='tip-row prose'><strong>" + (idx + 1) + ". </strong>" + h + "</div>";
            }).join("") + "</div></div>";
        }
        if (d.alternativeMethods.length) {
          out += "<div class='section-block'><h3 class='section-title'>روش‌های حل جایگزین و سریع‌تر</h3><div class='grid-2'>" +
            d.alternativeMethods.map(function(m) {
              return "<div class='sub-card'><div style='font-weight:700;margin-bottom:6px;'>" + m.title + "</div><div class='prose' style='font-size:14px;color:#334155;'>" + m.whenToUseHtml + "</div></div>";
            }).join("") + "</div></div>";
        }
        if (d.traps.length) {
          out += "<div class='section-block'><h3 class='section-title'>دام‌های طراحان و اشتباهات رایج</h3><div class='tip-box'>" +
            d.traps.map(function(t) {
              return "<div class='tip-row prose'><strong>دام: </strong>" + t.trapHtml + "<div style='color:#065f46;margin-top:4px;'><strong>راه‌حل صحیح: </strong>" + t.correctionHtml + "</div></div>";
            }).join("") + "</div></div>";
        }
        if (d.boardEquationsHtml.length) {
          out += "<div class='section-block'><h3 class='section-title'>فرمول‌های محوری کل فصل</h3>" + d.boardEquationsHtml.join("") + "</div>";
        }
        if (d.keyTakeawaysHtml.length) {
          out += "<div class='section-block'><h3 class='section-title'>جمع‌بندی استاد</h3><ul>" +
            d.keyTakeawaysHtml.map(function(k) { return "<li class='prose'>" + k + "</li>"; }).join("") + "</ul></div>";
        }
        body.innerHTML = out || "<p style='color:#64748b;'>موردی ثبت نشده است.</p>";
        return;
      }

      if (state.activeTab === "practice") {
        var deck = DATA.studyDeck;
        body.innerHTML = "";
        if (deck.quiz.length) {
          var qWrap = document.createElement("div");
          qWrap.className = "section-block";
          qWrap.innerHTML = "<h3 class='section-title'>آزمونک تعاملی فصل (" + deck.quiz.length + " تست)</h3>";
          deck.quiz.forEach(function(q, qIdx) {
            var card = document.createElement("div");
            card.className = "quiz-card";
            var picked = state.quizAnswers[qIdx];
            var answered = picked !== undefined;
            card.innerHTML = "<div class='prose' style='font-weight:600;font-size:15px;'>" + (qIdx + 1) + ". " + q.questionHtml + "</div>";
            var optsDiv = document.createElement("div");
            optsDiv.className = "quiz-opts";
            q.optionsHtml.forEach(function(optHtml, oIdx) {
              var btn = document.createElement("button");
              btn.type = "button";
              var cls = "quiz-opt";
              if (answered) {
                if (oIdx === q.correctIndex) cls += " correct";
                else if (oIdx === picked) cls += " wrong";
              }
              btn.className = cls;
              btn.innerHTML = "<strong>" + (PERSIAN_LETTERS[oIdx] || (oIdx + 1)) + ")</strong><div class='prose'>" + optHtml + "</div>";
              btn.onclick = function() {
                state.quizAnswers[qIdx] = oIdx;
                renderDeck();
              };
              optsDiv.appendChild(btn);
            });
            card.appendChild(optsDiv);
            if (answered) {
              var fb = document.createElement("div");
              fb.className = "quiz-feedback prose";
              fb.innerHTML =
                "<div style='font-weight:700;margin-bottom:6px;color:" + (picked === q.correctIndex ? "#047857" : "#b91c1c") + ";'>" +
                (picked === q.correctIndex ? "پاسخ صحیح است" : ("پاسخ نادرست — گزینه " + (PERSIAN_LETTERS[q.correctIndex] || (q.correctIndex + 1)) + " صحیح است")) +
                "</div>" + q.explanationHtml;
              card.appendChild(fb);
            }
            qWrap.appendChild(card);
          });
          body.appendChild(qWrap);
        }

        if (deck.practice.length) {
          var pWrap = document.createElement("div");
          pWrap.className = "section-block";
          pWrap.innerHTML = "<h3 class='section-title'>تمرین‌های پیشنهادی استاد (" + deck.practice.length + " تمرین)</h3>";
          deck.practice.forEach(function(item, pIdx) {
            var pCard = document.createElement("div");
            pCard.className = "quiz-card";
            pCard.innerHTML = "<div class='prose' style='font-weight:600;'>تمرین " + (pIdx + 1) + ". " + item.problemHtml + "</div>";
            var toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "btn-outline";
            toggleBtn.style.marginTop = "10px";
            var shown = Boolean(state.revealedPractice[pIdx]);
            toggleBtn.textContent = shown ? "پنهان کردن راهنما و پاسخ" : "مشاهده راهنما و پاسخ نهایی";
            toggleBtn.onclick = function() {
              state.revealedPractice[pIdx] = !state.revealedPractice[pIdx];
              renderDeck();
            };
            pCard.appendChild(toggleBtn);
            if (shown) {
              var rev = document.createElement("div");
              rev.className = "practice-reveal prose";
              rev.innerHTML =
                (item.hintHtml ? "<div style='margin-bottom:8px;'><strong>راهنمای شروع: </strong>" + item.hintHtml + "</div>" : "") +
                "<div style='color:#065f46;'><strong>پاسخ نهایی: </strong>" + item.finalAnswerHtml + "</div>";
              pCard.appendChild(rev);
            }
            pWrap.appendChild(pCard);
          });
          body.appendChild(pWrap);
        }
      }
    }

    function selectPart(idx, autoPlay) {
      if (idx < 0 || idx >= DATA.chapters.length) return;
      audio.pause();
      state.partIdx = idx;
      state.segIdx = 0;
      seekBar.value = 0;
      curTimeEl.textContent = "00:00";
      var ch = DATA.chapters[idx];
      durTimeEl.textContent = formatSec(ch.durationSec || 0);
      var url = getPartAudioUrl(idx);
      if (url) {
        audio.src = url;
        audio.load();
        audio.playbackRate = state.rate;
        if (autoPlay) {
          audio.play().catch(function() {});
        }
      } else {
        audio.removeAttribute("src");
      }
      renderHeaderAndParts();
      renderPlayerState();
      renderBoard();
      renderDeck();
    }

    function jumpToSegment(segIdx) {
      state.segIdx = segIdx;
      var ch = getActiveChapter();
      var win = (ch.timings || []).find(function(w) { return w.index === segIdx; });
      var url = getPartAudioUrl(state.partIdx);
      if (win && url) {
        if (!audio.src || audio.src !== url) {
          audio.src = url;
          audio.load();
        }
        audio.currentTime = win.start;
        audio.playbackRate = state.rate;
        audio.play().catch(function() {});
      }
      renderPlayerState();
      renderBoard();
      if (state.activeTab === "transcript") renderDeck();
    }

    playBtn.onclick = function() {
      var url = getPartAudioUrl(state.partIdx);
      if (!url) return;
      if (audio.paused) {
        if (!audio.src || audio.src !== url) {
          audio.src = url;
          audio.load();
        }
        audio.playbackRate = state.rate;
        audio.play().catch(function() {});
      } else {
        audio.pause();
      }
    };

    rateBtn.onclick = function() {
      state.rate = state.rate === 1 ? 1.2 : state.rate === 1.2 ? 1.4 : state.rate === 1.4 ? 0.85 : 1;
      rateBtn.textContent = state.rate + "x";
      audio.playbackRate = state.rate;
    };

    dlWavBtn.onclick = function() {
      var url = getPartAudioUrl(state.partIdx);
      if (!url) return;
      var a = document.createElement("a");
      a.href = url;
      a.download = "part-" + (state.partIdx + 1) + ".wav";
      a.click();
    };

    seekBar.oninput = function() {
      audio.currentTime = Number(seekBar.value);
    };

    audio.ontimeupdate = function() {
      var t = audio.currentTime || 0;
      seekBar.value = t;
      curTimeEl.textContent = formatSec(t);
      var ch = getActiveChapter();
      var timings = ch.timings || [];
      for (var i = 0; i < timings.length; i++) {
        if (t >= timings[i].start && t < timings[i].end) {
          if (timings[i].index !== state.segIdx) {
            state.segIdx = timings[i].index;
            renderPlayerState();
            renderBoard();
            if (state.activeTab === "transcript") renderDeck();
          }
          break;
        }
      }
    };

    audio.onloadedmetadata = function() {
      var d = audio.duration || 0;
      seekBar.max = d || 100;
      durTimeEl.textContent = formatSec(d);
    };

    audio.onplay = renderPlayerState;
    audio.onpause = renderPlayerState;
    audio.onended = function() {
      renderPlayerState();
      if (state.partIdx + 1 < DATA.chapters.length) {
        selectPart(state.partIdx + 1, true);
      }
    };

    document.getElementById("prevBoardBtn").onclick = function() {
      var ch = getActiveChapter();
      var entries = ch.boardEntries || [];
      var pos = -1;
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].segIdx <= state.segIdx) pos = i;
      }
      if (pos > 0) jumpToSegment(entries[pos - 1].segIdx);
    };

    document.getElementById("nextBoardBtn").onclick = function() {
      var ch = getActiveChapter();
      var entries = ch.boardEntries || [];
      var pos = -1;
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].segIdx <= state.segIdx) pos = i;
      }
      if (pos >= 0 && pos < entries.length - 1) jumpToSegment(entries[pos + 1].segIdx);
    };

    document.getElementById("toggleAllBoardBtn").onclick = function() {
      state.showAllBoard = !state.showAllBoard;
      renderBoard();
    };

    document.querySelectorAll(".tab-btn").forEach(function(btn) {
      btn.onclick = function() {
        state.activeTab = btn.dataset.tab;
        renderDeck();
      };
    });

    selectPart(0, false);
  })();
  </script>
</body>
</html>`;
}
