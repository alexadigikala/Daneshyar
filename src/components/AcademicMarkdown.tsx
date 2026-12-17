import { memo, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS: [typeof rehypeKatex, { strict: boolean; throwOnError: boolean }][] = [
  [rehypeKatex, { strict: false, throwOnError: false }],
];
type MarkdownChildProps = { children?: React.ReactNode };
const INLINE_COMPONENTS = {
  p: ({ children }: MarkdownChildProps) => <>{" "}{children}</>,
  div: ({ children }: MarkdownChildProps) => <span>{children}</span>,
  ol: ({ children }: MarkdownChildProps) => <span>{children}</span>,
  ul: ({ children }: MarkdownChildProps) => <span>{children}</span>,
  li: ({ children }: MarkdownChildProps) => <span> • {children} </span>,
  blockquote: ({ children }: MarkdownChildProps) => <span>{children}</span>,
  pre: ({ children }: MarkdownChildProps) => <code className="font-mono text-[0.9em]">{children}</code>,
  h1: ({ children }: MarkdownChildProps) => <strong className="font-bold">{children} </strong>,
  h2: ({ children }: MarkdownChildProps) => <strong className="font-bold">{children} </strong>,
  h3: ({ children }: MarkdownChildProps) => <strong className="font-semibold">{children} </strong>,
  h4: ({ children }: MarkdownChildProps) => <strong className="font-semibold">{children} </strong>,
  h5: ({ children }: MarkdownChildProps) => <strong className="font-semibold">{children} </strong>,
  h6: ({ children }: MarkdownChildProps) => <strong className="font-semibold">{children} </strong>,
  hr: () => <> — </>,
};

interface AcademicMarkdownProps {
  content: string;
  className?: string;
  displayMath?: boolean;
  inline?: boolean;
}

// Persian/Arabic letters & punctuation EXCLUDING digits (۰-۹, ٠-٩) so pure numeric formulas like "۴ \times 10^{-5}" stay math
const PERSIAN_LETTER = /[\u0600-\u065F\u066A-\u06EF\u06FA-\u06FF]/;

const LATEX_CMD_LIST =
  "frac|dfrac|tfrac|cfrac|sqrt|vec|overrightarrow|overleftarrow|hat|bar|overline|underline|tilde|dot|ddot|int|iint|iiint|oint|sum|prod|coprod|lim|limsup|liminf|partial|nabla|infty|alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|zeta|eta|theta|Theta|iota|kappa|lambda|Lambda|mu|nu|xi|Xi|pi|Pi|rho|sigma|Sigma|tau|upsilon|phi|Phi|varphi|chi|psi|Psi|omega|Omega|cdot|times|div|pm|mp|ast|star|circ|bullet|approx|equiv|cong|sim|simeq|propto|neq|ne|le|ge|leq|geq|ll|gg|implies|impliedby|iff|Rightarrow|Leftarrow|Leftrightarrow|rightarrow|leftarrow|leftrightarrow|rightleftharpoons|mapsto|to|in|notin|subset|subseteq|supset|supseteq|cup|cap|setminus|emptyset|forall|exists|neg|land|lor|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|lg|exp|det|dim|ker|max|min|sup|inf|arg|left|right|text|mathrm|mathbf|mathit|mathsf|mathcal|mathbb|binom|choose|begin|end|angle|measuredangle|triangle|perp|parallel|degree|hbar|ell|ce|tg|ctg|cosec|arctg|sh|ch";

const LATEX_CMD_RE = new RegExp(`\\\\(?:${LATEX_CMD_LIST})\\b`);

const BARE_LATEX_HINT = new RegExp(
  `\\\\(?:${LATEX_CMD_LIST})\\b|[A-Za-z0-9۰-۹_)\\]}]\\s*\\^\\{|[A-Za-z0-9۰-۹_)\\]}]_\\{`
);

// Matches an inline bare LaTeX expression (including leading coefficients/variables like "1\hat{i}", "۴ \times 10^{-5}", "m \frac{dv}{dt}")
const INLINE_BARE_LATEX_RE = new RegExp(
  `(?:(?:[+\\-]?\\s*(?:[0-9۰-۹]+(?:\\.[0-9۰-۹]+)?|[A-Za-z][A-Za-z0-9_]*|\\([A-Za-z0-9_+\\-*/^., ]+\\))\\s*(?:[=+\\-*/]\\s*)?){1,3})?\\\\(?:${LATEX_CMD_LIST})(?:\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}|\\([^()]*\\)|\\[[^\\[\\]]*\\]|_[A-Za-z0-9۰-۹]+|_\\{[^{}]*\\}|\\^[A-Za-z0-9۰-۹]+|\\^\\{[^{}]*\\}|\\s*[=+\\-*/<>^_,\\\\|\\[\\](){}'0-9۰-۹A-Za-z])*`,
  "g"
);

/**
 * Recovers LaTeX commands damaged when an LLM emits single backslashes in JSON
 * (e.g. "\frac" -> "\x0crac", "\theta" -> "\x09heta", "\beta" -> "\x08eta", "\neq" -> "\neq").
 */
export function recoverJsonEscapedLatex(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\u000c/g, "\\f")
    .replace(/\u0008/g, "\\b")
    .replace(
      /\u0009(?=(?:ext|heta|au|imes|an|anh|o\b|riangle|tilde|frac|dfrac|tfrac|op|iny|extbf|extit|extrm|extsf|exttt|extnormal))/gi,
      "\\t"
    )
    .replace(/\u000d(?=(?:ight|ho\b|m\b|angle|ceil|floor|e\b|ef\b|oot))/gi, "\\r")
    // Recover single-backslash JSON \n-prefixed LaTeX commands (\neq, \nabla, \notin, \neg, \natural, \nleq, etc.)
    .replace(
      /\n(?=(?:eq\b|abla\b|otin\b|eg\b|atural\b|leq\b|geq\b|less\b|gtr\b|subseteq\b|supseteq\b|cong\b|parallel\b|approx\b|equiv\b|sim\b|mid\b|vdash\b))/g,
      "\\n"
    )
    // Recover \nu / \ne / \not / \ni when a real newline splits an inline $...$ formula
    .replace(/(\$[^$\n]*)\n(?=(?:u|e|ot|i)\b[^$\n]*\$)/g, "$1\\n")
    // Convert stray literal "\\n" outside LaTeX commands into actual newlines
    .replace(/\\n(?=\s|[\u0600-\u06FF]|[-*•\d۰-۹]|$)/g, "\n");
}

