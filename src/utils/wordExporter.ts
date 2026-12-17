import { FullResearchPaperData } from "../types/study";

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toPersianDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/**
 * Converts academic Markdown into clean Word-compatible RTL HTML paragraphs, headings, and lists.
 */
function markdownToWordHtml(md: string): string {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;

  const formatInline = (line: string) => {
    let s = escapeHtml(line);
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    s = s.replace(
      /\$\$([^$]+)\$\$/g,
      '<span dir="ltr" style="font-family:Cambria Math,Times New Roman,serif;background:#F8FAFC;padding:2px 6px;">$1</span>'
    );
    s = s.replace(
      /\$([^$]+)\$/g,
      '<span dir="ltr" style="font-family:Cambria Math,Times New Roman,serif;">$1</span>'
    );
    return s;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }

    if (line.startsWith("### ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(
        `<h4 style="font-size:13pt;color:#0F4C81;margin:14pt 0 6pt;font-weight:bold;">${formatInline(
          line.slice(4)
        )}</h4>`
      );
      continue;
    }
    if (line.startsWith("## ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(
        `<h3 style="font-size:14pt;color:#0F4C81;margin:16pt 0 8pt;font-weight:bold;">${formatInline(
          line.slice(3)
        )}</h3>`
      );
      continue;
    }
    if (/^[-*•]\s+/.test(line) || /^\d+[.)]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul style="margin:6pt 18pt 10pt 0;padding-right:14pt;">');
        inList = true;
      }
      const cleaned = line.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "");
      out.push(
        `<li style="margin-bottom:5pt;line-height:1.95;text-align:justify;">${formatInline(
          cleaned
        )}</li>`
      );
      continue;
    }

    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    out.push(
      `<p style="margin:0 0 10pt;text-align:justify;line-height:2.05;font-size:12pt;">${formatInline(
        line
      )}</p>`
    );
  }

  if (inList) out.push("</ul>");
  return out.join("\n");
}

const PAPER_TYPE_FA: Record<FullResearchPaperData["paperType"], string> = {
  term_paper: "تحقیق جامع دانشگاهی",
  academic_article: "مقاله علمی-پژوهشی",
  proposal: "پروپوزال پژوهشی",
  case_study: "گزارش تحلیلی و مطالعه موردی",
};

/**
 * Exports a clean, brand-free, editable Persian RTL Microsoft Word (.doc) file with official university cover page,
 * table of contents, list of figures & tables, bilingual abstracts, embedded scientific figures, charts,
 * structured tables, and formatted academic references.
 */
