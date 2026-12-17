import katex from "katex";
import { ResearchDeckData } from "../types/study";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLatexToMathMl(expr: string, displayMode: boolean): string {
  const cleaned = expr
    .trim()
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/^\$|\$$/g, "")
    .trim();
  if (!cleaned) return "";
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      output: "mathml",
      throwOnError: false,
      strict: false,
    });
  } catch {
    return `<code>${escapeHtml(cleaned)}</code>`;
  }
}

function renderInlineTextWithMath(text: string): string {
  if (!text) return "";
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith("$$") && part.endsWith("$$")) {
        return `<span dir="ltr" class="math-block">${renderLatexToMathMl(part, true)}</span>`;
      }
      if (part.startsWith("$") && part.endsWith("$")) {
        return `<span dir="ltr" class="math-inline">${renderLatexToMathMl(part, false)}</span>`;
      }
      return escapeHtml(part);
    })
    .join("");
}

export function downloadOfflineSlideDeckHtml(deck: ResearchDeckData): void {
  const slidesHtml = deck.slides
    .map((slide, idx) => {
      const isTitle = slide.layout === "title" || idx === 0;
      const isConclusion =
        slide.layout === "conclusion" || idx === deck.slides.length - 1;
      const formulaHtml = slide.formulaLatex?.trim()
        ? `<div class="formula-box" dir="ltr">${renderLatexToMathMl(
            slide.formulaLatex,
            true
          )}</div>`
        : "";
      const calloutHtml = slide.visualCallout?.trim()
        ? `<div class="callout">${renderInlineTextWithMath(
            slide.visualCallout
          )}</div>`
        : "";
      const bulletsHtml =
        slide.bullets && slide.bullets.length > 0
          ? `<ul class="bullets ${
              slide.layout === "two_column" || slide.layout === "comparison"
                ? "two-col"
                : ""
            }">${slide.bullets
              .map((b) => `<li>${renderInlineTextWithMath(b)}</li>`)
              .join("")}</ul>`
          : "";

      return `<section class="slide ${isTitle ? "slide-title" : ""} ${
        isConclusion ? "slide-conclusion" : ""
      }" data-index="${idx}" data-notes="${escapeHtml(
        slide.speakerNotes || ""
      )}">
        <div class="slide-header">
          <span class="badge">${escapeHtml(deck.courseName || "دانش‌یار")}</span>
          <span class="slide-num">${idx + 1} / ${deck.slides.length}</span>
        </div>
        <div class="slide-body">
          <h1>${renderInlineTextWithMath(slide.title)}</h1>
          ${
            slide.subtitle
              ? `<p class="subtitle">${renderInlineTextWithMath(
                  slide.subtitle
                )}</p>`
              : ""
          }
          ${formulaHtml}
          ${bulletsHtml}
          ${calloutHtml}
        </div>
        <div class="slide-footer">
          <span>${escapeHtml(deck.title)}</span>
          <span>دانش‌یار · ارائه دانشگاهی</span>
        </div>
      </section>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(deck.title)} — اسلاید ارائه دانش‌یار</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; height: 100%; width: 100%;
      background: #0b1324; color: #0f172a;
      font-family: "Vazirmatn", "Segoe UI", Tahoma, sans-serif;
      overflow: hidden;
    }
    .deck-shell {
      height: 100vh; display: flex; flex-direction: column;
      align-items: center; justify-content: center; padding: 18px 18px 74px;
    }
    .stage {
      width: min(1160px, 96vw);
      aspect-ratio: 16 / 9;
      max-height: calc(100vh - 104px);
      background: #ffffff;
      border-radius: 18px;
      box-shadow: 0 24px 70px rgba(0,0,0,0.45);
      overflow: hidden;
      position: relative;
    }
    .slide {
      display: none; height: 100%; width: 100%;
      padding: 34px 48px 26px;
      flex-direction: column; justify-content: space-between;
      background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    }
    .slide.active { display: flex; }
    .slide.slide-title {
      background: linear-gradient(135deg, #0F4C81 0%, #0b2d52 100%);
      color: #ffffff;
    }
    .slide.slide-title .badge { background: rgba(255,255,255,0.16); color: #e0f2fe; }
    .slide.slide-title .slide-num, .slide.slide-title .slide-footer { color: #cbd5e1; border-color: rgba(255,255,255,0.15); }
    .slide.slide-title h1 { color: #ffffff; font-size: clamp(26px, 3.4vw, 44px); text-align: center; }
    .slide.slide-title .subtitle { color: #bae6fd; text-align: center; font-size: clamp(15px, 1.6vw, 22px); }
    .slide.slide-title .bullets { color: #e2e8f0; max-width: 780px; margin: 16px auto 0; }
    .slide.slide-conclusion {
      background: linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%);
    }
    .slide-header {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 13px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;
    }
    .badge {
      background: #e0f2fe; color: #0F4C81; padding: 4px 12px;
      border-radius: 999px; font-weight: 700; font-size: 12px;
    }
    .slide-num { color: #64748b; font-weight: 700; font-variant-numeric: tabular-nums; }
    .slide-body {
      flex: 1; display: flex; flex-direction: column; justify-content: center;
      gap: 14px; padding: 14px 0; overflow-y: auto;
    }
    h1 {
      margin: 0; font-size: clamp(22px, 2.5vw, 34px);
      color: #0F4C81; line-height: 1.4;
    }
    .subtitle { margin: 0; font-size: clamp(14px, 1.35vw, 18px); color: #475569; }
    .formula-box {
      background: #0f172a; color: #fde68a; border-radius: 12px;
      padding: 14px 20px; text-align: center; font-size: clamp(16px, 1.7vw, 24px);
      overflow-x: auto;
    }
    .bullets {
      margin: 0; padding: 0 24px 0 0; display: grid; gap: 11px;
      font-size: clamp(14px, 1.45vw, 20px); line-height: 1.7;
    }
    .bullets.two-col { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 28px; }
    .callout {
      background: #eff6ff; border-right: 4px solid #0F4C81; color: #1e3a8a;
      padding: 12px 16px; border-radius: 10px; font-size: clamp(13px, 1.25vw, 16px); font-weight: 600;
    }
    .slide.slide-title .callout {
      background: rgba(255,255,255,0.12); border-right-color: #38bdf8; color: #f8fafc;
    }
    .slide-footer {
      display: flex; justify-content: space-between; font-size: 12px; color: #64748b;
      padding-top: 10px; border-top: 1px solid #e2e8f0;
    }
    .controls {
      position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 10px;
      background: rgba(15, 23, 42, 0.92); color: #f8fafc;
      padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.12);
      z-index: 30;
    }
    .controls button {
      background: #1e293b; color: #f8fafc; border: 1px solid #334155;
      padding: 7px 14px; border-radius: 999px; font-family: inherit;
      font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .controls button:hover { background: #0F4C81; border-color: #38bdf8; }
    .progress-bar {
      position: fixed; top: 0; right: 0; height: 4px; background: #38bdf8;
      transition: width 0.25s ease; z-index: 40;
    }
    .notes-drawer {
      position: fixed; bottom: 68px; left: 50%; transform: translateX(-50%);
      width: min(860px, 92vw); max-height: 28vh; overflow-y: auto;
      background: rgba(15, 23, 42, 0.96); color: #e2e8f0;
      border: 1px solid #334155; border-radius: 14px; padding: 14px 18px;
      font-size: 13px; line-height: 1.8; display: none; z-index: 25;
    }
    .notes-drawer.open { display: block; }
    .math-inline { display: inline-block; margin: 0 3px; }
  </style>
</head>
<body>
  <div class="progress-bar" id="progressBar"></div>
  <div class="deck-shell">
    <div class="stage" id="stage">
      ${slidesHtml}
    </div>
  </div>
  <div class="notes-drawer" id="notesDrawer"></div>
  <div class="controls">
    <button type="button" id="prevBtn">اسلاید قبلی</button>
    <span id="counter" style="font-size:12px;font-weight:700;min-width:60px;text-align:center;"></span>
    <button type="button" id="nextBtn">اسلاید بعدی</button>
    <button type="button" id="notesBtn">متن ارائه</button>
    <button type="button" id="fsBtn">تمام‌صفحه</button>
  </div>
  <script>
    (function(){
      var slides = Array.from(document.querySelectorAll('.slide'));
      var idx = 0;
      var counter = document.getElementById('counter');
      var progress = document.getElementById('progressBar');
      var notesDrawer = document.getElementById('notesDrawer');
      function render() {
        slides.forEach(function(s, i){ s.classList.toggle('active', i === idx); });
        counter.textContent = (idx + 1) + ' از ' + slides.length;
        progress.style.width = (((idx + 1) / slides.length) * 100) + '%';
        var notes = slides[idx] ? slides[idx].getAttribute('data-notes') : '';
        notesDrawer.textContent = 'متن گفتار اسلاید ' + (idx + 1) + ': ' + (notes || '—');
      }
      function next() { if (idx < slides.length - 1) { idx++; render(); } }
      function prev() { if (idx > 0) { idx--; render(); } }
      document.getElementById('nextBtn').onclick = next;
      document.getElementById('prevBtn').onclick = prev;
      document.getElementById('notesBtn').onclick = function(){ notesDrawer.classList.toggle('open'); };
      document.getElementById('fsBtn').onclick = function(){
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(function(){});
        else document.exitFullscreen().catch(function(){});
      };
      document.addEventListener('keydown', function(e){
        if (e.key === 'ArrowLeft' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
        if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); prev(); }
        if (e.key.toLowerCase() === 'n') { notesDrawer.classList.toggle('open'); }
      });
      render();
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = (deck.title || "danesh-yar-slides")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, "_")
    .slice(0, 56);
  a.href = url;
  a.download = `${safeName}-اسلاید-ارائه.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