function convertSimpleCe(inner: string): string {
  return inner
    .trim()
    .replace(/<=>/g, " \\rightleftharpoons ")
    .replace(/->/g, " \\rightarrow ")
    .replace(/<-/g, " \\leftarrow ")
    .replace(/([A-Za-z)])(\d+)/g, "$1_{$2}")
    .replace(/([A-Za-z})\d])(\d*[+-])(?=\s|$|\+)/g, "$1^{$2}")
    .replace(/\b([A-Z][a-z]?)\b/g, "\\mathrm{$1}");
}

function sanitizeKatexInner(expr: string): string {
  let out = expr.trim();
  // KaTeX supports aligned/gathered/cases, not top-level align/equation/gather
  out = out
    .replace(/\\begin\{align\*?\}/g, "\\begin{aligned}")
    .replace(/\\end\{align\*?\}/g, "\\end{aligned}")
    .replace(/\\begin\{gather\*?\}/g, "\\begin{gathered}")
    .replace(/\\end\{gather\*?\}/g, "\\end{gathered}")
    .replace(/\\begin\{equation\*?\}/g, "")
    .replace(/\\end\{equation\*?\}/g, "")
    .replace(/\\begin\{eqnarray\*?\}/g, "\\begin{aligned}")
    .replace(/\\end\{eqnarray\*?\}/g, "\\end{aligned}")
    // Normalize non-standard KaTeX commands that otherwise render as red errors
    .replace(/\\degree\b/g, "^\\circ")
    .replace(/\\tg\b/g, "\\tan")
    .replace(/\\ctg\b/g, "\\cot")
    .replace(/\\cosec\b/g, "\\csc")
    .replace(/\\arctg\b/g, "\\arctan")
    .replace(/\\sh\b/g, "\\sinh")
    .replace(/\\ch\b/g, "\\cosh")
    .replace(/\\ce\{([^{}]+)\}/g, (_m, chem: string) => convertSimpleCe(chem))
    // Guarantee vector arrows always render ABOVE letters, never underneath
    .replace(/\\underrightarrow\{([^{}]+)\}/g, "\\overrightarrow{$1}")
    .replace(/\\underleftarrow\{([^{}]+)\}/g, "\\overleftarrow{$1}")
    .replace(/([A-Za-z])\u20D7/g, "\\vec{$1}")
    .replace(/([A-Za-z]{2,})\u20D7/g, "\\overrightarrow{$1}")
    // Convert Persian/Arabic digits inside math formulas to standard Latin digits for clean KaTeX layout
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return out.trim();
}

