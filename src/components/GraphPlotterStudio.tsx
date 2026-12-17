import { useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Image as ImageIcon,
  Sun,
  Moon,
  AlertCircle,
  CheckCircle2,
  Crosshair,
  Headphones,
  ClipboardCheck,
} from "lucide-react";
import { AcademicMarkdown } from "./AcademicMarkdown";
import {
  compileMathExpression,
  findRoots,
  MathFn,
} from "../utils/mathExpressionParser";
import { ModuleId, ModuleLaunchPreset } from "../types/study";

export interface GraphPlotterStudioProps {
  onLaunchModule?: (target: ModuleId, preset: ModuleLaunchPreset) => void;
}

type CurveKind = "cartesian" | "polar" | "parametric" | "points";

interface GraphCurve {
  id: string;
  kind: CurveKind;
  color: string;
  visible: boolean;
  expr: string; // y=f(x) for cartesian, r(t) for polar, x(t) for parametric, "x,y; ..." for points
  exprY?: string; // y(t) for parametric
  tMin?: number;
  tMax?: number;
  showRegression?: boolean;
  connectPoints?: boolean;
}

const CURVE_PALETTE = [
  "#38BDF8",
  "#34D399",
  "#FBBF24",
  "#F472B6",
  "#A78BFA",
  "#FB923C",
  "#2DD4BF",
  "#F87171",
];

function fmtNum(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const r = Math.abs(n) < 1e-9 ? 0 : n;
  return r.toFixed(digits);
}

/**
 * Allows students to type either `t` or `theta` as the parameter in polar/parametric equations
 * by safely mapping identifier `t` or `theta` to `x` for compileMathExpression.
 */
function compileParamExpr(raw: string) {
  const mapped = raw
    .replace(/θ/g, "x")
    .replace(/\btheta\b/gi, "x")
    .replace(/\bt\b/g, "x");
  return compileMathExpression(mapped);
}

function parseDataPoints(raw: string): Array<[number, number]> {
  const normalized = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/،/g, ",")
    .replace(/؛/g, ";");
  const chunks = normalized
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const pts: Array<[number, number]> = [];
  for (const ch of chunks) {
    const cleaned = ch.replace(/[()\[\]]/g, "").trim();
    const parts = cleaned.split(/[,\s]+/).filter(Boolean);
    if (parts.length >= 2) {
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        pts.push([x, y]);
      }
    }
  }
  return pts;
}

function computeLinearRegression(pts: Array<[number, number]>): {
  slope: number;
  intercept: number;
  r2: number;
} | null {
  if (pts.length < 2) return null;
  const n = pts.length;
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pts) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const [x, y] of pts) {
    const dx = x - meanX;
    const dy = y - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx < 1e-12) return null;
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r2 = syy < 1e-12 ? 1 : (sxy * sxy) / (sxx * syy);
  return { slope, intercept, r2 };
}

function niceStep(range: number, targetTicks = 8): number {
  const rough = range / Math.max(2, targetTicks);
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  if (norm <= 1.5) return 1 * mag;
  if (norm <= 3.5) return 2 * mag;
  if (norm <= 7.5) return 5 * mag;
  return 10 * mag;
}

const GRAPH_PRESETS: Array<{
  label: string;
  view: { cx: number; cy: number; spanX: number };
  curves: Omit<GraphCurve, "id">[];
}> = [
  {
    label: "توابع دکارتی و تقاطع",
    view: { cx: 0, cy: 0, spanX: 12 },
    curves: [
      { kind: "cartesian", color: "#38BDF8", visible: true, expr: "sin(x) + 0.25*x" },
      { kind: "cartesian", color: "#34D399", visible: true, expr: "0.2*x^2 - 1.5" },
    ],
  },
  {
    label: "پوش موج میرا",
    view: { cx: 2, cy: 0, spanX: 12 },
    curves: [
      { kind: "cartesian", color: "#38BDF8", visible: true, expr: "3*exp(-0.28*x)*cos(2.6*x)" },
      { kind: "cartesian", color: "#FBBF24", visible: true, expr: "3*exp(-0.28*x)" },
      { kind: "cartesian", color: "#F472B6", visible: true, expr: "-3*exp(-0.28*x)" },
    ],
  },
  {
    label: "گل قطبی و کاردیوئید",
    view: { cx: 0, cy: 0, spanX: 10 },
    curves: [
      { kind: "polar", color: "#F472B6", visible: true, expr: "3.2*cos(3*t)", tMin: 0, tMax: 6.29 },
      { kind: "polar", color: "#38BDF8", visible: true, expr: "1.6*(1 + cos(t))", tMin: 0, tMax: 6.29 },
    ],
  },
  {
    label: "منحنی لیساژو (پارامتری)",
    view: { cx: 0, cy: 0, spanX: 10 },
    curves: [
      {
        kind: "parametric",
        color: "#A78BFA",
        visible: true,
        expr: "3.4*sin(3*t)",
        exprY: "2.6*sin(2*t)",
        tMin: 0,
        tMax: 6.29,
      },
    ],
  },
  {
    label: "نقاط آزمایشگاهی + خط برازش",
    view: { cx: 3, cy: 4, spanX: 10 },
    curves: [
      {
        kind: "points",
        color: "#34D399",
        visible: true,
        expr: "0, 0.8; 1, 2.3; 2, 3.6; 3, 5.1; 4, 6.2; 5, 7.9; 6, 9.1",
        showRegression: true,
        connectPoints: false,
      },
    ],
  },
];

