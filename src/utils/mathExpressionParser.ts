export type MathFn = (x: number) => number;

interface Token {
  type: "num" | "id" | "op" | "lparen" | "rparen";
  value: string;
}

const MATH_FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
};

const MATH_CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

function tokenize(expr: string): Token[] {
  const raw: Token[] = [];
  let i = 0;
  const s = expr
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/π/g, "pi");

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotSeen = false;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === ".") {
          if (dotSeen) break;
          dotSeen = true;
        }
        numStr += s[i++];
      }
      if (numStr === ".") throw new Error("عدد نامعتبر");
      raw.push({ type: "num", value: numStr });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = "";
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        id += s[i++];
      }
      raw.push({ type: "id", value: id.toLowerCase() });
      continue;
    }
    if ("+-*/^".includes(ch)) {
      raw.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      raw.push({ type: "lparen", value: "(" });
      i++;
      continue;
    }
    if (ch === ")") {
      raw.push({ type: "rparen", value: ")" });
      i++;
      continue;
    }
    throw new Error(`کاراکتر ناشناخته: ${ch}`);
  }

  // Insert implicit multiplication (e.g., 2x -> 2*x, 3sin(x) -> 3*sin(x), (x+1)(x-1))
  const out: Token[] = [];
  for (let k = 0; k < raw.length; k++) {
    const cur = raw[k];
    const prev = out[out.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === "num" ||
        prev.type === "rparen" ||
        (prev.type === "id" && !MATH_FUNCS[prev.value]);
      const curStartsValue =
        cur.type === "id" || cur.type === "lparen" || cur.type === "num";
      if (prevIsValue && curStartsValue) {
        out.push({ type: "op", value: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

/**
 * Safe zero-eval recursive-descent parser for single-variable functions f(x).
 */
export function compileMathExpression(
  expr: string
): { fn: MathFn; error: null } | { fn: null; error: string } {
  const trimmed = expr.trim();
  if (!trimmed) {
    return { fn: null, error: "لطفاً ضابطه تابع را بر حسب x وارد کنید." };
  }

  try {
    const tokens = tokenize(trimmed);
    if (tokens.length === 0) {
      return { fn: null, error: "ضابطه تابع خالی است." };
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAddSub = (): MathFn => {
      let left = parseMulDiv();
      while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseMulDiv();
        const prevLeft = left;
        left =
          op === "+"
            ? (x) => prevLeft(x) + right(x)
            : (x) => prevLeft(x) - right(x);
      }
      return left;
    };

    const parseMulDiv = (): MathFn => {
      let left = parseUnary();
      while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parseUnary();
        const prevLeft = left;
        left =
          op === "*"
            ? (x) => prevLeft(x) * right(x)
            : (x) => prevLeft(x) / right(x);
      }
      return left;
    };

    const parseUnary = (): MathFn => {
      if (peek()?.type === "op" && peek().value === "-") {
        consume();
        const inner = parseUnary();
        return (x) => -inner(x);
      }
      if (peek()?.type === "op" && peek().value === "+") {
        consume();
        return parseUnary();
      }
      return parsePower();
    };

    const parsePower = (): MathFn => {
      const base = parsePrimary();
      if (peek()?.type === "op" && peek().value === "^") {
        consume();
        const exp = parseUnary();
        return (x) => Math.pow(base(x), exp(x));
      }
      return base;
    };

    const parsePrimary = (): MathFn => {
      const tok = peek();
      if (!tok) throw new Error("عبارت ناقص است.");

      if (tok.type === "num") {
        consume();
        const n = Number(tok.value);
        if (!Number.isFinite(n)) throw new Error("عدد نامعتبر است.");
        return () => n;
      }

      if (tok.type === "id") {
        consume();
        if (tok.value === "x") {
          return (x) => x;
        }
        if (tok.value in MATH_CONSTS) {
          const c = MATH_CONSTS[tok.value];
          return () => c;
        }
        if (tok.value in MATH_FUNCS) {
          const fnImpl = MATH_FUNCS[tok.value];
          if (peek()?.type !== "lparen") {
            throw new Error(`پس از تابع ${tok.value} باید پرانتز باز بیاید.`);
          }
          consume();
          const arg = parseAddSub();
          if (peek()?.type !== "rparen") {
            throw new Error("پرانتز بسته جا افتاده است.");
          }
          consume();
          return (x) => fnImpl(arg(x));
        }
        throw new Error(`تابع یا متغیر ناشناخته: ${tok.value}`);
      }

      if (tok.type === "lparen") {
        consume();
        const inner = parseAddSub();
        if (peek()?.type !== "rparen") {
          throw new Error("پرانتز بسته جا افتاده است.");
        }
        consume();
        return inner;
      }

      throw new Error(`خطای نحوی در عبارت (${tok.value})`);
    };

    const fn = parseAddSub();
    if (pos < tokens.length) {
      throw new Error(`عبارت اضافی در انتها (${tokens[pos].value})`);
    }
    return { fn, error: null };
  } catch (err) {
    return {
      fn: null,
      error: err instanceof Error ? err.message : "خطا در خواندن ضابطه تابع",
    };
  }
}

export function numericalDerivative(fn: MathFn, x: number): number {
  const h = 1e-4;
  const f1 = fn(x + h);
  const f2 = fn(x - h);
  if (!Number.isFinite(f1) || !Number.isFinite(f2)) return NaN;
  return (f1 - f2) / (2 * h);
}

export function simpsonIntegral(
  fn: MathFn,
  a: number,
  b: number,
  intervals = 160
): number {
  if (a === b) return 0;
  const n = intervals % 2 === 0 ? intervals : intervals + 1;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) continue;
    const coeff = i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4;
    sum += coeff * y;
  }
  return (sum * h) / 3;
}

export function secondDerivative(fn: MathFn, x: number): number {
  const h = 1e-3;
  const fp = fn(x + h);
  const f0 = fn(x);
  const fm = fn(x - h);
  if (!Number.isFinite(fp) || !Number.isFinite(f0) || !Number.isFinite(fm)) {
    return NaN;
  }
  return (fp - 2 * f0 + fm) / (h * h);
}

/**
 * Computes Taylor polynomial coefficients c_k = f^(k)(x0) / k! for k = 0..degree
 * using balanced finite differences (safe up to degree 7).
 */
export function taylorCoefficients(
  fn: MathFn,
  x0: number,
  degree: number
): number[] {
  const coeffs: number[] = [];
  const maxD = Math.max(0, Math.min(7, Math.floor(degree)));
  const hTable = [0, 1e-3, 3e-3, 1.5e-2, 4e-2, 8e-2, 0.14, 0.22];

  const factorial = (n: number) => {
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  };

  const binom = (n: number, k: number) =>
    factorial(n) / (factorial(k) * factorial(n - k));

  for (let k = 0; k <= maxD; k++) {
    if (k === 0) {
      coeffs.push(fn(x0));
      continue;
    }
    const h = hTable[k] ?? 0.2;
    let sum = 0;
    let valid = true;
    for (let j = 0; j <= k; j++) {
      const sign = j % 2 === 0 ? 1 : -1;
      const val = fn(x0 + (k / 2 - j) * h);
      if (!Number.isFinite(val)) {
        valid = false;
        break;
      }
      sum += sign * binom(k, j) * val;
    }
    if (!valid) {
      coeffs.push(0);
    } else {
      const deriv = sum / Math.pow(h, k);
      coeffs.push(deriv / factorial(k));
    }
  }
  return coeffs;
}

/**
 * Finds approximate real roots of fn(x) = 0 on [xMin, xMax] via bracketing + bisection.
 */
export function findRoots(
  fn: MathFn,
  xMin: number,
  xMax: number,
  samples = 240
): number[] {
  const roots: number[] = [];
  const dx = (xMax - xMin) / samples;
  let prevX = xMin;
  let prevY = fn(prevX);

  for (let i = 1; i <= samples; i++) {
    const curX = xMin + i * dx;
    const curY = fn(curX);
    if (Number.isFinite(prevY) && Number.isFinite(curY)) {
      if (Math.abs(curY) < 1e-6) {
        roots.push(curX);
      } else if (prevY * curY < 0 && Math.abs(curY - prevY) < 25) {
        // Bisection refinement
        let lo = prevX;
        let hi = curX;
        let yLo = prevY;
        for (let iter = 0; iter < 24; iter++) {
          const mid = 0.5 * (lo + hi);
          const yMid = fn(mid);
          if (!Number.isFinite(yMid)) break;
          if (yLo * yMid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            yLo = yMid;
          }
        }
        const root = 0.5 * (lo + hi);
        if (Math.abs(fn(root)) < 0.05) {
          roots.push(root);
        }
      }
    }
    prevX = curX;
    prevY = curY;
  }

  // Deduplicate close roots
  const deduped: number[] = [];
  for (const r of roots) {
    if (!deduped.some((existing) => Math.abs(existing - r) < 0.05)) {
      deduped.push(r);
    }
  }
  return deduped.slice(0, 12);
}

export type MathFnXY = (x: number, y: number) => number;

/**
 * Safe zero-eval recursive-descent parser for 2-variable expressions F(x, y),
 * used for first-order ODE slope fields y' = F(x, y).
 */
export function compileMathExpressionXY(
  expr: string
): { fn: MathFnXY; error: null } | { fn: null; error: string } {
  const trimmed = expr.trim();
  if (!trimmed) {
    return { fn: null, error: "لطفاً معادله y' = F(x, y) را وارد کنید." };
  }

  try {
    const tokens = tokenize(trimmed);
    if (tokens.length === 0) {
      return { fn: null, error: "عبارت خالی است." };
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAddSub = (): MathFnXY => {
      let left = parseMulDiv();
      while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseMulDiv();
        const prevLeft = left;
        left =
          op === "+"
            ? (x, y) => prevLeft(x, y) + right(x, y)
            : (x, y) => prevLeft(x, y) - right(x, y);
      }
      return left;
    };

    const parseMulDiv = (): MathFnXY => {
      let left = parseUnary();
      while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parseUnary();
        const prevLeft = left;
        left =
          op === "*"
            ? (x, y) => prevLeft(x, y) * right(x, y)
            : (x, y) => prevLeft(x, y) / right(x, y);
      }
      return left;
    };

    const parseUnary = (): MathFnXY => {
      if (peek()?.type === "op" && peek().value === "-") {
        consume();
        const inner = parseUnary();
        return (x, y) => -inner(x, y);
      }
      if (peek()?.type === "op" && peek().value === "+") {
        consume();
        return parseUnary();
      }
      return parsePower();
    };

    const parsePower = (): MathFnXY => {
      const base = parsePrimary();
      if (peek()?.type === "op" && peek().value === "^") {
        consume();
        const exp = parseUnary();
        return (x, y) => Math.pow(base(x, y), exp(x, y));
      }
      return base;
    };

    const parsePrimary = (): MathFnXY => {
      const tok = peek();
      if (!tok) throw new Error("عبارت ناقص است.");

      if (tok.type === "num") {
        consume();
        const n = Number(tok.value);
        if (!Number.isFinite(n)) throw new Error("عدد نامعتبر است.");
        return () => n;
      }

      if (tok.type === "id") {
        consume();
        if (tok.value === "x") return (x) => x;
        if (tok.value === "y") return (_x, y) => y;
        if (tok.value in MATH_CONSTS) {
          const c = MATH_CONSTS[tok.value];
          return () => c;
        }
        if (tok.value in MATH_FUNCS) {
          const fnImpl = MATH_FUNCS[tok.value];
          if (peek()?.type !== "lparen") {
            throw new Error(`پس از تابع ${tok.value} باید پرانتز باز بیاید.`);
          }
          consume();
          const arg = parseAddSub();
          if (peek()?.type !== "rparen") {
            throw new Error("پرانتز بسته جا افتاده است.");
          }
          consume();
          return (x, y) => fnImpl(arg(x, y));
        }
        throw new Error(`تابع یا متغیر ناشناخته: ${tok.value}`);
      }

      if (tok.type === "lparen") {
        consume();
        const inner = parseAddSub();
        if (peek()?.type !== "rparen") {
          throw new Error("پرانتز بسته جا افتاده است.");
        }
        consume();
        return inner;
      }

      throw new Error(`خطای نحوی در عبارت (${tok.value})`);
    };

    const fn = parseAddSub();
    if (pos < tokens.length) {
      throw new Error(`عبارت اضافی در انتها (${tokens[pos].value})`);
    }
    return { fn, error: null };
  } catch (err) {
    return {
      fn: null,
      error: err instanceof Error ? err.message : "خطا در خواندن معادله دیفرانسیل",
    };
  }
}
