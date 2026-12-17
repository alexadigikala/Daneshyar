import { useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import {
  compileMathExpression,
  findRoots,
  numericalDerivative,
  secondDerivative,
  simpsonIntegral,
  taylorCoefficients,
} from "../../utils/mathExpressionParser";
import {
  downloadCsvFile,
  fmt,
  LabActionFooter,
  LabModuleProps,
  LabSliderRow,
} from "./labShared";

type RiemannMode = "none" | "left" | "mid" | "right" | "trapezoid";

const CALC_PRESETS = [
  { label: "موج + خطی", f: "sin(x) + 0.25*x", g: "0.5*cos(x)" },
  { label: "چندجمله‌ای درجه ۳", f: "0.25*x^3 - 1.5*x", g: "0.5*x - 0.5" },
  { label: "گاوسی نوسانی", f: "2.2*exp(-0.18*x^2)*cos(1.6*x)", g: "0.4*x" },
  { label: "لگاریتمی", f: "ln(x^2 + 1) - 1.2", g: "0.2*x^2 - 1" },
  { label: "تابع گویا", f: "3 / (1 + 0.5*x^2) - 0.5", g: "sin(x)" },
];

export function AdvancedCalculusLab({ onLaunchModule }: LabModuleProps) {
  const [exprF, setExprF] = useState("sin(x) + 0.25*x");
  const [exprG, setExprG] = useState("0.5*cos(x)");
  const [showG, setShowG] = useState(false);

  const [x0, setX0] = useState(1.0);
  const [intA, setIntA] = useState(-2.0);
  const [intB, setIntB] = useState(2.5);
  const [zoomRange, setZoomRange] = useState(5);

  const [showTangent, setShowTangent] = useState(true);
  const [showFirstDeriv, setShowFirstDeriv] = useState(true);
  const [showSecondDeriv, setShowSecondDeriv] = useState(false);
  const [showTaylor, setShowTaylor] = useState(true);
  const [taylorDegree, setTaylorDegree] = useState(3);
  const [riemannMode, setRiemannMode] = useState<RiemannMode>("mid");
  const [riemannN, setRiemannN] = useState(12);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const isDraggingRef = useRef(false);

  const compiledF = useMemo(() => compileMathExpression(exprF), [exprF]);
  const compiledG = useMemo(() => compileMathExpression(exprG), [exprG]);

  const xMin = -zoomRange;
  const xMax = zoomRange;
  const yMin = -zoomRange * 0.75;
  const yMax = zoomRange * 0.75;

  const svgW = 640;
  const svgH = 380;
  const pad = 42;
  const plotW = svgW - pad * 2;
  const plotH = svgH - pad * 2;

  const toSx = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSy = (y: number) =>
    pad + plotH - ((y - yMin) / (yMax - yMin)) * plotH;
  const fromSx = (sx: number) => xMin + ((sx - pad) / plotW) * (xMax - xMin);

  const analysis = useMemo(() => {
    if (!compiledF.fn) return null;
    const f = compiledF.fn;
    const g = showG && compiledG.fn ? compiledG.fn : null;

    const fx0 = f(x0);
    const dfx0 = numericalDerivative(f, x0);
    const d2fx0 = secondDerivative(f, x0);
    const tCoeffs = taylorCoefficients(f, x0, taylorDegree);
    const evalTaylor = (x: number) => {
      const dx = x - x0;
      let acc = 0;
      let pow = 1;
      for (let k = 0; k < tCoeffs.length; k++) {
        acc += tCoeffs[k] * pow;
        pow *= dx;
      }
      return acc;
    };

    const a = Math.min(intA, intB);
    const b = Math.max(intA, intB);

    const exactIntegral = g
      ? simpsonIntegral((x) => f(x) - g(x), a, b, 180)
      : simpsonIntegral(f, a, b, 180);

    const arcLength = simpsonIntegral(
      (x) => {
        const d = numericalDerivative(f, x);
        return Number.isFinite(d) ? Math.sqrt(1 + d * d) : 0;
      },
      a,
      b,
      140
    );

    const volumeRev =
      Math.PI *
      simpsonIntegral(
        (x) => {
          const y = f(x);
          return Number.isFinite(y) ? y * y : 0;
        },
        a,
        b,
        140
      );

    // Riemann sum calculation & rectangles
    const rects: Array<{
      x1: number;
      x2: number;
      y1: number;
      y2: number;
      isTrap?: boolean;
    }> = [];
    let riemannSum = 0;
    if (riemannMode !== "none" && b > a) {
      const dx = (b - a) / riemannN;
      for (let i = 0; i < riemannN; i++) {
        const xl = a + i * dx;
        const xr = xl + dx;
        const xm = 0.5 * (xl + xr);
        if (riemannMode === "trapezoid") {
          const yl = f(xl);
          const yr = f(xr);
          if (Number.isFinite(yl) && Number.isFinite(yr)) {
            riemannSum += 0.5 * (yl + yr) * dx;
            rects.push({ x1: xl, x2: xr, y1: yl, y2: yr, isTrap: true });
          }
        } else {
          const sampleX =
            riemannMode === "left" ? xl : riemannMode === "right" ? xr : xm;
          const ys = f(sampleX);
          if (Number.isFinite(ys)) {
            riemannSum += ys * dx;
            rects.push({ x1: xl, x2: xr, y1: ys, y2: ys });
          }
        }
      }
    }

    const buildPath = (fn: (x: number) => number, steps = 260) => {
      const segs: string[] = [];
      let inSeg = false;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * (xMax - xMin);
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > yMax * 3.5) {
          inSeg = false;
          continue;
        }
        const sx = toSx(x);
        const sy = toSy(y);
        segs.push(`${inSeg ? "L" : "M"} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
        inSeg = true;
      }
      return segs.join(" ");
    };

    const fPath = buildPath(f);
    const gPath = g ? buildPath(g) : "";
    const dfPath = showFirstDeriv
      ? buildPath((x) => numericalDerivative(f, x), 200)
      : "";
    const d2fPath = showSecondDeriv
      ? buildPath((x) => secondDerivative(f, x), 180)
      : "";
    const taylorPath = showTaylor ? buildPath(evalTaylor, 200) : "";

    // Shaded area polygon
    let areaPath = "";
    if (b > a) {
      const nPts = 80;
      const topPts: string[] = [];
      const botPts: string[] = [];
      for (let i = 0; i <= nPts; i++) {
        const x = a + (i / nPts) * (b - a);
        const yf = Math.max(yMin * 1.5, Math.min(yMax * 1.5, f(x)));
        const yg = g
          ? Math.max(yMin * 1.5, Math.min(yMax * 1.5, g(x)))
          : 0;
        if (Number.isFinite(yf) && Number.isFinite(yg)) {
          topPts.push(`${toSx(x).toFixed(1)},${toSy(yf).toFixed(1)}`);
          botPts.unshift(`${toSx(x).toFixed(1)},${toSy(yg).toFixed(1)}`);
        }
      }
      if (topPts.length > 1) {
        areaPath = `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
      }
    }

    const roots = findRoots(f, xMin, xMax, 240);
    const intersections = g
      ? findRoots((x) => f(x) - g(x), xMin, xMax, 240)
      : [];

    // Taylor LaTeX representation
    const taylorTerms: string[] = [];
    tCoeffs.forEach((c, k) => {
      if (!Number.isFinite(c) || Math.abs(c) < 1e-3) return;
      const sign = c >= 0 ? (taylorTerms.length ? " + " : "") : taylorTerms.length ? " - " : "-";
      const absC = Math.abs(c).toFixed(2);
      const xShift =
        Math.abs(x0) < 1e-2
          ? "x"
          : `(x ${x0 > 0 ? "-" : "+"} ${Math.abs(x0).toFixed(1)})`;
      if (k === 0) taylorTerms.push(`${sign}${absC}`);
      else if (k === 1) taylorTerms.push(`${sign}${absC}${xShift}`);
      else taylorTerms.push(`${sign}${absC}${xShift}^{${k}}`);
    });

    return {
      fx0,
      dfx0,
      d2fx0,
      tCoeffs,
      exactIntegral,
      arcLength,
      volumeRev,
      rects,
      riemannSum,
      riemannError: Math.abs(exactIntegral - riemannSum),
      fPath,
      gPath,
      dfPath,
      d2fPath,
      taylorPath,
      areaPath,
      roots,
      intersections,
      a,
      b,
      taylorLatex: taylorTerms.length ? taylorTerms.join("") : "0",
      f,
      evalTaylor,
    };
  }, [
    compiledF.fn,
    compiledG.fn,
    showG,
    x0,
    intA,
    intB,
    zoomRange,
    showFirstDeriv,
    showSecondDeriv,
    showTaylor,
    taylorDegree,
    riemannMode,
    riemannN,
  ]);

  const updateX0FromClient = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * svgW;
    const rawX = fromSx(sx);
    const clamped = Math.max(xMin + 0.1, Math.min(xMax - 0.1, rawX));
    setX0(Math.round(clamped * 20) / 20);
  };

  const handleExportCsv = () => {
    if (!analysis) return;
    const rows: Array<Array<string | number>> = [];
    for (let i = 0; i <= 80; i++) {
      const x = xMin + (i / 80) * (xMax - xMin);
      rows.push([
        fmt(x, 3),
        fmt(analysis.f(x), 4),
        fmt(numericalDerivative(analysis.f, x), 4),
        fmt(secondDerivative(analysis.f, x), 4),
        fmt(analysis.evalTaylor(x), 4),
      ]);
    }
    downloadCsvFile(
      "danesh-yar-calculus-analysis.csv",
      ["x", "f(x)", "f'(x)", "f''(x)", `T_${taylorDegree}(x)`],
      rows
    );
  };

  const concavityText = useMemo(() => {
    if (!analysis || !Number.isFinite(analysis.d2fx0)) return "نامشخص";
    if (Math.abs(analysis.d2fx0) < 0.08) return "نزدیک به نقطه عطف";
    return analysis.d2fx0 > 0 ? "تقعر رو به بالا (محدب)" : "تقعر رو به پایین (مقعر)";
  }, [analysis]);

  const ticksX = useMemo(() => {
    const step = zoomRange <= 5 ? 1 : 2;
    const out: number[] = [];
    for (let v = Math.ceil(xMin / step) * step; v <= xMax; v += step) {
      out.push(v);
    }
    return out;
  }, [xMin, xMax, zoomRange]);

  const ticksY = useMemo(() => {
    const step = zoomRange <= 5 ? 1 : 2;
    const out: number[] = [];
    for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) {
      out.push(v);
    }
    return out;
  }, [yMin, yMax, zoomRange]);

  const equationsMarkdown = useMemo(() => {
    if (!analysis) return "";
    const tangentEq = Number.isFinite(analysis.dfx0)
      ? `y = ${fmt(analysis.fx0, 2)} ${analysis.dfx0 >= 0 ? "+" : "-"} ${fmt(Math.abs(analysis.dfx0), 2)}(x ${x0 >= 0 ? "-" : "+"} ${fmt(Math.abs(x0), 2)})`
      : "\\text{undefined}";
    return `$$T_{${taylorDegree}}(x) \\approx ${analysis.taylorLatex}$$\n\n$$\\text{مماس در } x_0=${fmt(x0, 2)}: \\; ${tangentEq} \\qquad | \\qquad \\int_{${fmt(analysis.a, 1)}}^{${fmt(analysis.b, 1)}} ${showG && compiledG.fn ? "[f(x)-g(x)]" : "f(x)"}\\,dx = ${fmt(analysis.exactIntegral, 3)}$$`;
  }, [analysis, taylorDegree, x0, showG, compiledG.fn]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Interactive Plot Canvas */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                صفحه مختصات تحلیلی حساب دیفرانسیل و انتگرال
              </h3>
              <p className="text-xs text-slate-500">
                روی نمودار کلیک کنید یا بکشید تا نقطه تحلیل{" "}
                <span className="font-mono" dir="ltr">x₀</span> جابه‌جا شود
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setExprF("sin(x) + 0.25*x");
                  setX0(1.0);
                  setIntA(-2);
                  setIntB(2.5);
                  setTaylorDegree(3);
                  setRiemannMode("mid");
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی</span>
              </button>
            </div>
          </div>

          <div
            className="rounded-xl overflow-hidden bg-[#0B192C] border border-slate-800 select-none touch-none"
            dir="ltr"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto block cursor-crosshair"
              onPointerDown={(e) => {
                isDraggingRef.current = true;
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                updateX0FromClient(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!isDraggingRef.current) return;
                updateX0FromClient(e.clientX);
              }}
              onPointerUp={() => {
                isDraggingRef.current = false;
              }}
            >
              <defs>
                <clipPath id="calcPlotClip">
                  <rect x={pad} y={pad} width={plotW} height={plotH} />
                </clipPath>
              </defs>

              {/* Grid */}
              {ticksX.map((tx) => (
                <g key={`gx-${tx}`}>
                  <line
                    x1={toSx(tx)}
                    y1={pad}
                    x2={toSx(tx)}
                    y2={pad + plotH}
                    stroke={tx === 0 ? "#64748B" : "#1E293B"}
                    strokeWidth={tx === 0 ? 1.5 : 1}
                  />
                  <text
                    x={toSx(tx)}
                    y={pad + plotH + 16}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {tx}
                  </text>
                </g>
              ))}
              {ticksY.map((ty) => (
                <g key={`gy-${ty}`}>
                  <line
                    x1={pad}
                    y1={toSy(ty)}
                    x2={pad + plotW}
                    y2={toSy(ty)}
                    stroke={ty === 0 ? "#64748B" : "#1E293B"}
                    strokeWidth={ty === 0 ? 1.5 : 1}
                  />
                  <text
                    x={pad - 8}
                    y={toSy(ty) + 3}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {ty}
                  </text>
                </g>
              ))}

              {/* Clipped Plot Area */}
              <g clipPath="url(#calcPlotClip)">
                {/* Integral Shaded Region */}
                {analysis?.areaPath && (
                  <path
                    d={analysis.areaPath}
                    fill="rgba(56, 189, 248, 0.16)"
                    stroke="none"
                  />
                )}

                {/* Riemann Rectangles / Trapezoids */}
                {analysis &&
                  riemannMode !== "none" &&
                  analysis.rects.map((r, idx) => {
                    const x1s = toSx(r.x1);
                    const x2s = toSx(r.x2);
                    const y0s = toSy(0);
                    if (r.isTrap) {
                      const pts = `${x1s},${y0s} ${x1s},${toSy(r.y1)} ${x2s},${toSy(r.y2)} ${x2s},${y0s}`;
                      return (
                        <polygon
                          key={idx}
                          points={pts}
                          fill="rgba(16, 185, 129, 0.2)"
                          stroke="#34D399"
                          strokeWidth="1"
                        />
                      );
                    }
                    const ys = toSy(r.y1);
                    const top = Math.min(ys, y0s);
                    const h = Math.abs(y0s - ys);
                    return (
                      <rect
                        key={idx}
                        x={x1s}
                        y={top}
                        width={Math.max(1, x2s - x1s)}
                        height={h}
                        fill="rgba(16, 185, 129, 0.2)"
                        stroke="#34D399"
                        strokeWidth="1"
                      />
                    );
                  })}

                {/* Integral vertical bounds */}
                {analysis && (
                  <>
                    <line
                      x1={toSx(analysis.a)}
                      y1={pad}
                      x2={toSx(analysis.a)}
                      y2={pad + plotH}
                      stroke="#38BDF8"
                      strokeDasharray="4 4"
                      strokeOpacity="0.6"
                    />
                    <line
                      x1={toSx(analysis.b)}
                      y1={pad}
                      x2={toSx(analysis.b)}
                      y2={pad + plotH}
                      stroke="#38BDF8"
                      strokeDasharray="4 4"
                      strokeOpacity="0.6"
                    />
                  </>
                )}

                {/* Second derivative */}
                {analysis?.d2fPath && (
                  <path
                    d={analysis.d2fPath}
                    fill="none"
                    stroke="#FB7185"
                    strokeWidth="1.5"
                    strokeDasharray="2 4"
                  />
                )}

                {/* First derivative */}
                {analysis?.dfPath && (
                  <path
                    d={analysis.dfPath}
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="1.8"
                    strokeDasharray="6 4"
                  />
                )}

                {/* Taylor polynomial */}
                {analysis?.taylorPath && (
                  <path
                    d={analysis.taylorPath}
                    fill="none"
                    stroke="#C084FC"
                    strokeWidth="2.1"
                    strokeDasharray="8 3"
                  />
                )}

                {/* Comparison g(x) */}
                {analysis?.gPath && (
                  <path
                    d={analysis.gPath}
                    fill="none"
                    stroke="#2DD4BF"
                    strokeWidth="2.2"
                  />
                )}

                {/* Primary f(x) */}
                {analysis?.fPath && (
                  <path
                    d={analysis.fPath}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2.8"
                  />
                )}

                {/* Tangent Line at x0 */}
                {analysis &&
                  showTangent &&
                  Number.isFinite(analysis.fx0) &&
                  Number.isFinite(analysis.dfx0) && (
                    <line
                      x1={toSx(x0 - zoomRange * 0.6)}
                      y1={toSy(
                        analysis.fx0 + analysis.dfx0 * (-zoomRange * 0.6)
                      )}
                      x2={toSx(x0 + zoomRange * 0.6)}
                      y2={toSy(
                        analysis.fx0 + analysis.dfx0 * (zoomRange * 0.6)
                      )}
                      stroke="#FDE047"
                      strokeWidth="1.8"
                    />
                  )}

                {/* Roots of f(x) = 0 */}
                {analysis?.roots.map((r, i) => (
                  <g key={`root-${i}`}>
                    <circle
                      cx={toSx(r)}
                      cy={toSy(0)}
                      r="4.5"
                      fill="#10B981"
                      stroke="#0B192C"
                      strokeWidth="1.5"
                    />
                  </g>
                ))}

                {/* Intersections f(x) = g(x) */}
                {analysis?.intersections.map((ix, i) => {
                  const iy = analysis.f(ix);
                  if (!Number.isFinite(iy)) return null;
                  return (
                    <circle
                      key={`inter-${i}`}
                      cx={toSx(ix)}
                      cy={toSy(iy)}
                      r="5"
                      fill="#F472B6"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  );
                })}

                {/* Active x0 marker */}
                {analysis && Number.isFinite(analysis.fx0) && (
                  <g>
                    <line
                      x1={toSx(x0)}
                      y1={toSy(0)}
                      x2={toSx(x0)}
                      y2={toSy(analysis.fx0)}
                      stroke="#FDE047"
                      strokeDasharray="3 3"
                      strokeOpacity="0.8"
                    />
                    <circle
                      cx={toSx(x0)}
                      cy={toSy(analysis.fx0)}
                      r="6"
                      fill="#FDE047"
                      stroke="#0B192C"
                      strokeWidth="2"
                    />
                  </g>
                )}
              </g>

              {/* Legend */}
              <g transform="translate(50, 18)">
                <line x1="0" y1="0" x2="14" y2="0" stroke="#38BDF8" strokeWidth="2.8" />
                <text x="18" y="4" fill="#E2E8F0" fontSize="10" fontFamily="monospace">
                  f(x)
                </text>
                {showFirstDeriv && (
                  <g transform="translate(55, 0)">
                    <line x1="0" y1="0" x2="14" y2="0" stroke="#FBBF24" strokeWidth="1.8" strokeDasharray="4 2" />
                    <text x="18" y="4" fill="#FDE68A" fontSize="10" fontFamily="monospace">
                      f&apos;(x)
                    </text>
                  </g>
                )}
                {showSecondDeriv && (
                  <g transform="translate(116, 0)">
                    <line x1="0" y1="0" x2="14" y2="0" stroke="#FB7185" strokeWidth="1.6" strokeDasharray="2 3" />
                    <text x="18" y="4" fill="#FDA4AF" fontSize="10" fontFamily="monospace">
                      f&apos;&apos;(x)
                    </text>
                  </g>
                )}
                {showTaylor && (
                  <g transform="translate(184, 0)">
                    <line x1="0" y1="0" x2="14" y2="0" stroke="#C084FC" strokeWidth="2" strokeDasharray="6 2" />
                    <text x="18" y="4" fill="#E9D5FF" fontSize="10" fontFamily="monospace">
                      T_{taylorDegree}(x)
                    </text>
                  </g>
                )}
                {showG && (
                  <g transform="translate(260, 0)">
                    <line x1="0" y1="0" x2="14" y2="0" stroke="#2DD4BF" strokeWidth="2.2" />
                    <text x="18" y="4" fill="#99F6E4" fontSize="10" fontFamily="monospace">
                      g(x)
                    </text>
                  </g>
                )}
              </g>
            </svg>
          </div>

          {/* Live Readout Strip */}
          {analysis && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">مقدار و شیب در x₀</div>
                <div
                  className="text-xs font-mono font-bold text-slate-900 mt-1 tabular-nums"
                  dir="ltr"
                >
                  f={fmt(analysis.fx0, 2)} · f&apos;={fmt(analysis.dfx0, 2)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">تقعر (مشتق دوم)</div>
                <div className="text-xs font-bold text-slate-900 mt-1">
                  {concavityText}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">
                  {showG && compiledG.fn ? "مساحت بین دو منحنی" : "انتگرال معین دقیق"}
                </div>
                <div
                  className="text-xs font-mono font-bold text-[#0F4C81] mt-1 tabular-nums"
                  dir="ltr"
                >
                  I = {fmt(analysis.exactIntegral, 3)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">طول قوس منحنی (L)</div>
                <div
                  className="text-xs font-mono font-bold text-emerald-700 mt-1 tabular-nums"
                  dir="ltr"
                >
                  L = {fmt(analysis.arcLength, 3)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">حجم دوران حول محور x</div>
                <div
                  className="text-xs font-mono font-bold text-violet-700 mt-1 tabular-nums"
                  dir="ltr"
                >
                  V = {fmt(analysis.volumeRev, 2)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] text-slate-500">
                  {riemannMode === "none" ? "ریشه‌های f(x)=0" : "تقریب ریمان · خطا"}
                </div>
                <div
                  className="text-xs font-mono font-bold text-slate-900 mt-1 tabular-nums"
                  dir="ltr"
                >
                  {riemannMode === "none"
                    ? analysis.roots.length > 0
                      ? analysis.roots.slice(0, 3).map((r) => fmt(r, 2)).join(", ")
                      : "بدون ریشه"
                    : `${fmt(analysis.riemannSum, 3)} (Δ=${fmt(analysis.riemannError, 3)})`}
                </div>
              </div>
            </div>
          )}

          {/* Roots & Intersections summary line */}
          {analysis && (analysis.roots.length > 0 || analysis.intersections.length > 0) && (
            <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-slate-100">
              {analysis.roots.length > 0 && (
                <span>
                  <strong className="text-emerald-700">ریشه‌های حقیقی:</strong>{" "}
                  <span className="font-mono" dir="ltr">
                    {analysis.roots.map((r) => fmt(r, 2)).join(" , ")}
                  </span>
                </span>
              )}
              {analysis.intersections.length > 0 && (
                <span>
                  <strong className="text-pink-700">تقاطع f و g:</strong>{" "}
                  <span className="font-mono" dir="ltr">
                    {analysis.intersections.map((r) => fmt(r, 2)).join(" , ")}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Live Equations */}
        {analysis && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
            <h4 className="text-xs font-bold text-slate-700">
              بسط چندجمله‌ای تیلور، معادله خط مماس و انتگرال زنده
            </h4>
            <div className="overflow-x-auto">
              <AcademicMarkdown content={equationsMarkdown} />
            </div>
          </div>
        )}
      </div>

      {/* Right: Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 block">
            ضابطه تابع اصلی{" "}
            <span className="font-mono text-slate-400" dir="ltr">
              f(x)
            </span>
          </label>
          <input
            type="text"
            dir="ltr"
            value={exprF}
            onChange={(e) => setExprF(e.target.value)}
            placeholder="sin(x) + 0.25*x"
            className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
          />
          {compiledF.error ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{compiledF.error}</span>
            </p>
          ) : (
            <p className="text-[11px] text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>توابع مجاز: sin, cos, tan, exp, ln, sqrt, abs, pi, e</span>
            </p>
          )}
        </div>

        {/* Presets */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-500">توابع آماده دانشگاهی</div>
          <div className="flex flex-wrap gap-1.5">
            {CALC_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setExprF(p.f);
                  setExprG(p.g);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional g(x) */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showG}
              onChange={(e) => setShowG(e.target.checked)}
              className="accent-[#0F4C81]"
            />
            <span>مقایسه با تابع دوم g(x) و یافتن نقاط تقاطع</span>
          </label>
          {showG && (
            <input
              type="text"
              dir="ltr"
              value={exprG}
              onChange={(e) => setExprG(e.target.value)}
              placeholder="0.5*cos(x)"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            />
          )}
        </div>

        {/* Sliders */}
        <div className="space-y-3.5 pt-2 border-t border-slate-100">
          <LabSliderRow
            label="نقطه تحلیل مماس و تیلور"
            symbol="x₀"
            value={x0}
            unit=""
            min={-zoomRange + 0.5}
            max={zoomRange - 0.5}
            step={0.05}
            onChange={setX0}
          />
          <LabSliderRow
            label="کران پایین انتگرال"
            symbol="a"
            value={intA}
            unit=""
            min={-zoomRange}
            max={zoomRange}
            step={0.1}
            onChange={setIntA}
          />
          <LabSliderRow
            label="کران بالای انتگرال"
            symbol="b"
            value={intB}
            unit=""
            min={-zoomRange}
            max={zoomRange}
            step={0.1}
            onChange={setIntB}
          />
          <LabSliderRow
            label="بازه دید محور افقی"
            symbol="±X"
            value={zoomRange}
            unit=""
            min={3}
            max={10}
            step={1}
            onChange={setZoomRange}
          />
        </div>

        {/* Taylor & Derivatives Layer Toggles */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-700">لایه‌های تحلیلی روی نمودار</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showTangent}
                onChange={(e) => setShowTangent(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>خط مماس در x₀</span>
            </label>
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showFirstDeriv}
                onChange={(e) => setShowFirstDeriv(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>نمودار f&apos;(x)</span>
            </label>
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showSecondDeriv}
                onChange={(e) => setShowSecondDeriv(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>نمودار f&apos;&apos;(x)</span>
            </label>
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showTaylor}
                onChange={(e) => setShowTaylor(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>چندجمله‌ای تیلور</span>
            </label>
          </div>

          {showTaylor && (
            <LabSliderRow
              label="درجه بسط تیلور"
              symbol="n"
              value={taylorDegree}
              unit=""
              min={1}
              max={7}
              step={1}
              onChange={setTaylorDegree}
            />
          )}
        </div>

        {/* Riemann Sum Controls */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-700">مجموع ریمان و انتگرال‌گیری عددی</div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["none", "خاموش"],
                ["left", "چپ"],
                ["mid", "میانی"],
                ["right", "راست"],
                ["trapezoid", "ذوزنقه‌ای"],
              ] as Array<[RiemannMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setRiemannMode(m)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  riemannMode === m
                    ? "bg-[#0F4C81] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {riemannMode !== "none" && (
            <LabSliderRow
              label="تعداد زیربازه‌های ریمان"
              symbol="N"
              value={riemannN}
              unit=""
              min={4}
              max={40}
              step={2}
              onChange={setRiemannN}
            />
          )}
        </div>

        <LabActionFooter
          topic={`تحلیل تابع ${exprF}، بسط تیلور، مجموع ریمان، طول قوس و حجم دوران`}
          textbook="حساب دیفرانسیل و انتگرال توماس"
          podcastLabel="پادکست حسابان"
          examLabel="آزمون حسابان"
          onLaunchModule={onLaunchModule}
          onExportCsv={handleExportCsv}
        />
      </div>
    </div>
  );
}