export function GraphPlotterStudio({ onLaunchModule }: GraphPlotterStudioProps) {
  const [curves, setCurves] = useState<GraphCurve[]>([
    {
      id: "c1",
      kind: "cartesian",
      color: "#38BDF8",
      visible: true,
      expr: "sin(x) + 0.25*x",
    },
    {
      id: "c2",
      kind: "cartesian",
      color: "#34D399",
      visible: true,
      expr: "0.2*x^2 - 1.5",
    },
  ]);

  // Viewport center & horizontal span
  const [view, setView] = useState({ cx: 0, cy: 0, spanX: 12 });
  const [lightTheme, setLightTheme] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showRootsAndIntersections, setShowRootsAndIntersections] = useState(true);
  const [graphTitle, setGraphTitle] = useState("نمودار تحلیلی توابع");

  const [hoverPos, setHoverPos] = useState<{
    wx: number;
    wy: number;
    snappedCurveId?: string;
    snappedY?: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCy: number;
  }>({ active: false, startClientX: 0, startClientY: 0, startCx: 0, startCy: 0 });

  const svgW = 680;
  const svgH = 440;
  const aspect = svgH / svgW;
  const spanY = view.spanX * aspect;

  const xMin = view.cx - view.spanX / 2;
  const xMax = view.cx + view.spanX / 2;
  const yMin = view.cy - spanY / 2;
  const yMax = view.cy + spanY / 2;

  const toSx = (x: number) => ((x - xMin) / (xMax - xMin)) * svgW;
  const toSy = (y: number) => svgH - ((y - yMin) / (yMax - yMin)) * svgH;
  const fromClient = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * svgW;
    const sy = ((clientY - rect.top) / rect.height) * svgH;
    const wx = xMin + (sx / svgW) * (xMax - xMin);
    const wy = yMax - (sy / svgH) * (yMax - yMin);
    return [wx, wy];
  };

  // Compile and evaluate all curves
  const evaluated = useMemo(() => {
    return curves.map((curve) => {
      if (curve.kind === "cartesian") {
        const comp = compileMathExpression(curve.expr);
        if (!comp.fn) {
          return { curve, error: comp.error, path: "", fn: null as MathFn | null };
        }
        const fn = comp.fn;
        const steps = 360;
        const segs: string[] = [];
        let penDown = false;
        let prevY: number | null = null;
        for (let i = 0; i <= steps; i++) {
          const x = xMin + (i / steps) * (xMax - xMin);
          const y = fn(x);
          if (!Number.isFinite(y) || Math.abs(y - view.cy) > spanY * 6) {
            penDown = false;
            prevY = null;
            continue;
          }
          // Break asymptotes (e.g. tan(x), 1/x)
          if (prevY !== null && Math.abs(y - prevY) > spanY * 2.4) {
            penDown = false;
          }
          const sx = toSx(x);
          const sy = toSy(y);
          segs.push(`${penDown ? "L" : "M"} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
          penDown = true;
          prevY = y;
        }
        return { curve, error: null, path: segs.join(" "), fn };
      }

      if (curve.kind === "polar") {
        const comp = compileParamExpr(curve.expr);
        if (!comp.fn) {
          return { curve, error: comp.error, path: "", fn: null as MathFn | null };
        }
        const fn = comp.fn;
        const t0 = curve.tMin ?? 0;
        const t1 = curve.tMax ?? Math.PI * 2;
        const steps = 360;
        const segs: string[] = [];
        let penDown = false;
        for (let i = 0; i <= steps; i++) {
          const th = t0 + (i / steps) * (t1 - t0);
          const r = fn(th);
          if (!Number.isFinite(r) || Math.abs(r) > view.spanX * 5) {
            penDown = false;
            continue;
          }
          const x = r * Math.cos(th);
          const y = r * Math.sin(th);
          segs.push(
            `${penDown ? "L" : "M"} ${toSx(x).toFixed(1)} ${toSy(y).toFixed(1)}`
          );
          penDown = true;
        }
        return { curve, error: null, path: segs.join(" "), fn: null as MathFn | null };
      }

      if (curve.kind === "parametric") {
        const compX = compileParamExpr(curve.expr);
        const compY = compileParamExpr(curve.exprY || "0");
        if (!compX.fn || !compY.fn) {
          return {
            curve,
            error: compX.error || compY.error || "خطا در معادله پارامتری",
            path: "",
            fn: null as MathFn | null,
          };
        }
        const fx = compX.fn;
        const fy = compY.fn;
        const t0 = curve.tMin ?? 0;
        const t1 = curve.tMax ?? Math.PI * 2;
        const steps = 360;
        const segs: string[] = [];
        let penDown = false;
        for (let i = 0; i <= steps; i++) {
          const tv = t0 + (i / steps) * (t1 - t0);
          const x = fx(tv);
          const y = fy(tv);
          if (
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            Math.abs(x - view.cx) > view.spanX * 6 ||
            Math.abs(y - view.cy) > spanY * 6
          ) {
            penDown = false;
            continue;
          }
          segs.push(
            `${penDown ? "L" : "M"} ${toSx(x).toFixed(1)} ${toSy(y).toFixed(1)}`
          );
          penDown = true;
        }
        return { curve, error: null, path: segs.join(" "), fn: null as MathFn | null };
      }

      // Lab data points + optional least-squares regression
      const pts = parseDataPoints(curve.expr);
      if (pts.length === 0) {
        return {
          curve,
          error: "نقاط را به صورت x,y با ویرگول و نقطه‌ویرگول وارد کنید (مثلاً 0,1; 1,2.5; 2,4.1)",
          path: "",
          fn: null as MathFn | null,
          points: [] as Array<[number, number]>,
          regression: null,
        };
      }
      const reg = curve.showRegression ? computeLinearRegression(pts) : null;
      const polyPath = curve.connectPoints
        ? pts
            .map(
              ([x, y], idx) =>
                `${idx === 0 ? "M" : "L"} ${toSx(x).toFixed(1)} ${toSy(y).toFixed(1)}`
            )
            .join(" ")
        : "";
      return {
        curve,
        error: null,
        path: polyPath,
        fn: null as MathFn | null,
        points: pts,
        regression: reg,
      };
    });
  }, [curves, xMin, xMax, yMin, yMax, view.cx, view.cy, view.spanX, spanY]);

  // Automatic roots & curve-to-curve intersections for visible Cartesian curves
  const specialPoints = useMemo(() => {
    if (!showRootsAndIntersections) {
      return { roots: [] as Array<{ x: number; color: string }>, intersections: [] as Array<{ x: number; y: number }> };
    }
    const visibleCart = evaluated.filter(
      (e) => e.curve.visible && e.curve.kind === "cartesian" && e.fn
    );
    const roots: Array<{ x: number; color: string }> = [];
    for (const item of visibleCart.slice(0, 3)) {
      const rs = findRoots(item.fn!, xMin, xMax, 220);
      rs.slice(0, 5).forEach((r) => roots.push({ x: r, color: item.curve.color }));
    }
    const intersections: Array<{ x: number; y: number }> = [];
    if (visibleCart.length >= 2) {
      const f1 = visibleCart[0].fn!;
      const f2 = visibleCart[1].fn!;
      const xs = findRoots((x) => f1(x) - f2(x), xMin, xMax, 240);
      for (const ix of xs.slice(0, 6)) {
        const iy = f1(ix);
        if (Number.isFinite(iy) && iy >= yMin && iy <= yMax) {
          intersections.push({ x: ix, y: iy });
        }
      }
    }
    return { roots, intersections };
  }, [evaluated, showRootsAndIntersections, xMin, xMax, yMin, yMax]);

  // Adaptive grid ticks
  const gridTicks = useMemo(() => {
    const stepX = niceStep(view.spanX, 9);
    const stepY = niceStep(spanY, 6);
    const xs: number[] = [];
    for (let v = Math.ceil(xMin / stepX) * stepX; v <= xMax; v += stepX) {
      xs.push(Math.abs(v) < 1e-9 ? 0 : v);
    }
    const ys: number[] = [];
    for (let v = Math.ceil(yMin / stepY) * stepY; v <= yMax; v += stepY) {
      ys.push(Math.abs(v) < 1e-9 ? 0 : v);
    }
    return { xs, ys, stepX, stepY };
  }, [xMin, xMax, yMin, yMax, view.spanX, spanY]);

  const zoomBy = (factor: number) => {
    setView((prev) => ({
      ...prev,
      spanX: Math.max(1.2, Math.min(200, prev.spanX * factor)),
    }));
  };

  const addCurve = (kind: CurveKind) => {
    if (curves.length >= 8) return;
    const color = CURVE_PALETTE[curves.length % CURVE_PALETTE.length];
    const defaults: Record<CurveKind, Partial<GraphCurve>> = {
      cartesian: { expr: "cos(x)" },
      polar: { expr: "2.5*sin(2*t)", tMin: 0, tMax: 6.29 },
      parametric: { expr: "2.5*cos(t)", exprY: "1.8*sin(2*t)", tMin: 0, tMax: 6.29 },
      points: {
        expr: "0, 1; 1, 2.6; 2, 4.1; 3, 5.7",
        showRegression: true,
        connectPoints: false,
      },
    };
    setCurves((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}`,
        kind,
        color,
        visible: true,
        expr: defaults[kind].expr ?? "x",
        ...defaults[kind],
      },
    ]);
  };

  const updateCurve = (id: string, patch: Partial<GraphCurve>) => {
    setCurves((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const removeCurve = (id: string) => {
    setCurves((prev) => prev.filter((c) => c.id !== id));
  };

  const handleDownloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "danesh-yar-graph.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleDownloadPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = svgW * scale;
      canvas.height = svgH * scale;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = lightTheme ? "#FFFFFF" : "#0B192C";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = "danesh-yar-graph.png";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleExportCsv = () => {
    const visibleCart = evaluated.filter(
      (e) => e.curve.visible && e.curve.kind === "cartesian" && e.fn
    );
    if (visibleCart.length === 0) return;
    const headers = ["x", ...visibleCart.map((v, i) => `y${i + 1}=${v.curve.expr}`)];
    const rows: string[] = [headers.join(",")];
    for (let i = 0; i <= 100; i++) {
      const x = xMin + (i / 100) * (xMax - xMin);
      const vals = visibleCart.map((v) => fmtNum(v.fn!(x), 4));
      rows.push([fmtNum(x, 4), ...vals].join(","));
    }
    const blob = new Blob(["\uFEFF" + rows.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "danesh-yar-graph-data.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // Regression summary for LaTeX display
  const activeRegressions = evaluated.filter(
    (e) => e.curve.visible && "regression" in e && e.regression
  );

  const bgFill = lightTheme ? "#FFFFFF" : "#0B192C";
  const gridStroke = lightTheme ? "#E2E8F0" : "#1E293B";
  const axisStroke = lightTheme ? "#475569" : "#64748B";
  const tickFill = lightTheme ? "#475569" : "#94A3B8";
  const titleFill = lightTheme ? "#0F172A" : "#E2E8F0";

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              سیستم رسم نمودار حرفه‌ای (دکارتی، قطبی، پارامتری و رگرسیون)
            </h2>
            <p className="text-sm text-slate-600">
              چند تابع و داده آزمایشگاهی را هم‌زمان رسم کنید، با کشیدن روی صفحه جابه‌جا شوید، نقاط تقاطع و ریشه‌ها را ببینید و خروجی تصویری باکیفیت برای گزارش کار دانلود کنید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {GRAPH_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setView(p.view);
                  setCurves(
                    p.curves.map((c, idx) => ({
                      ...c,
                      id: `preset-${Date.now()}-${idx}`,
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
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Coordinate Canvas */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => zoomBy(0.75)}
                  className="p-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  title="بزرگ‌نمایی"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => zoomBy(1.35)}
                  className="p-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  title="کوچک‌نمایی"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setView({ cx: 0, cy: 0, spanX: 12 })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  title="بازنشانی دید"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>مرکز</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightTheme((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  title="تغییر رنگ پس‌زمینه برای چاپ"
                >
                  {lightTheme ? (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>تم تیره</span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-3.5 h-3.5" />
                      <span>تم چاپی روشن</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3B65] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>دانلود تصویر</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>برداری</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>جدول داده</span>
                </button>
              </div>
            </div>

            {/* Interactive Plot Canvas */}
            <div
              className={`rounded-xl overflow-hidden border select-none touch-none ${
                lightTheme ? "border-slate-300 bg-white" : "border-slate-800 bg-[#0B192C]"
              }`}
              dir="ltr"
            >
              <svg
                ref={svgRef}
                xmlns="http://www.w3.org/2000/svg"
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto block cursor-grab active:cursor-grabbing"
                onWheel={(e) => {
                  e.preventDefault();
                  zoomBy(e.deltaY > 0 ? 1.15 : 0.87);
                }}
                onPointerDown={(e) => {
                  panStateRef.current = {
                    active: true,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startCx: view.cx,
                    startCy: view.cy,
                  };
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const [wx, wy] = fromClient(e.clientX, e.clientY);
                  if (panStateRef.current.active) {
                    const rect = svgRef.current?.getBoundingClientRect();
                    if (rect) {
                      const dxWorld =
                        ((e.clientX - panStateRef.current.startClientX) / rect.width) *
                        view.spanX;
                      const dyWorld =
                        ((e.clientY - panStateRef.current.startClientY) / rect.height) *
                        spanY;
                      setView((prev) => ({
                        ...prev,
                        cx: panStateRef.current.startCx - dxWorld,
                        cy: panStateRef.current.startCy + dyWorld,
                      }));
                    }
                    return;
                  }
                  // Snap crosshair to closest visible Cartesian curve
                  let bestId: string | undefined;
                  let bestY: number | undefined;
                  let bestDist = spanY * 0.14;
                  for (const item of evaluated) {
                    if (item.curve.visible && item.curve.kind === "cartesian" && item.fn) {
                      const yv = item.fn(wx);
                      if (Number.isFinite(yv)) {
                        const d = Math.abs(yv - wy);
                        if (d < bestDist) {
                          bestDist = d;
                          bestId = item.curve.id;
                          bestY = yv;
                        }
                      }
                    }
                  }
                  setHoverPos({ wx, wy, snappedCurveId: bestId, snappedY: bestY });
                }}
                onPointerUp={() => {
                  panStateRef.current.active = false;
                }}
                onPointerLeave={() => {
                  panStateRef.current.active = false;
                  setHoverPos(null);
                }}
              >
                <rect x="0" y="0" width={svgW} height={svgH} fill={bgFill} />

                {/* Gridlines */}
                {showGrid &&
                  gridTicks.xs.map((tx) => (
                    <line
                      key={`gx-${tx}`}
                      x1={toSx(tx)}
                      y1={0}
                      x2={toSx(tx)}
                      y2={svgH}
                      stroke={tx === 0 ? axisStroke : gridStroke}
                      strokeWidth={tx === 0 ? 1.6 : 1}
                    />
                  ))}
                {showGrid &&
                  gridTicks.ys.map((ty) => (
                    <line
                      key={`gy-${ty}`}
                      x1={0}
                      y1={toSy(ty)}
                      x2={svgW}
                      y2={toSy(ty)}
                      stroke={ty === 0 ? axisStroke : gridStroke}
                      strokeWidth={ty === 0 ? 1.6 : 1}
                    />
                  ))}

                {/* Main Axes when grid hidden */}
                {!showGrid && (
                  <>
                    <line
                      x1={0}
                      y1={toSy(0)}
                      x2={svgW}
                      y2={toSy(0)}
                      stroke={axisStroke}
                      strokeWidth="1.6"
                    />
                    <line
                      x1={toSx(0)}
                      y1={0}
                      x2={toSx(0)}
                      y2={svgH}
                      stroke={axisStroke}
                      strokeWidth="1.6"
                    />
                  </>
                )}

                {/* Axis Tick Numbers */}
                {gridTicks.xs.map((tx) => {
                  if (tx === 0) return null;
                  const yAxis = Math.max(16, Math.min(svgH - 8, toSy(0) + 14));
                  return (
                    <text
                      key={`lx-${tx}`}
                      x={toSx(tx)}
                      y={yAxis}
                      textAnchor="middle"
                      fill={tickFill}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {Number(tx.toFixed(2))}
                    </text>
                  );
                })}
                {gridTicks.ys.map((ty) => {
                  if (ty === 0) return null;
                  const xAxis = Math.max(26, Math.min(svgW - 8, toSx(0) - 6));
                  return (
                    <text
                      key={`ly-${ty}`}
                      x={xAxis}
                      y={toSy(ty) + 3}
                      textAnchor="end"
                      fill={tickFill}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {Number(ty.toFixed(2))}
                    </text>
                  );
                })}

                {/* Rendered Curves */}
                {evaluated.map((item) => {
                  if (!item.curve.visible) return null;
                  if (item.curve.kind === "points") {
                    const pts = "points" in item ? item.points || [] : [];
                    const reg = "regression" in item ? item.regression : null;
                    return (
                      <g key={item.curve.id}>
                        {item.path && (
                          <path
                            d={item.path}
                            fill="none"
                            stroke={item.curve.color}
                            strokeWidth="2"
                            strokeOpacity="0.65"
                          />
                        )}
                        {reg && (
                          <line
                            x1={toSx(xMin)}
                            y1={toSy(reg.slope * xMin + reg.intercept)}
                            x2={toSx(xMax)}
                            y2={toSy(reg.slope * xMax + reg.intercept)}
                            stroke="#F59E0B"
                            strokeWidth="2.2"
                            strokeDasharray="7 4"
                          />
                        )}
                        {pts.map(([px, py], idx) => (
                          <circle
                            key={idx}
                            cx={toSx(px)}
                            cy={toSy(py)}
                            r="4.8"
                            fill={item.curve.color}
                            stroke={bgFill}
                            strokeWidth="1.5"
                          />
                        ))}
                      </g>
                    );
                  }
                  if (!item.path) return null;
                  return (
                    <path
                      key={item.curve.id}
                      d={item.path}
                      fill="none"
                      stroke={item.curve.color}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}

                {/* Real Roots */}
                {specialPoints.roots.map((r, idx) => (
                  <circle
                    key={`rt-${idx}`}
                    cx={toSx(r.x)}
                    cy={toSy(0)}
                    r="4"
                    fill="#10B981"
                    stroke={bgFill}
                    strokeWidth="1.4"
                  />
                ))}

                {/* Curve-to-Curve Intersections */}
                {specialPoints.intersections.map((pt, idx) => (
                  <g key={`ix-${idx}`}>
                    <circle
                      cx={toSx(pt.x)}
                      cy={toSy(pt.y)}
                      r="5.5"
                      fill="#F472B6"
                      stroke="#FFFFFF"
                      strokeWidth="1.8"
                    />
                    <text
                      x={toSx(pt.x) + 8}
                      y={toSy(pt.y) - 6}
                      fill={lightTheme ? "#9D174D" : "#FBCFE8"}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      ({fmtNum(pt.x, 2)}, {fmtNum(pt.y, 2)})
                    </text>
                  </g>
                ))}

                {/* Live Hover Crosshair & Snap Dot */}
                {hoverPos && (
                  <g>
                    <line
                      x1={toSx(hoverPos.wx)}
                      y1={0}
                      x2={toSx(hoverPos.wx)}
                      y2={svgH}
                      stroke={lightTheme ? "#94A3B8" : "#475569"}
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <line
                      x1={0}
                      y1={toSy(hoverPos.snappedY ?? hoverPos.wy)}
                      x2={svgW}
                      y2={toSy(hoverPos.snappedY ?? hoverPos.wy)}
                      stroke={lightTheme ? "#94A3B8" : "#475569"}
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    {hoverPos.snappedY !== undefined && (
                      <circle
                        cx={toSx(hoverPos.wx)}
                        cy={toSy(hoverPos.snappedY)}
                        r="5.5"
                        fill="#FDE047"
                        stroke="#0B192C"
                        strokeWidth="1.8"
                      />
                    )}
                  </g>
                )}

                {/* Graph Title inside SVG for clean PNG/SVG export */}
                {graphTitle.trim() && (
                  <text
                    x="14"
                    y="22"
                    fill={titleFill}
                    fontSize="12"
                    fontWeight="bold"
                  >
                    {graphTitle}
                  </text>
                )}
              </svg>
            </div>

            {/* Bottom Coordinate & Analysis Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <div className="inline-flex items-center gap-1.5 font-mono tabular-nums" dir="ltr">
                <Crosshair className="w-3.5 h-3.5 text-[#0F4C81]" />
                {hoverPos ? (
                  hoverPos.snappedY !== undefined ? (
                    <span className="font-bold text-[#0F4C81]">
                      x = {fmtNum(hoverPos.wx, 3)} , y = {fmtNum(hoverPos.snappedY, 3)}
                    </span>
                  ) : (
                    <span>
                      x = {fmtNum(hoverPos.wx, 2)} , y = {fmtNum(hoverPos.wy, 2)}
                    </span>
                  )
                ) : (
                  <span className="text-slate-400">
                    بازه x: [{fmtNum(xMin, 1)}, {fmtNum(xMax, 1)}]
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={(e) => setShowGrid(e.target.checked)}
                    className="accent-[#0F4C81]"
                  />
                  <span>شبکه مختصات</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRootsAndIntersections}
                    onChange={(e) => setShowRootsAndIntersections(e.target.checked)}
                    className="accent-[#0F4C81]"
                  />
                  <span>ریشه‌ها و تقاطع</span>
                </label>
              </div>
            </div>

            {/* Special Points Readout */}
            {(specialPoints.roots.length > 0 ||
              specialPoints.intersections.length > 0) && (
              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
                {specialPoints.intersections.length > 0 && (
                  <span>
                    <strong className="text-pink-700">نقاط تقاطع منحنی‌ها:</strong>{" "}
                    <span className="font-mono" dir="ltr">
                      {specialPoints.intersections
                        .map((p) => `(${fmtNum(p.x, 2)}, ${fmtNum(p.y, 2)})`)
                        .join(" · ")}
                    </span>
                  </span>
                )}
                {specialPoints.roots.length > 0 && (
                  <span>
                    <strong className="text-emerald-700">ریشه‌ها:</strong>{" "}
                    <span className="font-mono" dir="ltr">
                      {specialPoints.roots
                        .slice(0, 6)
                        .map((r) => fmtNum(r.x, 2))
                        .join(" , ")}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Regression Formula Card when lab data is active */}
          {activeRegressions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
              <h4 className="text-xs font-bold text-slate-700">
                معادله خط برازش (رگرسیون کمترین مربعات)
              </h4>
              {activeRegressions.map((item) => {
                const reg = "regression" in item ? item.regression : null;
                if (!reg) return null;
                const sign = reg.intercept >= 0 ? "+" : "-";
                return (
                  <AcademicMarkdown
                    key={item.curve.id}
                    content={`$$y = ${fmtNum(reg.slope, 3)}x ${sign} ${fmtNum(Math.abs(reg.intercept), 3)} \\qquad | \\qquad R^2 = ${fmtNum(reg.r2, 4)}$$`}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Multi-Curve List & Controls */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              عنوان نمودار (برای خروجی تصویر و گزارش کار)
            </label>
            <input
              type="text"
              value={graphTitle}
              onChange={(e) => setGraphTitle(e.target.value)}
              placeholder="عنوان دلخواه نمودار..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                فهرست منحنی‌ها ({curves.length}/۸)
              </span>
            </div>

            {/* Add curve buttons by type */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={curves.length >= 8}
                onClick={() => addCurve("cartesian")}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>دکارتی y=f(x)</span>
              </button>
              <button
                type="button"
                disabled={curves.length >= 8}
                onClick={() => addCurve("polar")}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-pink-700 bg-pink-50 rounded-lg hover:bg-pink-100 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>قطبی r(θ)</span>
              </button>
              <button
                type="button"
                disabled={curves.length >= 8}
                onClick={() => addCurve("parametric")}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-violet-700 bg-violet-50 rounded-lg hover:bg-violet-100 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>پارامتری (x,y)</span>
              </button>
              <button
                type="button"
                disabled={curves.length >= 8}
                onClick={() => addCurve("points")}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>نقاط آزمایشگاهی</span>
              </button>
            </div>
          </div>

          {/* Individual Curve Cards */}
          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-0.5">
            {evaluated.map((item, idx) => {
              const c = item.curve;
              const kindLabel =
                c.kind === "cartesian"
                  ? "دکارتی"
                  : c.kind === "polar"
                  ? "قطبی"
                  : c.kind === "parametric"
                  ? "پارامتری"
                  : "نقاط داده";
              return (
                <div
                  key={c.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={c.color}
                        onChange={(e) =>
                          updateCurve(c.id, { color: e.target.value })
                        }
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        title="رنگ منحنی"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        منحنی {idx + 1} · {kindLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateCurve(c.id, { visible: !c.visible })
                        }
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        title={c.visible ? "مخفی کردن" : "نمایش"}
                      >
                        {c.visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {curves.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCurve(c.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="حذف منحنی"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {c.kind === "cartesian" && (
                    <div className="flex items-center gap-1.5" dir="ltr">
                      <span className="text-xs font-mono text-slate-500 shrink-0">
                        y =
                      </span>
                      <input
                        type="text"
                        value={c.expr}
                        onChange={(e) =>
                          updateCurve(c.id, { expr: e.target.value })
                        }
                        placeholder="sin(x) + 0.2*x"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                  )}

                  {c.kind === "polar" && (
                    <div className="space-y-1.5" dir="ltr">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono text-slate-500 shrink-0">
                          r(t) =
                        </span>
                        <input
                          type="text"
                          value={c.expr}
                          onChange={(e) =>
                            updateCurve(c.id, { expr: e.target.value })
                          }
                          placeholder="3*cos(3*t)"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                        <span>t ∈ [0,</span>
                        <input
                          type="number"
                          step="0.5"
                          value={c.tMax ?? 6.29}
                          onChange={(e) =>
                            updateCurve(c.id, {
                              tMax: Math.max(0.5, Number(e.target.value) || 6.29),
                            })
                          }
                          className="w-16 px-1.5 py-0.5 bg-white border border-slate-200 rounded"
                        />
                        <span>]</span>
                      </div>
                    </div>
                  )}

                  {c.kind === "parametric" && (
                    <div className="space-y-1.5" dir="ltr">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono text-slate-500 w-10">
                          x(t) =
                        </span>
                        <input
                          type="text"
                          value={c.expr}
                          onChange={(e) =>
                            updateCurve(c.id, { expr: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono text-slate-500 w-10">
                          y(t) =
                        </span>
                        <input
                          type="text"
                          value={c.exprY ?? ""}
                          onChange={(e) =>
                            updateCurve(c.id, { exprY: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                        <span>t:</span>
                        <input
                          type="number"
                          step="0.5"
                          value={c.tMin ?? 0}
                          onChange={(e) =>
                            updateCurve(c.id, { tMin: Number(e.target.value) || 0 })
                          }
                          className="w-14 px-1.5 py-0.5 bg-white border border-slate-200 rounded"
                        />
                        <span>تا</span>
                        <input
                          type="number"
                          step="0.5"
                          value={c.tMax ?? 6.29}
                          onChange={(e) =>
                            updateCurve(c.id, {
                              tMax: Number(e.target.value) || 6.29,
                            })
                          }
                          className="w-14 px-1.5 py-0.5 bg-white border border-slate-200 rounded"
                        />
                      </div>
                    </div>
                  )}

                  {c.kind === "points" && (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        dir="ltr"
                        value={c.expr}
                        onChange={(e) =>
                          updateCurve(c.id, { expr: e.target.value })
                        }
                        placeholder="0, 1; 1, 2.5; 2, 4.1; 3, 6.0"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(c.showRegression)}
                            onChange={(e) =>
                              updateCurve(c.id, {
                                showRegression: e.target.checked,
                              })
                            }
                            className="accent-[#0F4C81]"
                          />
                          <span>خط برازش (رگرسیون)</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(c.connectPoints)}
                            onChange={(e) =>
                              updateCurve(c.id, {
                                connectPoints: e.target.checked,
                              })
                            }
                            className="accent-[#0F4C81]"
                          />
                          <span>اتصال نقاط</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {item.error ? (
                    <p className="text-[11px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{item.error}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>رسم زنده فعال</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {onLaunchModule && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onLaunchModule("podcast", {
                    key: Date.now(),
                    topic: `تحلیل نمودار توابع ${curves.map((c) => c.expr).join(" و ")}`,
                    textbook: "حساب دیفرانسیل و انتگرال توماس",
                  })
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>تدریس این نمودار</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchModule("exam", {
                    key: Date.now(),
                    topic: "تحلیل نمودار توابع دکارتی، قطبی و پارامتری",
                    textbook: "حساب دیفرانسیل و انتگرال توماس",
                  })
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>آزمون نمودارها</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
