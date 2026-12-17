import { useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, Trash2 } from "lucide-react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import { compileMathExpressionXY, MathFnXY } from "../../utils/mathExpressionParser";
import {
  downloadCsvFile,
  fmt,
  LabActionFooter,
  LabModuleProps,
  LabSliderRow,
} from "./labShared";

interface SeedPoint {
  id: number;
  x0: number;
  y0: number;
  color: string;
}

const CURVE_COLORS = [
  "#38BDF8",
  "#34D399",
  "#FBBF24",
  "#F472B6",
  "#A78BFA",
  "#FB923C",
];

const ODE_PRESETS = [
  { label: "رشد لجستیک", expr: "y * (1 - y / 3)", seeds: [[0, 0.4], [-2, 4.2], [-3, 1.5]] },
  { label: "دایره‌های هم‌مرکز", expr: "-x / (y + 0.0001)", seeds: [[0, 2.2], [0, 3.2], [0, -1.6]] },
  { label: "خطی مرتبه اول", expr: "y - x", seeds: [[0, 1], [0, 0.6], [0, 1.4]] },
  { label: "نوسان میرا", expr: "sin(x) - 0.5*y", seeds: [[-4, 2], [-4, -2], [-4, 0]] },
  { label: "سرمایش نیوتن", expr: "-0.6*(y - 1.5)", seeds: [[-4, 4], [-4, -1.5], [-4, 1.5]] },
  { label: "میدان زینی", expr: "0.3*(x^2 - y^2)", seeds: [[-3, 1.5], [-3, -1], [0, 0.5]] },
];