/**
 * If an inline formula puts Persian prose inside \text{...} (either at edges or top-level middle),
 * move the Persian words outside $...$ so RTL rendering stays native and KaTeX never garbles Persian.
 */
function splitTopLevelPersianText(latex: string): string {
  if (!PERSIAN_LETTER.test(latex)) {
    return `$${latex}$`;
  }
  // Do not split inside matrix/cases/aligned environments
  if (/\\begin\{/.test(latex)) {
    return `$${latex}$`;
  }

  const segments: Array<{ kind: "math" | "text"; value: string }> = [];
  let buf = "";
  let depth = 0;
  let i = 0;

  while (i < latex.length) {
    if (depth === 0 && latex[i] === "\\") {
      const m = latex
        .slice(i)
        .match(/^\\(?:text|mathrm|mathbf)\{([^{}]*)\}/);
      if (m && PERSIAN_LETTER.test(m[1])) {
        const mathPart = buf.replace(/(?:\\[,;:!]|\\quad|\\qquad|\s)+$/, "").trim();
        if (mathPart) segments.push({ kind: "math", value: mathPart });
        buf = "";
        segments.push({ kind: "text", value: m[1].trim() });
        i += m[0].length;
        // Skip trailing TeX spacing commands right after the extracted Persian text
        const spaceTail = latex.slice(i).match(/^(?:\\[,;:!]|\\quad|\\qquad|\s)+/);
        if (spaceTail) i += spaceTail[0].length;
        continue;
      }
    }
    const ch = latex[i];
    if (ch === "\\" && i + 1 < latex.length) {
      buf += ch + latex[i + 1];
      i += 2;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && depth > 0) depth--;
    buf += ch;
    i++;
  }

  const tail = buf.replace(/^(?:\\[,;:!]|\\quad|\\qquad|\s)+/, "").trim();
  if (tail) segments.push({ kind: "math", value: tail });

  if (segments.length === 0) return "";

  return segments
    .map((seg) => (seg.kind === "math" ? `$${seg.value}$` : seg.value))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isPureMathCandidate(inner: string): boolean {
  const s = inner.trim();
  if (!s) return false;
  const hasLatexOrOps = LATEX_CMD_RE.test(s) || /[=^_{}]/.test(s);
  if (PERSIAN_LETTER.test(s) && !hasLatexOrOps) return false;
  // Reject currency-only spans like "$10 تا $20"
  if (/^\d+(?:[.,]\d+)?\s+[\u0600-\u065F\u066A-\u06EF\u06FA-\u06FF]/.test(s)) {
    return false;
  }
  return true;
}

function formatBlockOrInline(
  cleaned: string,
  inline: boolean
): string {
  if (!cleaned) return "";
  if (inline) {
    const singleLine = cleaned.replace(/\s*\n\s*/g, " ").trim();
    return `$${singleLine}$`;
  }
  return `\n\n$$\n${cleaned}\n$$\n\n`;
}

function normalizeMathSegment(
  raw: string,
  displayMath?: boolean,
  inline?: boolean
): string {
  let text = recoverJsonEscapedLatex(raw).trim();
  if (!text) return "";

  const forceInline = Boolean(inline);

  if (displayMath && !forceInline) {
    const hasDelim = text.includes("$") || /\\\[|\\\(/.test(text);
    if (!hasDelim && !PERSIAN_LETTER.test(text)) {
      return `\n\n$$\n${sanitizeKatexInner(text)}\n$$\n\n`;
    }
    if (!PERSIAN_LETTER.test(text)) {
      const stripped = text
        .replace(/^\$\$\s*|\s*\$\$$/g, "")
        .replace(/^\$\s*|\s*\$$/g, "")
        .replace(/^\\\[\s*|\s*\\\]$/g, "")
        .replace(/^\\\(\s*|\s*\\\)$/g, "");
      return `\n\n$$\n${sanitizeKatexInner(stripped)}\n$$\n\n`;
    }
  }

  // Use Unicode Private Use Area markers so placeholders can NEVER collide with regexes or Markdown syntax
  const placeholders: string[] = [];
  const hold = (value: string) => {
    const key = `\uE000${placeholders.length}\uE001`;
    placeholders.push(value);
    return key;
  };

  // 1. Convert \[ ... \] and \( ... \) delimiters
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => {
    const cleaned = sanitizeKatexInner(inner);
    if (!cleaned) return "";
    return hold(formatBlockOrInline(cleaned, forceInline));
  });
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => {
    const cleaned = sanitizeKatexInner(inner);
    if (!cleaned) return "";
    return hold(` ${splitTopLevelPersianText(cleaned)} `);
  });

  // 2. Protect ALREADY-DELIMITED block math $$ ... $$ FIRST (before touching bare \begin{...})
  text = text.replace(
    /\$\$([\s\S]*?)\$\$/g,
    (match: string, inner: string, offset: number, fullStr: string) => {
      const cleaned = sanitizeKatexInner(inner);
      if (!cleaned) return "";
      // Pure Persian prose accidentally wrapped in $$...$$ -> render as normal prose
      if (PERSIAN_LETTER.test(cleaned) && !LATEX_CMD_RE.test(cleaned) && !/[=^_{}]/.test(cleaned)) {
        return cleaned;
      }

      if (forceInline) {
        const singleLine = cleaned.replace(/\s*\n\s*/g, " ").trim();
        return hold(` ${splitTopLevelPersianText(singleLine)} `);
      }

      // Detect LLM accidentally using $$ ... $$ INLINE inside a sentence (e.g. "اگر $$ f(n) $$ رشد...")
      const isSingleLine = !cleaned.includes("\n") && !/\\begin\{/.test(cleaned);
      if (isSingleLine) {
        const lineStart = fullStr.lastIndexOf("\n", offset - 1) + 1;
        const lineEndRaw = fullStr.indexOf("\n", offset + match.length);
        const lineEnd = lineEndRaw === -1 ? fullStr.length : lineEndRaw;
        const before = fullStr.slice(lineStart, offset).trim();
        const after = fullStr.slice(offset + match.length, lineEnd).trim();
        const hasTextAfter =
          after.length > 0 && !/^[.،؛:؟!)\]}»]+$/.test(after);
        const hasMidSentenceBefore =
          before.length > 0 && !/[:؛؟!.=]$/.test(before);
        const isShortFormula =
          cleaned.length < 48 &&
          !/\\(?:int|iint|sum|prod|lim|dfrac)/.test(cleaned);

        if (hasTextAfter || (hasMidSentenceBefore && isShortFormula)) {
          const prevChar = offset > 0 ? fullStr[offset - 1] : "";
          const nextChar =
            offset + match.length < fullStr.length
              ? fullStr[offset + match.length]
              : "";
          const needLeading =
            prevChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(prevChar);
          const needTrailing =
            nextChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(nextChar);
          return hold(
            `${needLeading ? " " : ""}${splitTopLevelPersianText(cleaned)}${needTrailing ? " " : ""}`
          );
        }
      }

      return hold(`\n\n$$\n${cleaned}\n$$\n\n`);
    }
  );

  // 3a. Protect already-delimited single-dollar spans containing \begin{...}...\end{...}
  // (e.g. "$ A = \begin{pmatrix} 2 & 1 \\ 0 & 3 \end{pmatrix} $" — even with spaces or newlines!)
  text = text.replace(
    /(?<!\\)(?<!\$)\$(?!\$)([^$]*\\begin\{[^}]+\}[\s\S]*?\\end\{[^}]+\}[^$]*)(?<!\\)\$(?!\$)/g,
    (match: string, inner: string, offset: number, fullStr: string) => {
      const cleaned = sanitizeKatexInner(inner).replace(/\s*\n\s*/g, " ");
      if (!cleaned) return "";
      const prevChar = offset > 0 ? fullStr[offset - 1] : "";
      const nextChar =
        offset + match.length < fullStr.length
          ? fullStr[offset + match.length]
          : "";
      const needLeading =
        prevChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(prevChar);
      const needTrailing =
        nextChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(nextChar);
      return hold(
        `${needLeading ? " " : ""}$${cleaned}$${needTrailing ? " " : ""}`
      );
    }
  );

  // 3b. Clean and protect inline math $ ... $ spans using deterministic per-line scanner
  text = text
    .split("\n")
    .map((line) => {
      if (!line.includes("$")) return line;
      const positions: number[] = [];
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "\\") {
          i++;
          continue;
        }
        if (line[i] === "$" && line[i + 1] !== "$") {
          positions.push(i);
        }
      }
      if (positions.length === 0) return line;

      const replacements: Array<{ start: number; end: number; value: string }> = [];
      let p = 0;
      while (p < positions.length) {
        if (p + 1 >= positions.length) {
          // Unpaired stray "$" -> escape only if currency-like, otherwise drop ugly stray "$"
          const afterCh = line[positions[p] + 1] || "";
          const beforeCh = positions[p] > 0 ? line[positions[p] - 1] : "";
          const looksCurrency = /[0-9۰-۹]/.test(afterCh) || /[0-9۰-۹]/.test(beforeCh);
          replacements.push({
            start: positions[p],
            end: positions[p] + 1,
            value: looksCurrency ? "\\$" : "",
          });
          p++;
          continue;
        }
        const openIdx = positions[p];
        const closeIdx = positions[p + 1];
        const inner = line.slice(openIdx + 1, closeIdx);

        // Look ahead: if current pair isn't clean math, but next pair IS clean math,
        // then openIdx is a stray/currency "$" (e.g. "$10 و فرمول $a=b$")
        if (
          !isPureMathCandidate(inner) &&
          p + 2 < positions.length &&
          isPureMathCandidate(line.slice(positions[p + 1] + 1, positions[p + 2]))
        ) {
          const afterCh = line[openIdx + 1] || "";
          replacements.push({
            start: openIdx,
            end: openIdx + 1,
            value: /[0-9۰-۹]/.test(afterCh) ? "\\$" : "",
          });
          p++;
          continue;
        }

        if (!isPureMathCandidate(inner)) {
          const isCurrency = /^\s*\d+(?:[.,]\d+)?\s+[\u0600-\u065F\u066A-\u06EF\u06FA-\u06FF]/.test(
            inner
          );
          if (isCurrency) {
            replacements.push({ start: openIdx, end: openIdx + 1, value: "\\$" });
            replacements.push({ start: closeIdx, end: closeIdx + 1, value: "\\$" });
          } else {
            // Pure Persian phrase accidentally wrapped in $...$ -> strip ugly $ delimiters cleanly
            replacements.push({
              start: openIdx,
              end: closeIdx + 1,
              value: inner.trim(),
            });
          }
          p += 2;
          continue;
        }

        const cleaned = sanitizeKatexInner(inner);
        const purePersianTextMatch = cleaned.match(
          /^\\(?:text|mathrm|mathbf)\{([\u0600-\u06FF\s،:؛.؟!0-9۰-۹\-]+)\}$/
        );
        if (purePersianTextMatch) {
          replacements.push({
            start: openIdx,
            end: closeIdx + 1,
            value: purePersianTextMatch[1].trim(),
          });
          p += 2;
          continue;
        }

        const splitRendered = splitTopLevelPersianText(cleaned);
        if (!splitRendered) {
          replacements.push({
            start: openIdx,
            end: closeIdx + 1,
            value: "",
          });
          p += 2;
          continue;
        }

        const prevChar = openIdx > 0 ? line[openIdx - 1] : "";
        const nextChar = closeIdx + 1 < line.length ? line[closeIdx + 1] : "";
        const needLeading =
          prevChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(prevChar);
        const needTrailing =
          nextChar && /[\u0600-\u06FF0-9۰-۹A-Za-z\u200c]/.test(nextChar);
        const token = hold(
          `${needLeading ? " " : ""}${splitRendered}${needTrailing ? " " : ""}`
        );
        replacements.push({
          start: openIdx,
          end: closeIdx + 1,
          value: token,
        });
        p += 2;
      }

      let rebuilt = "";
      let cursor = 0;
      for (const r of replacements) {
        rebuilt += line.slice(cursor, r.start) + r.value;
        cursor = r.end;
      }
      rebuilt += line.slice(cursor);
      return rebuilt;
    })
    .join("\n");

  // 4. NOW wrap genuinely bare \begin{env}...\end{env} blocks (all delimited math is already protected!)
  text = text.replace(
    /(\\begin\{(?:align\*?|aligned|equation\*?|gather\*?|gathered|cases|matrix|pmatrix|bmatrix|vmatrix|array|split)\}[\s\S]*?\\end\{(?:align\*?|aligned|equation\*?|gather\*?|gathered|cases|matrix|pmatrix|bmatrix|vmatrix|array|split)\})/g,
    (_m, block: string) => {
      const cleaned = sanitizeKatexInner(block);
      return hold(formatBlockOrInline(cleaned, forceInline));
    }
  );

  // 5. Handle remaining plain text: wrap standalone bare LaTeX lines OR inline bare LaTeX fragments
  text = text
    .split("\n")
    .map((line) => {
      const lineTrim = line.trim();
      if (!lineTrim) return line;

      // Entire line is bare LaTeX without Persian letters (Persian digits ۰-۹ ARE allowed and converted to Latin)
      if (
        !lineTrim.includes("\uE000") &&
        !lineTrim.includes("$") &&
        !PERSIAN_LETTER.test(lineTrim) &&
        BARE_LATEX_HINT.test(lineTrim)
      ) {
        return formatBlockOrInline(sanitizeKatexInner(lineTrim), forceInline);
      }

      // Convert stray Unicode combining vector arrows (e.g. v⃗, F⃗) outside $...$ into proper LaTeX \vec
      let updated = line.replace(
        /([A-Za-z])\u20D7/g,
        (_m, letter: string) => hold(` $\\vec{${letter}}$ `)
      );

      // Mixed line: wrap bare inline \frac{...}{...}, 1\hat{i} + 3\hat{j}, ۴ \times 10^{-5}, m \frac{dv}{dt}
      updated = updated.replace(INLINE_BARE_LATEX_RE, (match) => {
        // Keep trailing sentence punctuation outside math
        const trailMatch = match.match(/([.,;:!?]+)$/);
        const core = trailMatch ? match.slice(0, -trailMatch[1].length) : match;
        const trail = trailMatch ? trailMatch[1] : "";
        const cleaned = sanitizeKatexInner(core);
        if (!cleaned) return match;
        return hold(` $${cleaned}$`) + trail + (trail ? "" : " ");
      });

      // Also catch bare ASCII equations with ^{...} or _{...} mixed in Persian prose
      updated = updated.replace(
        /(?<![$\\A-Za-z0-9_{\uE000])([A-Za-z0-9۰-۹]+(?:\^\{[^{}]+\}|_\{[^{}]+\})(?:\s*[=+\-*/^_]\s*[A-Za-z0-9۰-۹_^{}().]+)*)/g,
        (match) => hold(` $${sanitizeKatexInner(match)}$ `)
      );

      return updated;
    })
    .join("\n");

  // 6. Restore protected math spans (reverse order handles nested placeholders cleanly)
  for (let idx = placeholders.length - 1; idx >= 0; idx--) {
    text = text.replace(`\uE000${idx}\uE001`, () => placeholders[idx]);
  }

  // Tidy excessive blank lines and duplicate spaces
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  return text;
}

