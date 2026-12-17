import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import { fmt, LabActionFooter, LabModuleProps, LabSliderRow } from "./labShared";

interface MatrixPreset {
  label: string;
  a: number;
  b: number;
  c: number;
  d: number;
}

const MATRIX_PRESETS: MatrixPreset[] = [
  { label: "چرخش ۴۵°", a: 0.71, b: -0.71, c: 0.71, d: 0.71 },
  { label: "برش افقی", a: 1, b: 1.2, c: 0, d: 1 },
  { label: "کشش ناهمسان", a: 1.8, b: 0, c: 0, d: 0.6 },
  { label: "انعکاس (det<0)", a: 1, b: 0, c: 0, d: -1 },
  { label: "ماتریس متقارن", a: 1.6, b: 0.8, c: 0.8, d: 1.0 },
  { label: "تصویر تکین (رتبه ۱)", a: 1.2, b: 0.6, c: 0.6, d: 0.3 },
];

export function LinearAlgebraLab({ onLaunchModule }: LabModuleProps) {
  const [a, setA] = useState(1.6);
  const [b, setB] = useState(0.8);
  const [c, setC] = useState(0.4);
  const [d, setD] = useState(1.2);

  const [t, setT] = useState(1);
  const [isAnimating, setIsAnimating] = useState(false);

  const [vx, setVx] = useState(1.5);
  const [vy, setVy] = useState(1.0);
  const [showCircle, setShowCircle] = useState(true);
  const [showEigen, setShowEigen] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingVecRef = useRef(false);

  useEffect(() => {
    if (!isAnimating) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setT((prev) => {
        const next = prev + dt * 0.55;
        if (next >= 1) {
          setIsAnimating(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isAnimating]);

  // Smooth ease-in-out homotopy M(t) = (1 - s)*I + s*A
  const s = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const ma = 1 + (a - 1) * s;
  const mb = b * s;
  const mc = c * s;
  const md = 1 + (d - 1) * s;

  const transform = (x: number, y: number): [number, number] => [
    ma * x + mb * y,
    mc * x + md * y,
  ];

  // Algebraic properties of target matrix A
  const algebra = useMemo(() => {
    const det = a * d - b * c;
    const trace = a + d;
    const disc = trace * trace - 4 * det;
    const isZero =
      Math.abs(a) < 1e-4 &&
      Math.abs(b) < 1e-4 &&
      Math.abs(c) < 1e-4 &&
      Math.abs(d) < 1e-4;
    const rank = isZero ? 0 : Math.abs(det) < 1e-3 ? 1 : 2;

    const inv =
      Math.abs(det) > 1e-3
        ? { ia: d / det, ib: -b / det, ic: -c / det, id: a / det }
        : null;

    let eigenType: "real" | "complex" = "real";
    let lambda1 = 0;
    let lambda2 = 0;
    let imagPart = 0;
    const eigenDirs: Array<[number, number, number]> = [];

    if (disc >= -1e-6) {
      const sq = Math.sqrt(Math.max(0, disc));
      lambda1 = 0.5 * (trace + sq);
      lambda2 = 0.5 * (trace - sq);
      const getDir = (lam: number): [number, number] | null => {
        // (a - lam)x + b y = 0  or  c x + (d - lam) y = 0
        let dx = -b;
        let dy = a - lam;
        if (Math.hypot(dx, dy) < 1e-4) {
          dx = d - lam;
          dy = -c;
        }
        const len = Math.hypot(dx, dy);
        if (len < 1e-4) return null;
        return [dx / len, dy / len];
      };
      const dir1 = getDir(lambda1);
      if (dir1) eigenDirs.push([dir1[0], dir1[1], lambda1]);
      if (Math.abs(lambda1 - lambda2) > 1e-3) {
        const dir2 = getDir(lambda2);
        if (dir2) eigenDirs.push([dir2[0], dir2[1], lambda2]);
      }
    } else {
      eigenType = "complex";
      lambda1 = 0.5 * trace;
      lambda2 = 0.5 * trace;
      imagPart = 0.5 * Math.sqrt(-disc);
    }

    return { det, trace, rank, inv, eigenType, lambda1, lambda2, imagPart, eigenDirs };
  }, [a, b, c, d]);

  const svgW = 580;
  const svgH = 420;
  const scale = 48; // pixels per unit
  const cx = svgW / 2;
  const cy = svgH / 2;

  const toSx = (x: number) => cx + x * scale;
  const toSy = (y: number) => cy - y * scale;
  const fromClient = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [vx, vy];
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * svgW;
    const sy = ((clientY - rect.top) / rect.height) * svgH;
    const wx = Math.max(-4.5, Math.min(4.5, (sx - cx) / scale));
    const wy = Math.max(-3.5, Math.min(3.5, (cy - sy) / scale));
    return [Math.round(wx * 10) / 10, Math.round(wy * 10) / 10];
  };

  // Precompute grid lines
  const gridRange = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

  const [iHatX, iHatY] = transform(1, 0);
  const [jHatX, jHatY] = transform(0, 1);
  const [avX, avY] = transform(vx, vy);

  // Unit square polygon
  const sqPts = [
    transform(0, 0),
    transform(1, 0),
    transform(1, 1),
    transform(0, 1),
  ]
    .map(([x, y]) => `${toSx(x).toFixed(1)},${toSy(y).toFixed(1)}`)
    .join(" ");

  // Unit circle transformed to ellipse
  const ellipsePath = useMemo(() => {
    if (!showCircle) return "";
    const pts: string[] = [];
    for (let k = 0; k <= 64; k++) {
      const ang = (k / 64) * Math.PI * 2;
      const [tx, ty] = transform(Math.cos(ang), Math.sin(ang));
      pts.push(
        `${k === 0 ? "M" : "L"} ${toSx(tx).toFixed(1)} ${toSy(ty).toFixed(1)}`
      );
    }
    return pts.join(" ") + " Z";
  }, [ma, mb, mc, md, showCircle]);

  const currentDet = ma * md - mb * mc;

  const latexBlock = useMemo(() => {
    const matA = `A = \\begin{bmatrix} ${fmt(a, 2)} & ${fmt(b, 2)} \\\\ ${fmt(c, 2)} & ${fmt(d, 2)} \\end{bmatrix}`;
    const vecEq = `A\\vec{v} = \\begin{bmatrix} ${fmt(a * vx + b * vy, 2)} \\\\ ${fmt(c * vx + d * vy, 2)} \\end{bmatrix}`;
    const eigenStr =
      algebra.eigenType === "real"
        ? `\\lambda_1 = ${fmt(algebra.lambda1, 2)}, \\; \\lambda_2 = ${fmt(algebra.lambda2, 2)}`
        : `\\lambda_{1,2} = ${fmt(algebra.lambda1, 2)} \\pm ${fmt(algebra.imagPart, 2)}i`;
    const invStr = algebra.inv
      ? `A^{-1} = \\begin{bmatrix} ${fmt(algebra.inv.ia, 2)} & ${fmt(algebra.inv.ib, 2)} \\\\ ${fmt(algebra.inv.ic, 2)} & ${fmt(algebra.inv.id, 2)} \\end{bmatrix}`
      : `A^{-1} \\text{ موجود نیست (تکین)}`;
    return `$$${matA}, \\quad ${vecEq}$$\n\n$$${eigenStr} \\qquad | \\qquad ${invStr}$$`;
  }, [a, b, c, d, vx, vy, algebra]);

  const applyPreset = (p: MatrixPreset) => {
    setA(p.a);
    setB(p.b);
    setC(p.c);
    setD(p.d);
    setT(0);
    setIsAnimating(true);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Geometric Transformation Canvas */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                شبیه‌ساز هندسی نگاشت خطی و مقادیر ویژه در صفحه
              </h3>
              <p className="text-xs text-slate-500">
                نوک بردار سفید <span className="font-mono" dir="ltr">v</span> را روی صفحه بکشید تا تصویر{" "}
                <span className="font-mono" dir="ltr">Av</span> زنده محاسبه شود
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (t >= 0.99) setT(0);
                  setIsAnimating((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3B65] cursor-pointer"
              >
                {isAnimating ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>توقف</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>پخش نگاشت</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAnimating(false);
                  setA(1.6);
                  setB(0.8);
                  setC(0.4);
                  setD(1.2);
                  setVx(1.5);
                  setVy(1.0);
                  setT(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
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
              className="w-full h-auto block cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                draggingVecRef.current = true;
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                const [nx, ny] = fromClient(e.clientX, e.clientY);
                setVx(nx);
                setVy(ny);
              }}
              onPointerMove={(e) => {
                if (!draggingVecRef.current) return;
                const [nx, ny] = fromClient(e.clientX, e.clientY);
                setVx(nx);
                setVy(ny);
              }}
              onPointerUp={() => {
                draggingVecRef.current = false;
              }}
            >
              <defs>
                <marker id="arrowGreen" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L7,3 z" fill="#34D399" />
                </marker>
                <marker id="arrowAmber" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L7,3 z" fill="#FBBF24" />
                </marker>
                <marker id="arrowViolet" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L7,3 z" fill="#C084FC" />
                </marker>
                <marker id="arrowWhite" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L7,3 z" fill="#F8FAFC" />
                </marker>
              </defs>

              {/* Static faint background grid */}
              {gridRange.map((g) => (
                <g key={`bg-${g}`}>
                  <line
                    x1={toSx(g)}
                    y1={0}
                    x2={toSx(g)}
                    y2={svgH}
                    stroke={g === 0 ? "#334155" : "#152338"}
                    strokeWidth={g === 0 ? 1.2 : 1}
                  />
                  <line
                    x1={0}
                    y1={toSy(g)}
                    x2={svgW}
                    y2={toSy(g)}
                    stroke={g === 0 ? "#334155" : "#152338"}
                    strokeWidth={g === 0 ? 1.2 : 1}
                  />
                </g>
              ))}

              {/* Transformed warped grid */}
              {gridRange.map((g) => {
                const [v1x, v1y] = transform(g, -6);
                const [v2x, v2y] = transform(g, 6);
                const [h1x, h1y] = transform(-6, g);
                const [h2x, h2y] = transform(6, g);
                return (
                  <g key={`warp-${g}`}>
                    <line
                      x1={toSx(v1x)}
                      y1={toSy(v1y)}
                      x2={toSx(v2x)}
                      y2={toSy(v2y)}
                      stroke={g === 0 ? "#38BDF8" : "#1D4ED8"}
                      strokeOpacity={g === 0 ? 0.8 : 0.45}
                      strokeWidth={g === 0 ? 1.6 : 1}
                    />
                    <line
                      x1={toSx(h1x)}
                      y1={toSy(h1y)}
                      x2={toSx(h2x)}
                      y2={toSy(h2y)}
                      stroke={g === 0 ? "#38BDF8" : "#1D4ED8"}
                      strokeOpacity={g === 0 ? 0.8 : 0.45}
                      strokeWidth={g === 0 ? 1.6 : 1}
                    />
                  </g>
                );
              })}

              {/* Eigenvector invariant lines */}
              {showEigen &&
                algebra.eigenDirs.map(([ex, ey, lam], idx) => (
                  <g key={`eig-${idx}`}>
                    <line
                      x1={toSx(-ex * 8)}
                      y1={toSy(-ey * 8)}
                      x2={toSx(ex * 8)}
                      y2={toSy(ey * 8)}
                      stroke={idx === 0 ? "#FB7185" : "#2DD4BF"}
                      strokeWidth="1.6"
                      strokeDasharray="6 4"
                      strokeOpacity="0.85"
                    />
                    <text
                      x={toSx(ex * 2.6) + 6}
                      y={toSy(ey * 2.6) - 4}
                      fill={idx === 0 ? "#FDA4AF" : "#99F6E4"}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      λ{idx + 1}={fmt(lam, 2)}
                    </text>
                  </g>
                ))}

              {/* Transformed Unit Square (Area = |det|) */}
              <polygon
                points={sqPts}
                fill={
                  currentDet >= 0
                    ? "rgba(52, 211, 153, 0.22)"
                    : "rgba(251, 113, 133, 0.26)"
                }
                stroke={currentDet >= 0 ? "#34D399" : "#FB7185"}
                strokeWidth="1.5"
              />

              {/* Transformed Unit Circle -> Ellipse */}
              {showCircle && ellipsePath && (
                <path
                  d={ellipsePath}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                  strokeOpacity="0.8"
                />
              )}

              {/* Basis vector i-hat */}
              <line
                x1={cx}
                y1={cy}
                x2={toSx(iHatX)}
                y2={toSy(iHatY)}
                stroke="#34D399"
                strokeWidth="2.8"
                markerEnd="url(#arrowGreen)"
              />
              <text
                x={toSx(iHatX) + 8}
                y={toSy(iHatY) + 4}
                fill="#34D399"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
              >
                î
              </text>

              {/* Basis vector j-hat */}
              <line
                x1={cx}
                y1={cy}
                x2={toSx(jHatX)}
                y2={toSy(jHatY)}
                stroke="#FBBF24"
                strokeWidth="2.8"
                markerEnd="url(#arrowAmber)"
              />
              <text
                x={toSx(jHatX) + 8}
                y={toSy(jHatY) - 4}
                fill="#FBBF24"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
              >
                ĵ
              </text>

              {/* Input vector v (draggable) */}
              <line
                x1={cx}
                y1={cy}
                x2={toSx(vx)}
                y2={toSy(vy)}
                stroke="#F8FAFC"
                strokeWidth="2"
                strokeDasharray="4 3"
                markerEnd="url(#arrowWhite)"
              />
              <circle
                cx={toSx(vx)}
                cy={toSy(vy)}
                r="7"
                fill="rgba(248,250,252,0.25)"
                stroke="#F8FAFC"
                strokeWidth="2"
              />
              <text
                x={toSx(vx) + 9}
                y={toSy(vy) - 6}
                fill="#F8FAFC"
                fontSize="11"
                fontFamily="monospace"
              >
                v({fmt(vx, 1)},{fmt(vy, 1)})
              </text>

              {/* Transformed vector Av */}
              <line
                x1={cx}
                y1={cy}
                x2={toSx(avX)}
                y2={toSy(avY)}
                stroke="#C084FC"
                strokeWidth="3"
                markerEnd="url(#arrowViolet)"
              />
              <text
                x={toSx(avX) + 8}
                y={toSy(avY) + 12}
                fill="#E9D5FF"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
              >
                Av({fmt(avX, 1)},{fmt(avY, 1)})
              </text>

              {/* Origin */}
              <circle cx={cx} cy={cy} r="3.5" fill="#FFFFFF" />
            </svg>
          </div>

          {/* Readouts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">دترمینان (مساحت)</div>
              <div
                className={`text-sm font-mono font-bold mt-1 tabular-nums ${
                  algebra.det < 0
                    ? "text-rose-600"
                    : Math.abs(algebra.det) < 1e-3
                    ? "text-amber-600"
                    : "text-emerald-700"
                }`}
                dir="ltr"
              >
                det = {fmt(algebra.det, 2)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">اثر ماتریس (Trace)</div>
              <div
                className="text-sm font-mono font-bold text-slate-900 mt-1 tabular-nums"
                dir="ltr"
              >
                tr = {fmt(algebra.trace, 2)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">رتبه و وارون‌پذیری</div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                رتبه {algebra.rank} · {algebra.rank === 2 ? "وارون‌پذیر" : "تکین"}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">جهت‌داری فضا</div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                {Math.abs(algebra.det) < 1e-3
                  ? "فروپاشی به خط"
                  : algebra.det > 0
                  ? "حفظ جهت (+)"
                  : "معکوس‌شدن جهت (−)"}
              </div>
            </div>
          </div>
        </div>

        {/* Live Matrix Algebra Equations */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <h4 className="text-xs font-bold text-slate-700">
            ماتریس نگاشت، مقادیر ویژه و وارون ماتریس
          </h4>
          <div className="overflow-x-auto">
            <AcademicMarkdown content={latexBlock} />
          </div>
        </div>
      </div>

      {/* Right: Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">
            تبدیل‌های استاندارد جبر خطی
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MATRIX_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3.5 pt-2 border-t border-slate-100">
          <LabSliderRow
            label="درصد اجرای نگاشت (هموتوپی)"
            symbol="t"
            value={t}
            unit=""
            min={0}
            max={1}
            step={0.02}
            onChange={(val) => {
              setIsAnimating(false);
              setT(val);
            }}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <LabSliderRow
              label="درایه سطر ۱ ستون ۱"
              symbol="a"
              value={a}
              unit=""
              min={-2.5}
              max={2.5}
              step={0.05}
              onChange={setA}
            />
            <LabSliderRow
              label="درایه سطر ۱ ستون ۲"
              symbol="b"
              value={b}
              unit=""
              min={-2.5}
              max={2.5}
              step={0.05}
              onChange={setB}
            />
            <LabSliderRow
              label="درایه سطر ۲ ستون ۱"
              symbol="c"
              value={c}
              unit=""
              min={-2.5}
              max={2.5}
              step={0.05}
              onChange={setC}
            />
            <LabSliderRow
              label="درایه سطر ۲ ستون ۲"
              symbol="d"
              value={d}
              unit=""
              min={-2.5}
              max={2.5}
              step={0.05}
              onChange={setD}
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-700">لایه‌های بصری</div>
          <div className="flex flex-col gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showEigen}
                onChange={(e) => setShowEigen(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>نمایش خطوط ناوردای بردارهای ویژه (خطوط نقطه‌چین)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showCircle}
                onChange={(e) => setShowCircle(e.target.checked)}
                className="accent-[#0F4C81]"
              />
              <span>نمایش تصویر دایره واحد (بیضی مقادیر تکین)</span>
            </label>
          </div>
        </div>

        <LabActionFooter
          topic={`نگاشت خطی ماتریس ۲×۲، دترمینان، مقادیر و بردارهای ویژه`}
          textbook="جبر خطی گیلبرت استرانگ / هافمن و کنز"
          podcastLabel="پادکست جبر خطی"
          examLabel="آزمون جبر خطی"
          onLaunchModule={onLaunchModule}
        />
      </div>
    </div>
  );
}