function integrateRK4(
  fn: MathFnXY,
  x0: number,
  y0: number,
  xMin: number,
  xMax: number,
  yLimit: number,
  h = 0.04
): Array<[number, number]> {
  const march = (dir: 1 | -1) => {
    const pts: Array<[number, number]> = [];
    let x = x0;
    let y = y0;
    const step = dir * h;
    for (let i = 0; i < 420; i++) {
      if (x < xMin - 0.1 || x > xMax + 0.1) break;
      if (!Number.isFinite(y) || Math.abs(y) > yLimit) break;
      pts.push([x, y]);
      const k1 = fn(x, y);
      if (!Number.isFinite(k1) || Math.abs(k1) > 40) break;
      const k2 = fn(x + 0.5 * step, y + 0.5 * step * k1);
      const k3 = fn(x + 0.5 * step, y + 0.5 * step * k2);
      const k4 = fn(x + step, y + step * k3);
      if (!Number.isFinite(k2) || !Number.isFinite(k3) || !Number.isFinite(k4)) break;
      y += (step / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      x += step;
    }
    return pts;
  };
  const back = march(-1).reverse();
  const fwd = march(1);
  return [...back.slice(0, -1), ...fwd];
}

function integrateEulerForward(
  fn: MathFnXY,
  x0: number,
  y0: number,
  xMax: number,
  yLimit: number,
  h: number
): Array<[number, number]> {
  const pts: Array<[number, number]> = [[x0, y0]];
  let x = x0;
  let y = y0;
  const maxSteps = Math.min(200, Math.ceil((xMax - x0) / h) + 1);
  for (let i = 0; i < maxSteps; i++) {
    if (x >= xMax) break;
    const slope = fn(x, y);
    if (!Number.isFinite(slope) || Math.abs(slope) > 40) break;
    y += h * slope;
    x += h;
    if (!Number.isFinite(y) || Math.abs(y) > yLimit) break;
    pts.push([x, y]);
  }
  return pts;
}

export function OdeSlopeFieldLab({ onLaunchModule }: LabModuleProps) {
  const [expr, setExpr] = useState("y * (1 - y / 3)");
  const [range, setRange] = useState(5);
  const [eulerCompare, setEulerCompare] = useState(true);
  const [eulerStep, setEulerStep] = useState(0.5);
  const [seeds, setSeeds] = useState<SeedPoint[]>([
    { id: 1, x0: -2.0, y0: 0.4, color: CURVE_COLORS[0] },
    { id: 2, x0: -2.0, y0: 4.0, color: CURVE_COLORS[1] },
    { id: 3, x0: -2.0, y0: 1.5, color: CURVE_COLORS[2] },
  ]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const compiled = useMemo(() => compileMathExpressionXY(expr), [expr]);

  const svgW = 620;
  const svgH = 400;
  const pad = 40;
  const plotW = svgW - pad * 2;
  const plotH = svgH - pad * 2;

  const xMin = -range;
  const xMax = range;
  const yMin = -range * 0.72;
  const yMax = range * 0.72;

  const toSx = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSy = (y: number) =>
    pad + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  const fieldArrows = useMemo(() => {
    if (!compiled.fn) return [];
    const fn = compiled.fn;
    const cols = 21;
    const rows = 15;
    const out: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
    }> = [];
    const halfLen = 9;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const wx = xMin + ((i + 0.5) / cols) * (xMax - xMin);
        const wy = yMin + ((j + 0.5) / rows) * (yMax - yMin);
        const m = fn(wx, wy);
        if (!Number.isFinite(m)) continue;
        // Convert slope to SVG pixel angle (accounting for aspect ratio)
        const sxRatio = plotW / (xMax - xMin);
        const syRatio = plotH / (yMax - yMin);
        const dxPix = sxRatio;
        const dyPix = -m * syRatio;
        const mag = Math.hypot(dxPix, dyPix) || 1;
        const ux = (dxPix / mag) * halfLen;
        const uy = (dyPix / mag) * halfLen;
        const cx = toSx(wx);
        const cy = toSy(wy);
        const color =
          Math.abs(m) < 0.08
            ? "#34D399"
            : m > 0
            ? "#60A5FA"
            : "#F472B6";
        out.push({
          x1: cx - ux,
          y1: cy - uy,
          x2: cx + ux,
          y2: cy + uy,
          color,
        });
      }
    }
    return out;
  }, [compiled.fn, xMin, xMax, yMin, yMax]);

  const solutions = useMemo(() => {
    if (!compiled.fn) return [];
    const fn = compiled.fn;
    return seeds.map((seed) => {
      const pts = integrateRK4(fn, seed.x0, seed.y0, xMin, xMax, yMax * 2.5, 0.04);
      const path = pts
        .map(
          ([x, y], idx) =>
            `${idx === 0 ? "M" : "L"} ${toSx(x).toFixed(1)} ${toSy(y).toFixed(1)}`
        )
        .join(" ");
      return { seed, pts, path };
    });
  }, [compiled.fn, seeds, xMin, xMax, yMax]);

  const eulerData = useMemo(() => {
    if (!compiled.fn || !eulerCompare || seeds.length === 0) return null;
    const primary = seeds[0];
    const pts = integrateEulerForward(
      compiled.fn,
      primary.x0,
      primary.y0,
      xMax,
      yMax * 2.5,
      eulerStep
    );
    const path = pts
      .map(
        ([x, y], idx) =>
          `${idx === 0 ? "M" : "L"} ${toSx(x).toFixed(1)} ${toSy(y).toFixed(1)}`
      )
      .join(" ");

    // Compute drift error at Euler's final x against RK4
    let maxErr = 0;
    const rk4Pts = solutions[0]?.pts ?? [];
    if (rk4Pts.length > 0 && pts.length > 1) {
      for (const [ex, ey] of pts) {
        // Find nearest rk4 point by x
        let bestDy = Infinity;
        for (const [rx, ry] of rk4Pts) {
          if (Math.abs(rx - ex) < 0.05) {
            bestDy = Math.min(bestDy, Math.abs(ey - ry));
          }
        }
        if (Number.isFinite(bestDy)) {
          maxErr = Math.max(maxErr, bestDy);
        }
      }
    }
    return { pts, path, maxErr, primary };
  }, [compiled.fn, eulerCompare, seeds, eulerStep, xMax, yMax, solutions]);

  const handleCanvasClick = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * svgW;
    const sy = ((clientY - rect.top) / rect.height) * svgH;
    const wx = xMin + ((sx - pad) / plotW) * (xMax - xMin);
    const wy = yMin + ((pad + plotH - sy) / plotH) * (yMax - yMin);
    if (wx < xMin || wx > xMax || wy < yMin || wy > yMax) return;
    setSeeds((prev) => {
      const nextColor = CURVE_COLORS[prev.length % CURVE_COLORS.length];
      const next: SeedPoint = {
        id: Date.now(),
        x0: Math.round(wx * 20) / 20,
        y0: Math.round(wy * 20) / 20,
        color: nextColor,
      };
      return prev.length >= 6 ? [...prev.slice(1), next] : [...prev, next];
    });
  };

  const handleExportCsv = () => {
    if (!compiled.fn || solutions.length === 0) return;
    const primary = solutions[0];
    const rows = primary.pts
      .filter((_, i) => i % 2 === 0)
      .map(([x, y]) => [fmt(x, 3), fmt(y, 4), fmt(compiled.fn!(x, y), 4)]);
    downloadCsvFile(
      "danesh-yar-ode-solution.csv",
      ["x", "y_RK4(x)", "y'(x,y)"],
      rows
    );
  };

  const latexEquation = useMemo(() => {
    const p = seeds[0];
    const ic = p
      ? `y(${fmt(p.x0, 2)}) = ${fmt(p.y0, 2)}`
      : "\\text{شرط اولیه را روی صفحه کلیک کنید}";
    return `$$\\frac{dy}{dx} = F(x, y) = \\text{${expr.replace(/\\/g, "")}} \\qquad | \\qquad ${ic}$$`;
  }, [expr, seeds]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Slope Field Viewport */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                میدان شیب و منحنی‌های انتگرالی معادله دیفرانسیل مرتبه اول
              </h3>
              <p className="text-xs text-slate-500">
                روی هر نقطه از صفحه کلیک کنید تا جواب یکتای آن شرط اولیه رسم شود (تا ۶ منحنی هم‌زمان)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSeeds([])}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>پاک‌کردن منحنی‌ها</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpr("y * (1 - y / 3)");
                  setSeeds([
                    { id: 1, x0: -2.0, y0: 0.4, color: CURVE_COLORS[0] },
                    { id: 2, x0: -2.0, y0: 4.0, color: CURVE_COLORS[1] },
                    { id: 3, x0: -2.0, y0: 1.5, color: CURVE_COLORS[2] },
                  ]);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="rounded-xl overflow-hidden bg-[#0B192C] border border-slate-800 select-none"
            dir="ltr"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto block cursor-crosshair"
              onClick={(e) => handleCanvasClick(e.clientX, e.clientY)}
            >
              <defs>
                <clipPath id="odeClip">
                  <rect x={pad} y={pad} width={plotW} height={plotH} />
                </clipPath>
              </defs>

              {/* Axes */}
              <line
                x1={pad}
                y1={toSy(0)}
                x2={pad + plotW}
                y2={toSy(0)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              <line
                x1={toSx(0)}
                y1={pad}
                x2={toSx(0)}
                y2={pad + plotH}
                stroke="#475569"
                strokeWidth="1.2"
              />

              {/* Axis ticks */}
              {[-range, -Math.round(range / 2), 0, Math.round(range / 2), range].map(
                (tx) => (
                  <text
                    key={`x-${tx}`}
                    x={toSx(tx)}
                    y={pad + plotH + 16}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {tx}
                  </text>
                )
              )}
              {[-Math.round(yMax), 0, Math.round(yMax)].map((ty) => (
                <text
                  key={`y-${ty}`}
                  x={pad - 8}
                  y={toSy(ty) + 3}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {ty}
                </text>
              ))}

              <g clipPath="url(#odeClip)">
                {/* Slope Field Vector Segments */}
                {fieldArrows.map((seg, idx) => (
                  <line
                    key={idx}
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={seg.color}
                    strokeOpacity="0.48"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                ))}

                {/* RK4 Exact Integral Curves */}
                {solutions.map(({ seed, path }) => (
                  <g key={seed.id}>
                    <path
                      d={path}
                      fill="none"
                      stroke={seed.color}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <circle
                      cx={toSx(seed.x0)}
                      cy={toSy(seed.y0)}
                      r="5"
                      fill={seed.color}
                      stroke="#FFFFFF"
                      strokeWidth="1.8"
                    />
                  </g>
                ))}

                {/* Euler Numerical Approximation Overlay on primary seed */}
                {eulerData && eulerData.path && (
                  <g>
                    <path
                      d={eulerData.path}
                      fill="none"
                      stroke="#FDE047"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                    {eulerData.pts.slice(0, 30).map(([ex, ey], idx) => (
                      <circle
                        key={idx}
                        cx={toSx(ex)}
                        cy={toSy(ey)}
                        r="2.6"
                        fill="#FDE047"
                      />
                    ))}
                  </g>
                )}
              </g>

              {/* Top Legend */}
              <g transform="translate(46, 18)">
                <line x1="0" y1="0" x2="14" y2="0" stroke="#38BDF8" strokeWidth="2.5" />
                <text x="18" y="4" fill="#E2E8F0" fontSize="10" fontFamily="monospace">
                  RK4 (دقیق)
                </text>
                {eulerCompare && (
                  <g transform="translate(105, 0)">
                    <line x1="0" y1="0" x2="14" y2="0" stroke="#FDE047" strokeWidth="2" strokeDasharray="4 2" />
                    <text x="18" y="4" fill="#FEF08A" fontSize="10" fontFamily="monospace">
                      Euler (h={fmt(eulerStep, 2)})
                    </text>
                  </g>
                )}
                <g transform="translate(238, 0)">
                  <circle cx="4" cy="0" r="3" fill="#34D399" />
                  <text x="12" y="4" fill="#A7F3D0" fontSize="10" fontFamily="monospace">
                    y&apos;≈0 (تعادل)
                  </text>
                </g>
              </g>
            </svg>
          </div>

          {/* Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">تعداد منحنی‌های جواب</div>
              <div className="text-sm font-mono font-bold text-slate-900 mt-1 tabular-nums">
                {seeds.length} شرط اولیه
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">شیب اولیه در شرط اول</div>
              <div
                className="text-sm font-mono font-bold text-[#0F4C81] mt-1 tabular-nums"
                dir="ltr"
              >
                {compiled.fn && seeds[0]
                  ? `y' = ${fmt(compiled.fn(seeds[0].x0, seeds[0].y0), 2)}`
                  : "—"}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">حداکثر خطای روش اویلر</div>
              <div
                className="text-sm font-mono font-bold text-amber-700 mt-1 tabular-nums"
                dir="ltr"
              >
                {eulerData ? `Δy ≈ ${fmt(eulerData.maxErr, 3)}` : "غیرفعال"}
              </div>
            </div>
          </div>
        </div>

        {/* Equation Panel */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <h4 className="text-xs font-bold text-slate-700">
            معادله دیفرانسیل و شرط اولیه فعال
          </h4>
          <div className="overflow-x-auto">
            <AcademicMarkdown content={latexEquation} />
          </div>
        </div>
      </div>

      {/* Right: Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 block">
            معادله دیفرانسیل{" "}
            <span className="font-mono text-slate-400" dir="ltr">
              y&apos; = F(x, y)
            </span>
          </label>
          <input
            type="text"
            dir="ltr"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="y * (1 - y / 3)"
            className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
          />
          {compiled.error ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{compiled.error}</span>
            </p>
          ) : (
            <p className="text-[11px] text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>هر دو متغیر x و y همراه با sin, cos, exp, ln پشتیبانی می‌شوند</span>
            </p>
          )}
        </div>

        {/* Presets */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-500">
            معادلات کلاسیک دانشگاهی
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ODE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setExpr(p.expr);
                  setSeeds(
                    p.seeds.map(([x0, y0], idx) => ({
                      id: Date.now() + idx,
                      x0,
                      y0,
                      color: CURVE_COLORS[idx % CURVE_COLORS.length],
                    }))
                  );
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3.5 pt-2 border-t border-slate-100">
          <LabSliderRow
            label="بازه نمایش محورها"
            symbol="±X"
            value={range}
            unit=""
            min={3}
            max={9}
            step={1}
            onChange={setRange}
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={eulerCompare}
              onChange={(e) => setEulerCompare(e.target.checked)}
              className="accent-[#0F4C81]"
            />
            <span>مقایسه خطای عددی روش اویلر با رونگه-کوتا (RK4)</span>
          </label>
          {eulerCompare && (
            <LabSliderRow
              label="گام زمانی روش اویلر"
              symbol="h"
              value={eulerStep}
              unit=""
              min={0.1}
              max={1.0}
              step={0.05}
              onChange={setEulerStep}
            />
          )}
        </div>

        {/* Active initial conditions list */}
        {seeds.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-700">شرایط اولیه فعال</div>
            <div className="space-y-1">
              {seeds.map((s, idx) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50"
                >
                  <span className="inline-flex items-center gap-2 font-mono" dir="ltr">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    y({fmt(s.x0, 2)}) = {fmt(s.y0, 2)}
                    {idx === 0 && eulerCompare && (
                      <span className="text-[10px] text-amber-600">(مبنای اویلر)</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSeeds((prev) => prev.filter((item) => item.id !== s.id))
                    }
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <LabActionFooter
          topic={`معادله دیفرانسیل مرتبه اول y' = ${expr}، میدان شیب و روش‌های عددی اویلر و رونگه-کوتا`}
          textbook="معادلات دیفرانسیل بویس و دیپریما"
          podcastLabel="پادکست معادلات"
          examLabel="آزمون معادلات"
          onLaunchModule={onLaunchModule}
          onExportCsv={handleExportCsv}
        />
      </div>
    </div>
  );
}