export function exportResearchPaperToWord(paper: FullResearchPaperData): void {
  const tocRows = paper.chapters
    .map(
      (ch) => `
      <tr>
        <td style="padding:6pt 8pt;border-bottom:1px dotted #CBD5E1;font-weight:bold;color:#0F4C81;width:18%;">فصل ${toPersianDigits(
          ch.chapterNumber
        )}</td>
        <td style="padding:6pt 8pt;border-bottom:1px dotted #CBD5E1;">${escapeHtml(
          ch.title
        )}</td>
      </tr>`
    )
    .join("");

  const allFiguresList = paper.chapters.flatMap((ch) =>
    (ch.figures || [])
      .filter((f) => Boolean(f.imageUrl))
      .map((f, fIdx) => ({
        label: `شکل ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
          fIdx + 1
        )}`,
        caption: f.caption,
      }))
  );

  const allTablesList = paper.chapters.flatMap((ch) =>
    (ch.tables || []).map((t, tIdx) => ({
      label: `جدول ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
        tIdx + 1
      )}`,
      caption: t.caption,
    }))
  );

  const listOfFiguresHtml =
    allFiguresList.length > 0
      ? `
      <h3 style="font-size:13pt;color:#0F4C81;margin:16pt 0 8pt;border-bottom:1pt solid #E2E8F0;padding-bottom:4pt;">فهرست شکل‌ها و تصاویر</h3>
      <table style="width:100%;border-collapse:collapse;font-size:10.5pt;margin-bottom:14pt;">
        <tbody>
          ${allFiguresList
            .map(
              (f) => `
            <tr>
              <td style="padding:4pt 6pt;border-bottom:1px dotted #CBD5E1;font-weight:bold;color:#0F4C81;width:18%;">${f.label}</td>
              <td style="padding:4pt 6pt;border-bottom:1px dotted #CBD5E1;">${escapeHtml(
                f.caption
              )}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>`
      : "";

  const listOfTablesHtml =
    allTablesList.length > 0
      ? `
      <h3 style="font-size:13pt;color:#0F4C81;margin:14pt 0 8pt;border-bottom:1pt solid #E2E8F0;padding-bottom:4pt;">فهرست جدول‌ها</h3>
      <table style="width:100%;border-collapse:collapse;font-size:10.5pt;margin-bottom:14pt;">
        <tbody>
          ${allTablesList
            .map(
              (t) => `
            <tr>
              <td style="padding:4pt 6pt;border-bottom:1px dotted #CBD5E1;font-weight:bold;color:#0F4C81;width:18%;">${t.label}</td>
              <td style="padding:4pt 6pt;border-bottom:1px dotted #CBD5E1;">${escapeHtml(
                t.caption
              )}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>`
      : "";

  const chaptersHtml = paper.chapters
    .map((ch) => {
      const figuresHtml = (ch.figures || [])
        .filter((fig) => Boolean(fig.imageUrl))
        .map(
          (fig, fIdx) => `
        <div style="margin:16pt auto;text-align:center;page-break-inside:avoid;border:1px solid #E2E8F0;padding:12pt;background:#FFFFFF;">
          <img src="${fig.imageUrl}" alt="${escapeHtml(
            fig.caption
          )}" style="max-width:420pt;max-height:260pt;width:auto;height:auto;border:1px solid #CBD5E1;" />
          <p style="font-size:10.5pt;font-weight:bold;color:#0F4C81;margin:8pt 0 3pt;">
            شکل ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
            fIdx + 1
          )}: ${escapeHtml(fig.caption)}
          </p>
          ${
            fig.explanation
              ? `<p style="font-size:10pt;color:#475569;margin:0;line-height:1.75;text-align:justify;">${escapeHtml(
                  fig.explanation
                )}</p>`
              : ""
          }
        </div>`
        )
        .join("");

      const chartHtml =
        ch.chartData && ch.chartData.items?.length > 0
          ? (() => {
              const maxVal = Math.max(
                1,
                ...ch.chartData.items.map((it) => Math.abs(Number(it.value) || 0))
              );
              return `
          <div style="margin:14pt 0;padding:12pt;border:1px solid #CBD5E1;background:#F8FAFC;page-break-inside:avoid;">
            <p style="font-size:11pt;font-weight:bold;color:#0F4C81;margin:0 0 8pt;">
              نمودار تحلیلی فصل ${toPersianDigits(ch.chapterNumber)}: ${escapeHtml(
                ch.chartData.title
              )}${ch.chartData.unit ? ` (${escapeHtml(ch.chartData.unit)})` : ""}
            </p>
            <table style="width:100%;border-collapse:collapse;font-size:10pt;">
              <tbody>
                ${ch.chartData.items
                  .map((it) => {
                    const pct = Math.max(
                      6,
                      Math.round(((Number(it.value) || 0) / maxVal) * 100)
                    );
                    return `
                  <tr>
                    <td style="padding:4pt 6pt;width:30%;font-weight:bold;color:#1E293B;">${escapeHtml(
                      it.label
                    )}</td>
                    <td style="padding:4pt 6pt;width:52%;">
                      <div style="background:#E2E8F0;height:10pt;width:100%;">
                        <div style="background:#0F4C81;height:10pt;width:${pct}%;"></div>
                      </div>
                    </td>
                    <td style="padding:4pt 6pt;width:18%;text-align:left;font-weight:bold;color:#0F4C81;">${escapeHtml(
                      it.displayValue || toPersianDigits(it.value)
                    )}</td>
                  </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`;
            })()
          : "";

      const tablesHtml = (ch.tables || [])
        .map(
          (tbl, tIdx) => `
        <div style="margin:14pt 0;page-break-inside:avoid;">
          <p style="font-size:11pt;font-weight:bold;color:#0F4C81;margin-bottom:6pt;">
            جدول ${toPersianDigits(ch.chapterNumber)}-${toPersianDigits(
            tIdx + 1
          )}: ${escapeHtml(tbl.caption)}
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:10.5pt;border:1px solid #94A3B8;">
            <thead>
              <tr style="background:#EFF6FF;">
                ${(tbl.headers || [])
                  .map(
                    (h) =>
                      `<th style="border:1px solid #94A3B8;padding:6pt 8pt;text-align:right;color:#0F4C81;font-weight:bold;">${escapeHtml(
                        h
                      )}</th>`
                  )
                  .join("")}
              </tr>
            </thead>
            <tbody>
              ${(tbl.rows || [])
                .map(
                  (row, rIdx) => `
                <tr style="background:${rIdx % 2 === 1 ? "#F8FAFC" : "#FFFFFF"};">
                  ${row
                    .map(
                      (cell) =>
                        `<td style="border:1px solid #CBD5E1;padding:6pt 8pt;text-align:right;line-height:1.75;">${escapeHtml(
                          cell
                        )}</td>`
                    )
                    .join("")}
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
        )
        .join("");

      const formulaHtml = ch.keyFormulaLatex
        ? `<div dir="ltr" style="margin:12pt 0;padding:10pt 14pt;background:#F8FAFC;border:1px solid #CBD5E1;text-align:center;font-family:Cambria Math,Times New Roman,serif;font-size:12pt;">${escapeHtml(
            ch.keyFormulaLatex
          )}</div>`
        : "";

      const insightHtml = ch.analyticalInsight
        ? `<div style="margin:12pt 0;padding:10pt 14pt;background:#F8FAFC;border-right:3pt solid #0F4C81;border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;border-left:1px solid #E2E8F0;">
             <p style="margin:0 0 4pt;font-weight:bold;color:#0F4C81;font-size:11pt;">تحلیل و دستاورد کلیدی فصل:</p>
             <p style="margin:0;font-size:11pt;line-height:1.95;text-align:justify;">${escapeHtml(
               ch.analyticalInsight
             )}</p>
           </div>`
        : "";

      const conclusionHtml = ch.chapterConclusion
        ? `<p style="margin:10pt 0 0;font-size:11.5pt;line-height:2.0;text-align:justify;"><strong>جمع‌بندی فصل ${toPersianDigits(
            ch.chapterNumber
          )}:</strong> ${escapeHtml(ch.chapterConclusion)}</p>`
        : "";

      return `
      <div style="page-break-before:always;margin-top:8pt;">
        <p style="font-size:11pt;font-weight:bold;color:#64748B;margin:0 0 2pt;">فصل ${toPersianDigits(
          ch.chapterNumber
        )}</p>
        <h2 style="font-size:16pt;color:#0F4C81;border-bottom:1.5pt solid #0F4C81;padding-bottom:6pt;margin:0 0 14pt;">
          ${escapeHtml(ch.title)}
        </h2>
        ${markdownToWordHtml(ch.bodyMarkdown)}
        ${figuresHtml}
        ${chartHtml}
        ${formulaHtml}
        ${tablesHtml}
        ${insightHtml}
        ${conclusionHtml}
      </div>`;
    })
    .join("");

  const referencesHtml = (paper.references || [])
    .map(
      (ref) => `
      <p style="margin:0 0 8pt;font-size:10.5pt;line-height:1.85;text-align:left;" dir="auto">
        <strong>${escapeHtml(ref.citationKey || `[${ref.id}]`)}</strong> ${escapeHtml(
        ref.formattedCitation
      )}
      </p>`
    )
    .join("");

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(paper.persianTitle)}</title>
  <style>
    @page { size: A4; margin: 2.5cm 2.5cm 2.5cm 2.5cm; }
    body {
      font-family: "B Nazanin", "Vazirmatn", "Tahoma", sans-serif;
      direction: rtl;
      color: #0F172A;
      font-size: 12pt;
    }
  </style>
</head>
<body>
  <!-- Official Formal University Cover Page (Zero Platform Branding) -->
  <div style="text-align:center;padding:34pt 22pt;border:2pt double #0F4C81;">
    <p style="font-size:16pt;font-weight:bold;color:#0F4C81;margin:0 0 22pt;">به نام خداوند جان و خرد</p>
    ${
      paper.universityName
        ? `<p style="font-size:15pt;font-weight:bold;margin:0 0 6pt;">${escapeHtml(
            paper.universityName
          )}</p>`
        : ""
    }
    ${
      paper.facultyName
        ? `<p style="font-size:12.5pt;color:#475569;margin:0 0 22pt;">${escapeHtml(
            paper.facultyName
          )}</p>`
        : ""
    }
    <p style="font-size:11.5pt;color:#0F4C81;font-weight:bold;margin:18pt 0 12pt;">${
      PAPER_TYPE_FA[paper.paperType]
    } — مقطع ${escapeHtml(paper.academicLevel)}</p>
    <h1 style="font-size:21pt;color:#0F172A;margin:14pt 0 12pt;line-height:1.65;">${escapeHtml(
      paper.persianTitle
    )}</h1>
    ${
      paper.englishTitle
        ? `<p dir="ltr" style="font-family:Times New Roman,serif;font-size:13pt;color:#334155;margin:0 0 34pt;">${escapeHtml(
            paper.englishTitle
          )}</p>`
        : ""
    }

    <table style="width:82%;margin:28pt auto 16pt;border-collapse:collapse;font-size:12pt;text-align:right;">
      ${
        paper.courseName
          ? `<tr><td style="padding:7pt;font-weight:bold;color:#475569;width:36%;">نام درس:</td><td style="padding:7pt;font-weight:bold;">${escapeHtml(
              paper.courseName
            )}</td></tr>`
          : ""
      }
      ${
        paper.professorName
          ? `<tr><td style="padding:7pt;font-weight:bold;color:#475569;">استاد راهنما / درس:</td><td style="padding:7pt;font-weight:bold;">${escapeHtml(
              paper.professorName
            )}</td></tr>`
          : ""
      }
      ${
        paper.studentName
          ? `<tr><td style="padding:7pt;font-weight:bold;color:#475569;">پژوهشگر / دانشجو:</td><td style="padding:7pt;font-weight:bold;">${escapeHtml(
              paper.studentName
            )}${
              paper.studentId
                ? ` (شماره دانشجویی: ${escapeHtml(paper.studentId)})`
                : ""
            }</td></tr>`
          : ""
      }
      <tr><td style="padding:7pt;font-weight:bold;color:#475569;">شیوه استناددهی:</td><td style="padding:7pt;">${escapeHtml(
        paper.citationStyle
      )}</td></tr>
      ${
        paper.academicTerm
          ? `<tr><td style="padding:7pt;font-weight:bold;color:#475569;">نیمسال تحصیلی:</td><td style="padding:7pt;">${escapeHtml(
              paper.academicTerm
            )}</td></tr>`
          : ""
      }
    </table>
  </div>

  <!-- Table of Contents, Lists of Figures/Tables & Abstracts -->
  <div style="page-break-before:always;">
    <h2 style="font-size:15pt;color:#0F4C81;border-bottom:1pt solid #CBD5E1;padding-bottom:6pt;margin:0 0 12pt;">فهرست مطالب</h2>
    <table style="width:100%;border-collapse:collapse;font-size:11.5pt;margin-bottom:16pt;">
      <tbody>${tocRows}</tbody>
    </table>
    ${listOfFiguresHtml}
    ${listOfTablesHtml}

    <h2 style="font-size:15pt;color:#0F4C81;border-bottom:1pt solid #CBD5E1;padding-bottom:6pt;margin:20pt 0 10pt;">چکیده</h2>
    <p style="text-align:justify;line-height:2.05;font-size:12pt;">${escapeHtml(
      paper.persianAbstract
    )}</p>
    ${
      paper.persianKeywords?.length
        ? `<p style="font-size:11pt;margin-top:8pt;"><strong>کلیدواژه‌ها:</strong> ${escapeHtml(
            paper.persianKeywords.join("، ")
          )}</p>`
        : ""
    }

    ${
      paper.englishAbstract
        ? `
      <div dir="ltr" style="margin-top:20pt;font-family:Times New Roman,serif;">
        <h2 style="font-size:14pt;color:#0F4C81;border-bottom:1pt solid #CBD5E1;padding-bottom:5pt;margin:0 0 8pt;">Abstract</h2>
        <p style="text-align:justify;line-height:1.75;font-size:11pt;">${escapeHtml(
          paper.englishAbstract
        )}</p>
        ${
          paper.englishKeywords?.length
            ? `<p style="font-size:10.5pt;margin-top:6pt;"><strong>Keywords:</strong> ${escapeHtml(
                paper.englishKeywords.join(", ")
              )}</p>`
            : ""
        }
      </div>`
        : ""
    }
  </div>

  ${chaptersHtml}

  ${
    paper.overallConclusion
      ? `
    <div style="page-break-before:always;">
      <h2 style="font-size:16pt;color:#0F4C81;border-bottom:1.5pt solid #0F4C81;padding-bottom:6pt;margin:0 0 12pt;">جمع‌بندی نهایی و پیشنهادها</h2>
      ${markdownToWordHtml(paper.overallConclusion)}
      ${
        paper.futureRecommendations?.length
          ? `<h3 style="font-size:13pt;color:#0F4C81;margin:14pt 0 6pt;">پیشنهادها برای پژوهش‌های آتی</h3>
             <ul style="margin:6pt 18pt 10pt 0;">
               ${paper.futureRecommendations
                 .map(
                   (r) =>
                     `<li style="margin-bottom:5pt;line-height:1.95;text-align:justify;">${escapeHtml(
                       r
                     )}</li>`
                 )
                 .join("")}
             </ul>`
          : ""
      }
    </div>`
      : ""
  }

  <div style="page-break-before:always;">
    <h2 style="font-size:16pt;color:#0F4C81;border-bottom:1.5pt solid #0F4C81;padding-bottom:6pt;margin:0 0 12pt;">فهرست منابع و مآخذ (${escapeHtml(
      paper.citationStyle
    )})</h2>
    ${referencesHtml}
  </div>
</body>
</html>`;

  const blob = new Blob(["\ufeff", html], {
    type: "application/msword;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const safeName = (paper.persianTitle || "research_paper")
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s_-]/g, "")
    .trim()
    .slice(0, 60)
    .replace(/\s+/g, "_");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName || "Research_Paper"}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