export function normalizeLatexMarkdown(
  raw: string,
  displayMath?: boolean,
  inline?: boolean
): string {
  if (!raw) return "";
  // Preserve fenced code blocks and inline code untouched
  const parts = raw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts
    .map((part, idx) =>
      idx % 2 === 1 ? part : normalizeMathSegment(part, displayMath, inline)
    )
    .join("");
}

export const AcademicMarkdown = memo(function AcademicMarkdown({
  content,
  className = "",
  displayMath = false,
  inline = false,
}: AcademicMarkdownProps) {
  const isInline = inline || /\binline\b/.test(className);
  const normalized = useMemo(
    () => normalizeLatexMarkdown(content, displayMath, isInline),
    [content, displayMath, isInline]
  );

  if (isInline) {
    // Pure LTR math/code/numeric options (e.g. "3, -1", "O(n^2)", "(n+1)/2") must stay LTR inside RTL containers
    const isPureLtr =
      !PERSIAN_LETTER.test(normalized) &&
      /[A-Za-z0-9()+\-*/^=<>[\]{},]/.test(normalized);

    return (
      <span
        dir={isPureLtr ? "ltr" : undefined}
        className={`academic-prose-inline ${isPureLtr ? "inline-block" : ""} ${className}`}
      >
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={REHYPE_PLUGINS}
          components={INLINE_COMPONENTS}
        >
          {normalized}
        </ReactMarkdown>
      </span>
    );
  }

  return (
    <div className={`academic-prose text-[15px] ${className}`}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
});
