import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Activity,
  Compass,
  TrendingUp,
  Cpu,
  Headphones,
  ClipboardCheck,
  AlertCircle,
  CheckCircle2,
  Waves,
  Zap,
  Eye,
  Grid2x2,
  GitBranch,
  AudioWaveform,
  Loader2,
} from "lucide-react";
import { ModuleId, ModuleLaunchPreset } from "../types/study";
import { AcademicMarkdown } from "./AcademicMarkdown";

const loadOscillatorLab = () => import("./labs/OscillatorLab");
const loadElectrostaticsLab = () => import("./labs/ElectrostaticsLab");
const loadOpticsLab = () => import("./labs/OpticsLab");
const loadAdvancedCalculusLab = () => import("./labs/AdvancedCalculusLab");
const loadLinearAlgebraLab = () => import("./labs/LinearAlgebraLab");
const loadOdeSlopeFieldLab = () => import("./labs/OdeSlopeFieldLab");
const loadFourierWaveLab = () => import("./labs/FourierWaveLab");

const OscillatorLab = lazy(() =>
  loadOscillatorLab().then((m) => ({ default: m.OscillatorLab }))
);
const ElectrostaticsLab = lazy(() =>
  loadElectrostaticsLab().then((m) => ({ default: m.ElectrostaticsLab }))
);
const OpticsLab = lazy(() =>
  loadOpticsLab().then((m) => ({ default: m.OpticsLab }))
);
const AdvancedCalculusLab = lazy(() =>
  loadAdvancedCalculusLab().then((m) => ({ default: m.AdvancedCalculusLab }))
);
const LinearAlgebraLab = lazy(() =>
  loadLinearAlgebraLab().then((m) => ({ default: m.LinearAlgebraLab }))
);
const OdeSlopeFieldLab = lazy(() =>
  loadOdeSlopeFieldLab().then((m) => ({ default: m.OdeSlopeFieldLab }))
);
const FourierWaveLab = lazy(() =>
  loadFourierWaveLab().then((m) => ({ default: m.FourierWaveLab }))
);

type LabCategory = "all" | "physics" | "math";

type LabMode =
  | "projectile"
  | "incline"
  | "oscillator"
  | "electrostatics"
  | "optics"
  | "rlc"
  | "calculus"
  | "linear_algebra"
  | "ode"
  | "fourier";

interface InteractiveScienceLabProps {
  onLaunchModule: (target: ModuleId, preset: ModuleLaunchPreset) => void;
}

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(digits);
}

interface SliderRowProps {
  label: string;
  symbol: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

function SliderRow({
  label,
  symbol,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">
          {label}{" "}
          <span className="font-mono text-slate-400" dir="ltr">
            ({symbol})
          </span>
        </span>
        <span
          className="font-mono font-bold text-[#0F4C81] tabular-nums"
          dir="ltr"
        >
          {fmt(value, step < 0.1 ? 2 : step < 1 ? 1 : 0)} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#0F4C81] cursor-pointer"
      />
    </div>
  );
}

/* ============================================================================
 * 1. PROJECTILE MOTION LAB (Halliday Physics 1)
 * ==========================================================================*/
function ProjectileLab({
  onLaunchModule,
}: {
  onLaunchModule: InteractiveScienceLabProps["onLaunchModule"];
}) {
  const [v0, setV0] = useState(28);
  const [angleDeg, setAngleDeg] = useState(45);
  const [y0, setY0] = useState(0);
  const [gravity, setGravity] = useState(9.81);
  const [showVectors, setShowVectors] = useState(true);
  const [slowMotion, setSlowMotion] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [simTime, setSimTime] = useState(0);
  const [ghostPath, setGhostPath] = useState<Array<{ x: number; y: number }>>(
    []
  );

  const rad = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);

  const totalFlightTime = useMemo(() => {
    const disc = vy0 * vy0 + 2 * gravity * y0;
    return (vy0 + Math.sqrt(Math.max(0, disc))) / gravity;
  }, [vy0, gravity, y0]);

  const range = vx0 * totalFlightTime;
  const apexTime = Math.max(0, vy0 / gravity);
  const maxHeight = y0 + (vy0 > 0 ? (vy0 * vy0) / (2 * gravity) : 0);
  const apexX = vx0 * apexTime;

  const clampedTime = Math.min(simTime, totalFlightTime);
  const curX = vx0 * clampedTime;
  const curY = Math.max(
    0,
    y0 + vy0 * clampedTime - 0.5 * gravity * clampedTime * clampedTime
  );
  const curVx = vx0;
  const curVy = vy0 - gravity * clampedTime;
  const curSpeed = Math.hypot(curVx, curVy);

  const trajectoryPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number }> = [];
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const t = (totalFlightTime * i) / steps;
      pts.push({
        x: vx0 * t,
        y: Math.max(0, y0 + vy0 * t - 0.5 * gravity * t * t),
      });
    }
    return pts;
  }, [totalFlightTime, vx0, vy0, y0, gravity]);

  const prevPtsRef = useRef(trajectoryPoints);

  const saveGhostAndReset = () => {
    setGhostPath(prevPtsRef.current);
    setSimTime(0);
    setIsPlaying(false);
  };

  useEffect(() => {
    prevPtsRef.current = trajectoryPoints;
  }, [trajectoryPoints]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * (slowMotion ? 0.35 : 1);
      last = now;
      setSimTime((prev) => {
        const next = prev + dt;
        if (next >= totalFlightTime) {
          setIsPlaying(false);
          return totalFlightTime;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, slowMotion, totalFlightTime]);

  // SVG viewport math
  const W = 720;
  const H = 400;
  const padL = 56;
  const padR = 28;
  const padT = 32;
  const padB = 46;
  const maxWorldX = Math.max(
    10,
    Math.ceil(
      Math.max(
        range,
        ...ghostPath.map((p) => p.x)
      ) * 1.12
    )
  );
  const maxWorldY = Math.max(
    10,
    Math.ceil(
      Math.max(
        maxHeight,
        y0 + 2,
        ...ghostPath.map((p) => p.y)
      ) * 1.18
    )
  );
  const scale = Math.min(
    (W - padL - padR) / maxWorldX,
    (H - padT - padB) / maxWorldY
  );
  const toSx = (x: number) => padL + x * scale;
  const toSy = (y: number) => H - padB - y * scale;

  const pathD = trajectoryPoints
    .map(
      (p, i) => `${i === 0 ? "M" : "L"}${toSx(p.x).toFixed(1)},${toSy(p.y).toFixed(1)}`
    )
    .join(" ");

  const ghostD =
    ghostPath.length > 1
      ? ghostPath
          .map(
            (p, i) =>
              `${i === 0 ? "M" : "L"}${toSx(p.x).toFixed(1)},${toSy(p.y).toFixed(1)}`
          )
          .join(" ")
      : "";

  const vecScale = 2.4;
  const bx = toSx(curX);
  const by = toSy(curY);

  const xStep = Math.max(5, Math.ceil(maxWorldX / 6 / 5) * 5);
  const yStep = Math.max(5, Math.ceil(maxWorldY / 5 / 5) * 5);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Interactive Stage (7/12 ~ 60%) */}
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              شبیه‌ساز حرکت پرتابی دو‌بعدی و تجزیه بردار سرعت
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              بردار سبز: سرعت افقی ثابت · بردار نارنجی: سرعت عمودی متغیر · بردار آبی: سرعت کل لحظه‌ای
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGhostPath(trajectoryPoints)}
            className="px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            ثبت مسیر مقایسه
          </button>
        </div>

        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto block select-none"
          >
            <defs>
              <marker
                id="arrBlue"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L7,3 L0,6 Z" fill="#38bdf8" />
              </marker>
              <marker
                id="arrGreen"
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L6,3 L0,6 Z" fill="#34d399" />
              </marker>
              <marker
                id="arrAmber"
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L6,3 L0,6 Z" fill="#fbbf24" />
              </marker>
            </defs>

            {/* Grid Lines */}
            {Array.from({ length: Math.floor(maxWorldX / xStep) + 1 }).map(
              (_, i) => {
                const wx = i * xStep;
                const sx = toSx(wx);
                if (sx > W - padR + 4) return null;
                return (
                  <g key={`gx-${i}`}>
                    <line
                      x1={sx}
                      y1={padT}
                      x2={sx}
                      y2={H - padB}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={sx}
                      y={H - padB + 18}
                      fill="#94a3b8"
                      fontSize="11"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      {wx}m
                    </text>
                  </g>
                );
              }
            )}
            {Array.from({ length: Math.floor(maxWorldY / yStep) + 1 }).map(
              (_, i) => {
                const wy = i * yStep;
                const sy = toSy(wy);
                if (sy < padT - 4) return null;
                return (
                  <g key={`gy-${i}`}>
                    <line
                      x1={padL}
                      y1={sy}
                      x2={W - padR}
                      y2={sy}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={sy + 4}
                      fill="#94a3b8"
                      fontSize="11"
                      textAnchor="end"
                      fontFamily="monospace"
                    >
                      {wy}m
                    </text>
                  </g>
                );
              }
            )}

            {/* Axes & Ground */}
            <line
              x1={padL}
              y1={H - padB}
              x2={W - padR}
              y2={H - padB}
              stroke="#64748b"
              strokeWidth="2"
            />
            <line
              x1={padL}
              y1={padT}
              x2={padL}
              y2={H - padB}
              stroke="#64748b"
              strokeWidth="2"
            />

            {/* Launch platform if y0 > 0 */}
            {y0 > 0 && (
              <rect
                x={padL - 12}
                y={toSy(y0)}
                width="14"
                height={H - padB - toSy(y0)}
                fill="#334155"
                rx="2"
              />
            )}

            {/* Ghost Comparison Path */}
            {ghostD && (
              <path
                d={ghostD}
                fill="none"
                stroke="#64748b"
                strokeWidth="2"
                strokeDasharray="6 5"
                opacity="0.65"
              />
            )}

            {/* Main Trajectory Curve */}
            <path
              d={pathD}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.6"
              opacity="0.9"
            />

            {/* Apex Marker */}
            {vy0 > 0 && (
              <g>
                <line
                  x1={toSx(apexX)}
                  y1={toSy(maxHeight)}
                  x2={toSx(apexX)}
                  y2={H - padB}
                  stroke="#f59e0b"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  opacity="0.55"
                />
                <circle
                  cx={toSx(apexX)}
                  cy={toSy(maxHeight)}
                  r="4"
                  fill="#f59e0b"
                />
                <text
                  x={toSx(apexX)}
                  y={toSy(maxHeight) - 10}
                  fill="#fcd34d"
                  fontSize="11"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  H={fmt(maxHeight, 1)}m
                </text>
              </g>
            )}

            {/* Landing Marker */}
            <circle cx={toSx(range)} cy={H - padB} r="4.5" fill="#10b981" />
            <text
              x={Math.min(W - padR - 20, toSx(range))}
              y={H - padB - 10}
              fill="#6ee7b7"
              fontSize="11"
              textAnchor="middle"
              fontFamily="monospace"
            >
              R={fmt(range, 1)}m
            </text>

            {/* Velocity Vectors at current position */}
            {showVectors && (
              <g>
                {/* vx */}
                <line
                  x1={bx}
                  y1={by}
                  x2={bx + curVx * vecScale}
                  y2={by}
                  stroke="#34d399"
                  strokeWidth="2"
                  markerEnd="url(#arrGreen)"
                />
                {/* vy */}
                {Math.abs(curVy) > 0.3 && (
                  <line
                    x1={bx}
                    y1={by}
                    x2={bx}
                    y2={by - curVy * vecScale}
                    stroke="#fbbf24"
                    strokeWidth="2"
                    markerEnd="url(#arrAmber)"
                  />
                )}
                {/* total v */}
                <line
                  x1={bx}
                  y1={by}
                  x2={bx + curVx * vecScale}
                  y2={by - curVy * vecScale}
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  markerEnd="url(#arrBlue)"
                />
              </g>
            )}

            {/* Projectile Body */}
            <circle
              cx={bx}
              cy={by}
              r="7"
              fill="#ffffff"
              stroke="#0284c7"
              strokeWidth="3"
            />
          </svg>
        </div>

        {/* Playback Controls + Time Scrubber */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (clampedTime >= totalFlightTime - 0.01) {
                    setSimTime(0);
                  }
                  setIsPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>توقف</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>پرتاب</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSimTime((t) =>
                    Math.min(totalFlightTime, t + totalFlightTime / 15)
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
                <span>گام بعدی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSimTime(0);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showVectors}
                  onChange={(e) => setShowVectors(e.target.checked)}
                  className="accent-[#0F4C81]"
                />
                <span>نمایش بردارها</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={slowMotion}
                  onChange={(e) => setSlowMotion(e.target.checked)}
                  className="accent-[#0F4C81]"
                />
                <span>حرکت آهسته</span>
              </label>
            </div>
          </div>

          <div className="flex items-center gap-3" dir="ltr">
            <span className="text-xs font-mono text-slate-500 tabular-nums w-16">
              t={fmt(clampedTime, 2)}s
            </span>
            <input
              type="range"
              min={0}
              max={totalFlightTime || 1}
              step={0.01}
              value={clampedTime}
              onChange={(e) => {
                setIsPlaying(false);
                setSimTime(Number(e.target.value));
              }}
              className="flex-1 accent-[#0F4C81] cursor-pointer"
            />
            <span className="text-xs font-mono text-slate-500 tabular-nums w-16 text-right">
              T={fmt(totalFlightTime, 2)}s
            </span>
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">برد افقی (R)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(range, 2)} m
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">اوج ارتفاع (H)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(maxHeight, 2)} m
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">مختصات لحظه‌ای</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              ({fmt(curX, 1)}, {fmt(curY, 1)}) m
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">تندی لحظه‌ای |v|</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(curSpeed, 2)} m/s
            </div>
          </div>
        </div>
      </div>

      {/* Control & Formula Deck (5/12 ~ 40%) */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              پارامترهای آزمایش
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              مقادیر را تغییر دهید و اثر زاویه ۴۵ درجه یا تغییر گرانش را زنده ببینید.
            </p>
          </div>

          <div className="space-y-4">
            <SliderRow
              label="سرعت اولیه"
              symbol="v₀"
              value={v0}
              unit="m/s"
              min={5}
              max={60}
              step={1}
              onChange={(val) => {
                setV0(val);
                setSimTime(0);
              }}
            />
            <SliderRow
              label="زاویه پرتاب"
              symbol="θ"
              value={angleDeg}
              unit="°"
              min={5}
              max={85}
              step={1}
              onChange={(val) => {
                setAngleDeg(val);
                setSimTime(0);
              }}
            />
            <SliderRow
              label="ارتفاع اولیه"
              symbol="y₀"
              value={y0}
              unit="m"
              min={0}
              max={40}
              step={1}
              onChange={(val) => {
                setY0(val);
                setSimTime(0);
              }}
            />
            <SliderRow
              label="شتاب گرانش"
              symbol="g"
              value={gravity}
              unit="m/s²"
              min={1.6}
              max={24.8}
              step={0.1}
              onChange={(val) => {
                setGravity(val);
                setSimTime(0);
              }}
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-600 block">
              انتخاب سریع سیاره (گرانش):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "زمین (9.81)", g: 9.81 },
                { label: "ماه (1.62)", g: 1.62 },
                { label: "مریخ (3.71)", g: 3.71 },
                { label: "مشتری (24.8)", g: 24.8 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    saveGhostAndReset();
                    setGravity(p.g);
                  }}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                    Math.abs(gravity - p.g) < 0.15
                      ? "bg-[#0F4C81] text-white border-[#0F4C81]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <span className="text-xs font-bold text-slate-800 block">
              معادلات زنده حرکت پرتابی:
            </span>
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
              <AcademicMarkdown
                content={`$$x(t) = (${fmt(vx0, 1)})\,t, \\quad y(t) = ${fmt(y0, 0)} + (${fmt(vy0, 1)})\,t - ${fmt(0.5 * gravity, 2)}\,t^2$$`}
              />
              <AcademicMarkdown
                content={`$$v_x = ${fmt(curVx, 1)}\\,\\text{m/s}, \\quad v_y(t) = ${fmt(curVy, 1)}\\,\\text{m/s}$$`}
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onLaunchModule("podcast", {
                key: Date.now(),
                topic: "حرکت پرتابی و سینماتیک در دو بعد",
                textbook: "فیزیک پایه ۱ هالیدی",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>کلاس صوتی این مبحث</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onLaunchModule("exam", {
                key: Date.now(),
                topic: "حرکت پرتابی در دو بعد",
                textbook: "فیزیک پایه ۱ هالیدی",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>آزمون این مبحث</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. INCLINED PLANE & FRICTION FBD LAB
 * ==========================================================================*/
function InclinedPlaneLab({
  onLaunchModule,
}: {
  onLaunchModule: InteractiveScienceLabProps["onLaunchModule"];
}) {
  const [thetaDeg, setThetaDeg] = useState(30);
  const [mass, setMass] = useState(5);
  const [muS, setMuS] = useState(0.45);
  const [muK, setMuK] = useState(0.3);
  const [g, setG] = useState(9.81);

  const [isPlaying, setIsPlaying] = useState(false);
  const [slideDist, setSlideDist] = useState(0); // meters along ramp (0..10)
  const [slideVel, setSlideVel] = useState(0);

  const rad = (thetaDeg * Math.PI) / 180;
  const weight = mass * g;
  const fParallel = weight * Math.sin(rad);
  const normal = weight * Math.cos(rad);
  const maxStaticF = muS * normal;
  const kineticF = muK * normal;
  const criticalAngleDeg = (Math.atan(muS) * 180) / Math.PI;

  const isSliding = fParallel > maxStaticF + 1e-6;
  const frictionForce = isSliding ? kineticF : fParallel;
  const netForce = isSliding ? Math.max(0, fParallel - kineticF) : 0;
  const accel = netForce / mass;

  const maxRampLength = 10; // meters

  useEffect(() => {
    if (!isPlaying || !isSliding) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSlideVel((v) => v + accel * dt);
      setSlideDist((d) => {
        const next = d + slideVel * dt + 0.5 * accel * dt * dt;
        if (next >= maxRampLength) {
          setIsPlaying(false);
          return maxRampLength;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isSliding, accel, slideVel]);

  // SVG Geometry for ramp
  const W = 720;
  const H = 400;
  const baseRightX = 630;
  const baseY = 345;
  const rampLenPx = 460;
  const topX = baseRightX - rampLenPx * Math.cos(rad);
  const topY = baseY - rampLenPx * Math.sin(rad);

  // Block position along ramp (0 = near top, 10m = near bottom)
  const frac = 0.14 + (slideDist / maxRampLength) * 0.72;
  const bx = topX + (baseRightX - topX) * frac;
  const by = topY + (baseY - topY) * frac;

  // Center of block offset perpendicular to ramp
  const boxH = 38;
  const boxW = 54;
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);
  const cx = bx + nx * (boxH / 2);
  const cy = by + ny * (boxH / 2);

  // Down-ramp unit vector
  const tx = Math.cos(rad);
  const ty = Math.sin(rad);

  // Force arrow lengths (scaled nicely for visibility)
  const fScale = 1.65;
  const clampLen = (len: number) => Math.max(24, Math.min(125, len));
  const lenMg = clampLen(weight * fScale);
  const lenN = clampLen(normal * fScale);
  const lenPar = clampLen(fParallel * fScale);
  const lenFric = frictionForce > 0.05 ? clampLen(frictionForce * fScale) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              شبیه‌ساز سطح شیب‌دار و نمودار جسم آزاد (FBD)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              زاویه آستانه لغزش θc = arctan(μs) را پیدا کنید و تغییر نیروهای اصطکاک ایستایی و جنبشی را ببینید.
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              isSliding ? "text-amber-700" : "text-emerald-700"
            }`}
          >
            {isSliding ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isSliding
                ? "در حال لغزش (اصطکاک جنبشی)"
                : "ساکن در تعادل (اصطکاک ایستایی)"}
            </span>
          </div>
        </div>

        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto block select-none"
          >
            <defs>
              <marker id="fWhite" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#f8fafc" />
              </marker>
              <marker id="fSky" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
              </marker>
              <marker id="fAmber" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#fbbf24" />
              </marker>
              <marker id="fRed" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#f87171" />
              </marker>
              <marker id="fEmerald" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#34d399" />
              </marker>
            </defs>

            {/* Ground line */}
            <line x1="40" y1={baseY} x2="680" y2={baseY} stroke="#475569" strokeWidth="2.5" />

            {/* Ramp triangle */}
            <polygon
              points={`${topX},${topY} ${baseRightX},${baseY} ${topX},${baseY}`}
              fill="#1e293b"
              stroke="#64748b"
              strokeWidth="2"
            />

            {/* Angle arc */}
            <path
              d={`M ${baseRightX - 56} ${baseY} A 56 56 0 0 1 ${
                baseRightX - 56 * Math.cos(rad)
              } ${baseY - 56 * Math.sin(rad)}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <text
              x={baseRightX - 78}
              y={baseY - 12}
              fill="#7dd3fc"
              fontSize="12"
              fontFamily="monospace"
            >
              θ={thetaDeg}°
            </text>

            {/* Sliding Block */}
            <g transform={`translate(${bx},${by}) rotate(${thetaDeg})`}>
              <rect
                x={-boxW / 2}
                y={-boxH}
                width={boxW}
                height={boxH}
                rx="5"
                fill="#0f4c81"
                stroke="#7dd3fc"
                strokeWidth="2"
              />
              <text
                x="0"
                y={-boxH / 2 + 4}
                fill="#ffffff"
                fontSize="12"
                fontWeight="bold"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {mass}kg
              </text>
            </g>

            {/* Free-Body Diagram Vectors from block center (cx, cy) */}
            {/* Normal force N */}
            <line
              x1={cx}
              y1={cy}
              x2={cx + nx * lenN}
              y2={cy + ny * lenN}
              stroke="#34d399"
              strokeWidth="2.6"
              markerEnd="url(#fEmerald)"
            />
            <text
              x={cx + nx * (lenN + 14)}
              y={cy + ny * (lenN + 14)}
              fill="#6ee7b7"
              fontSize="12"
              fontWeight="bold"
              textAnchor="middle"
              fontFamily="monospace"
            >
              N={fmt(normal, 1)}N
            </text>

            {/* Weight mg straight down */}
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy + lenMg}
              stroke="#f8fafc"
              strokeWidth="2.4"
              strokeDasharray="5 3"
              markerEnd="url(#fWhite)"
            />
            <text
              x={cx - 8}
              y={cy + lenMg + 14}
              fill="#f8fafc"
              fontSize="11.5"
              textAnchor="end"
              fontFamily="monospace"
            >
              mg={fmt(weight, 1)}N
            </text>

            {/* mg sin(theta) down the ramp */}
            <line
              x1={cx}
              y1={cy}
              x2={cx + tx * lenPar}
              y2={cy + ty * lenPar}
              stroke="#fbbf24"
              strokeWidth="2.6"
              markerEnd="url(#fAmber)"
            />
            <text
              x={cx + tx * (lenPar + 16)}
              y={cy + ty * (lenPar + 16) + 12}
              fill="#fcd34d"
              fontSize="11.5"
              textAnchor="middle"
              fontFamily="monospace"
            >
              mg·sinθ={fmt(fParallel, 1)}N
            </text>

            {/* Friction force up the ramp */}
            {lenFric > 0 && (
              <>
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx - tx * lenFric}
                  y2={cy - ty * lenFric}
                  stroke="#f87171"
                  strokeWidth="2.6"
                  markerEnd="url(#fRed)"
                />
                <text
                  x={cx - tx * (lenFric + 16)}
                  y={cy - ty * (lenFric + 16) - 6}
                  fill="#fca5a5"
                  fontSize="11.5"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {isSliding ? "fk" : "fs"}={fmt(frictionForce, 1)}N
                </text>
              </>
            )}

            <circle cx={cx} cy={cy} r="3.5" fill="#ffffff" />
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isSliding}
              onClick={() => {
                if (slideDist >= maxRampLength - 0.05) {
                  setSlideDist(0);
                  setSlideVel(0);
                }
                setIsPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-45 cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>توقف لغزش</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>رهاسازی جسم</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setSlideDist(0);
                setSlideVel(0);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازگشت به بالای سطح</span>
            </button>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums" dir="ltr">
            x={fmt(slideDist, 2)} m · v={fmt(slideVel, 2)} m/s
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">شتاب لغزش (a)</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              {fmt(accel, 2)} m/s²
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">زاویه آستانه (θc)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(criticalAngleDeg, 1)}°
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">نیروی عمودی (N)</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(normal, 1)} N
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">نیروی اصطکاک</div>
            <div className="text-sm font-bold font-mono text-red-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(frictionForce, 1)} N
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              کنترل پارامترهای سطح شیب‌دار
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              اگر θ از θc بزرگ‌تر شود، جسم بر اصطکاک ایستایی غلبه کرده و شتاب می‌گیرد.
            </p>
          </div>

          <div className="space-y-4">
            <SliderRow
              label="زاویه شیب"
              symbol="θ"
              value={thetaDeg}
              unit="°"
              min={5}
              max={60}
              step={1}
              onChange={(val) => {
                setThetaDeg(val);
                setIsPlaying(false);
                setSlideDist(0);
                setSlideVel(0);
              }}
            />
            <SliderRow
              label="جرم جسم"
              symbol="m"
              value={mass}
              unit="kg"
              min={1}
              max={20}
              step={0.5}
              onChange={setMass}
            />
            <SliderRow
              label="ضریب اصطکاک ایستایی"
              symbol="μs"
              value={muS}
              unit=""
              min={0}
              max={1}
              step={0.05}
              onChange={(val) => {
                setMuS(val);
                if (muK > val) setMuK(val);
              }}
            />
            <SliderRow
              label="ضریب اصطکاک جنبشی"
              symbol="μk"
              value={muK}
              unit=""
              min={0}
              max={muS}
              step={0.05}
              onChange={setMuK}
            />
            <SliderRow
              label="شتاب گرانش"
              symbol="g"
              value={g}
              unit="m/s²"
              min={1.6}
              max={20}
              step={0.1}
              onChange={setG}
            />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <span className="text-xs font-bold text-slate-800 block">
              روابط دینامیک نیوتن روی محور شیب:
            </span>
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
              <AcademicMarkdown
                content={`$$N = mg\\cos\\theta = ${fmt(normal, 1)}\\,\\text{N}, \\quad f_{s,\\max} = \\mu_s N = ${fmt(maxStaticF, 1)}\\,\\text{N}$$`}
              />
              <AcademicMarkdown
                content={
                  isSliding
                    ? `$$a = g(\\sin\\theta - \\mu_k\\cos\\theta) = ${fmt(accel, 2)}\\,\\text{m/s}^2$$`
                    : `$$mg\\sin\\theta = ${fmt(fParallel, 1)}\\,\\text{N} \\le f_{s,\\max} \\Rightarrow a = 0$$`
                }
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onLaunchModule("podcast", {
                key: Date.now(),
                topic: "قوانین نیوتن، اصطکاک ایستایی و جنبشی و سطح شیب‌دار",
                textbook: "فیزیک پایه ۱ هالیدی",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>کلاس صوتی این مبحث</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onLaunchModule("exam", {
                key: Date.now(),
                topic: "قوانین نیوتن و اصطکاک روی سطح شیب‌دار",
                textbook: "فیزیک پایه ۱ هالیدی",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>آزمون این مبحث</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. SERIES RLC TRANSIENT CIRCUIT LAB (Sadiku Circuits)
 * ==========================================================================*/
function RlcCircuitLab({
  onLaunchModule,
}: {
  onLaunchModule: InteractiveScienceLabProps["onLaunchModule"];
}) {
  const [R, setR] = useState(12); // Ohms
  const [LmH, setLmH] = useState(50); // mH
  const [CuF, setCuF] = useState(100); // uF
  const [V0, setV0] = useState(10); // Volts
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const L = LmH * 1e-3;
  const C = CuF * 1e-6;
  const alpha = R / (2 * L);
  const omega0 = 1 / Math.sqrt(L * C);
  const zeta = alpha / omega0;
  const rCritical = 2 * Math.sqrt(L / C);

  const regime: "undamped" | "underdamped" | "critical" | "overdamped" =
    R < 0.05
      ? "undamped"
      : Math.abs(zeta - 1) < 0.03
      ? "critical"
      : zeta < 1
      ? "underdamped"
      : "overdamped";

  const regimeLabel =
    regime === "undamped"
      ? "نوسانگر خالص LC (بدون میرایی)"
      : regime === "underdamped"
      ? "زیرمیرا · نوسانی میراشونده (α < ω₀)"
      : regime === "critical"
      ? "میرایی بحرانی · سریع‌ترین نشست (α = ω₀)"
      : "فرامیرا · بدون نوسان (α > ω₀)";

  // Choose an informative time span based on omega0 & alpha
  const tMaxMs = useMemo(() => {
    const periodSec = (2 * Math.PI) / omega0;
    const spanSec = Math.max(periodSec * 4, Math.min(0.12, 6 / Math.max(alpha, omega0 * 0.25)));
    return Math.max(4, Math.min(120, Math.round(spanSec * 1000)));
  }, [alpha, omega0]);

  const samples = useMemo(() => {
    const count = 220;
    const pts: Array<{ tMs: number; vC: number; iMa: number }> = [];
    const tMaxSec = tMaxMs / 1000;

    for (let k = 0; k <= count; k++) {
      const t = (tMaxSec * k) / count;
      let vC = 0;
      let iAmp = 0;

      if (regime === "undamped") {
        vC = V0 * Math.cos(omega0 * t);
        iAmp = C * V0 * omega0 * Math.sin(omega0 * t);
      } else if (regime === "underdamped") {
        const wd = Math.sqrt(Math.max(1e-6, omega0 * omega0 - alpha * alpha));
        const env = Math.exp(-alpha * t);
        vC = V0 * env * (Math.cos(wd * t) + (alpha / wd) * Math.sin(wd * t));
        // i(t) = -C dvC/dt = (V0 / (L * wd)) * e^(-alpha t) * sin(wd t)
        iAmp = (V0 / (L * wd)) * env * Math.sin(wd * t);
      } else if (regime === "critical") {
        const env = Math.exp(-alpha * t);
        vC = V0 * env * (1 + alpha * t);
        iAmp = (V0 / L) * t * env;
      } else {
        const root = Math.sqrt(Math.max(1e-6, alpha * alpha - omega0 * omega0));
        const s1 = -alpha + root;
        const s2 = -alpha - root;
        const a1 = (V0 * s2) / (s2 - s1);
        const a2 = (-V0 * s1) / (s2 - s1);
        vC = a1 * Math.exp(s1 * t) + a2 * Math.exp(s2 * t);
        iAmp = -C * (a1 * s1 * Math.exp(s1 * t) + a2 * s2 * Math.exp(s2 * t));
      }

      pts.push({ tMs: t * 1000, vC, iMa: iAmp * 1000 });
    }
    return pts;
  }, [tMaxMs, regime, V0, omega0, alpha, L, C]);

  const maxI = useMemo(
    () => Math.max(10, ...samples.map((s) => Math.abs(s.iMa))),
    [samples]
  );

  const W = 720;
  const H = 370;
  const padL = 54;
  const padR = 54;
  const padT = 28;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const midY = padT + plotH / 2;

  const toSx = (tMs: number) => padL + (tMs / tMaxMs) * plotW;
  const toSyV = (v: number) => midY - (v / (V0 * 1.15)) * (plotH / 2);
  const toSyI = (iMa: number) => midY - (iMa / (maxI * 1.15)) * (plotH / 2);

  const vPath = samples
    .map(
      (p, i) => `${i === 0 ? "M" : "L"}${toSx(p.tMs).toFixed(1)},${toSyV(p.vC).toFixed(1)}`
    )
    .join(" ");

  const iPath = samples
    .map(
      (p, i) => `${i === 0 ? "M" : "L"}${toSx(p.tMs).toFixed(1)},${toSyI(p.iMa).toFixed(1)}`
    )
    .join(" ");

  const hovered = hoverIdx !== null ? samples[hoverIdx] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              اسیلوسکوپ پاسخ طبیعی مدار سری RLC
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              منحنی آبی: ولتاژ خازن vC(t) · منحنی سبز خط‌چین: جریان مدار i(t) · موس را روی نمودار حرکت دهید
            </p>
          </div>
          <span
            className={`text-xs font-bold ${
              regime === "critical"
                ? "text-emerald-700"
                : regime === "underdamped" || regime === "undamped"
                ? "text-[#0F4C81]"
                : "text-amber-700"
            }`}
          >
            {regimeLabel}
          </span>
        </div>

        {/* Oscilloscope SVG */}
        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto block select-none cursor-crosshair"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * W;
              const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
              setHoverIdx(Math.round(ratio * (samples.length - 1)));
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Horizontal grid */}
            {[-1, -0.5, 0, 0.5, 1].map((frac) => {
              const y = midY - frac * (plotH / 2) * (1 / 1.15);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke={frac === 0 ? "#475569" : "#1e293b"}
                    strokeWidth={frac === 0 ? "1.6" : "1"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    fill="#7dd3fc"
                    fontSize="10.5"
                    textAnchor="end"
                    fontFamily="monospace"
                  >
                    {fmt(frac * V0, 1)}V
                  </text>
                  <text
                    x={W - padR + 8}
                    y={y + 4}
                    fill="#6ee7b7"
                    fontSize="10.5"
                    textAnchor="start"
                    fontFamily="monospace"
                  >
                    {fmt(frac * maxI, 0)}mA
                  </text>
                </g>
              );
            })}

            {/* Vertical time grid */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const x = padL + f * plotW;
              return (
                <g key={f}>
                  <line x1={x} y1={padT} x2={x} y2={H - padB} stroke="#1e293b" strokeWidth="1" />
                  <text
                    x={x}
                    y={H - padB + 18}
                    fill="#94a3b8"
                    fontSize="11"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {fmt(f * tMaxMs, 1)}ms
                  </text>
                </g>
              );
            })}

            {/* Waveforms */}
            <path d={iPath} fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="5 4" opacity="0.85" />
            <path d={vPath} fill="none" stroke="#38bdf8" strokeWidth="2.8" />

            {/* Hover crosshair */}
            {hovered && (
              <g>
                <line
                  x1={toSx(hovered.tMs)}
                  y1={padT}
                  x2={toSx(hovered.tMs)}
                  y2={H - padB}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx={toSx(hovered.tMs)} cy={toSyV(hovered.vC)} r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx={toSx(hovered.tMs)} cy={toSyI(hovered.iMa)} r="4.5" fill="#34d399" stroke="#ffffff" strokeWidth="1.5" />
                <rect
                  x={Math.min(W - padR - 175, Math.max(padL + 8, toSx(hovered.tMs) + 10))}
                  y={padT + 8}
                  width="165"
                  height="56"
                  rx="8"
                  fill="#0f172a"
                  stroke="#334155"
                />
                <text
                  x={Math.min(W - padR - 175, Math.max(padL + 8, toSx(hovered.tMs) + 10)) + 10}
                  y={padT + 25}
                  fill="#cbd5e1"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  t = {fmt(hovered.tMs, 2)} ms
                </text>
                <text
                  x={Math.min(W - padR - 175, Math.max(padL + 8, toSx(hovered.tMs) + 10)) + 10}
                  y={padT + 41}
                  fill="#7dd3fc"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  vC = {fmt(hovered.vC, 2)} V
                </text>
                <text
                  x={Math.min(W - padR - 175, Math.max(padL + 8, toSx(hovered.tMs) + 10)) + 10}
                  y={padT + 56}
                  fill="#6ee7b7"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  i = {fmt(hovered.iMa, 1)} mA
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">ضریب میرایی (α)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(alpha, 1)} rad/s
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">فرکانس تشدید (ω₀)</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              {fmt(omega0, 1)} rad/s
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">نسبت میرایی (ζ)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(zeta, 2)}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">مقاومت بحرانی (Rc)</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(rCritical, 1)} Ω
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              مقادیر المان‌های مدار RLC
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              مقاومت R را حول مقدار بحرانی {fmt(rCritical, 1)} اهم تغییر دهید تا گذار بین سه رژیم را ببینید.
            </p>
          </div>

          <div className="space-y-4">
            <SliderRow label="مقاومت" symbol="R" value={R} unit="Ω" min={0} max={120} step={0.5} onChange={setR} />
            <SliderRow label="اندوکتانس سلف" symbol="L" value={LmH} unit="mH" min={5} max={200} step={5} onChange={setLmH} />
            <SliderRow label="ظرفیت خازن" symbol="C" value={CuF} unit="μF" min={10} max={400} step={10} onChange={setCuF} />
            <SliderRow label="ولتاژ اولیه خازن" symbol="V₀" value={V0} unit="V" min={2} max={24} step={1} onChange={setV0} />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-600 block">
              حالت‌های استاندارد آزمایش:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "زیرمیرا", r: Math.round(rCritical * 0.25 * 2) / 2 },
                { label: "میرایی بحرانی", r: Math.round(rCritical * 2) / 2 },
                { label: "فرامیرا", r: Math.min(120, Math.round(rCritical * 1.9 * 2) / 2) },
                { label: "نوسانگر LC", r: 0 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setR(preset.r)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <span className="text-xs font-bold text-slate-800 block">
              معادله مشخصه و پاسخ تحلیلی:
            </span>
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
              <AcademicMarkdown
                content={`$$\\alpha = \\frac{R}{2L} = ${fmt(alpha, 1)}, \\quad \\omega_0 = \\frac{1}{\\sqrt{LC}} = ${fmt(omega0, 1)}$$`}
              />
              <AcademicMarkdown
                content={`$$s^2 + 2\\alpha s + \\omega_0^2 = 0, \\quad R_c = 2\\sqrt{\\frac{L}{C}} = ${fmt(rCritical, 1)}\\,\\Omega$$`}
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onLaunchModule("podcast", {
                key: Date.now(),
                topic: "پاسخ طبیعی و گذرا در مدارهای مرتبه دوم RLC",
                textbook: "مبانی مدارهای الکتریکی سادیکو",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/8 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>کلاس صوتی مدار RLC</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onLaunchModule("exam", {
                key: Date.now(),
                topic: "مدارهای مرتبه دوم RLC و پاسخ گذرا",
                textbook: "مبانی مدارهای الکتریکی سادیکو",
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>آزمون مدار RLC</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * MAIN LAB SHELL — 10-LAB UNIVERSITY PHYSICS & MATHEMATICS SUITE
 * ==========================================================================*/
interface LabCatalogItem {
  id: LabMode;
  category: "physics" | "math";
  label: string;
  course: string;
  icon: typeof Compass;
  prefetch?: () => Promise<unknown>;
}

const LAB_CATALOG: LabCatalogItem[] = [
  // Physics (6 labs)
  {
    id: "projectile",
    category: "physics",
    label: "حرکت پرتابی",
    course: "فیزیک پایه ۱",
    icon: Compass,
  },
  {
    id: "incline",
    category: "physics",
    label: "سطح شیب‌دار و اصطکاک",
    course: "مکانیک کلاسیک",
    icon: Activity,
  },
  {
    id: "oscillator",
    category: "physics",
    label: "نوسانگر میرا و آونگ",
    course: "نوسان و فضای فاز",
    icon: Waves,
    prefetch: loadOscillatorLab,
  },
  {
    id: "electrostatics",
    category: "physics",
    label: "میدان و پتانسیل الکتریکی",
    course: "فیزیک ۲ · الکترومغناطیس",
    icon: Zap,
    prefetch: loadElectrostaticsLab,
  },
  {
    id: "optics",
    category: "physics",
    label: "اپتیک هندسی و عدسی‌ها",
    course: "نورشناسی و پرتویابی",
    icon: Eye,
    prefetch: loadOpticsLab,
  },
  {
    id: "rlc",
    category: "physics",
    label: "مدار سری RLC و رزونانس",
    course: "مدارهای الکتریکی",
    icon: Cpu,
  },
  // Mathematics (4 labs)
  {
    id: "calculus",
    category: "math",
    label: "حسابان، تیلور و انتگرال",
    course: "ریاضی عمومی ۱ و ۲",
    icon: TrendingUp,
    prefetch: loadAdvancedCalculusLab,
  },
  {
    id: "linear_algebra",
    category: "math",
    label: "نگاشت ماتریسی و مقادیر ویژه",
    course: "جبر خطی دانشگاهی",
    icon: Grid2x2,
    prefetch: loadLinearAlgebraLab,
  },
  {
    id: "ode",
    category: "math",
    label: "میدان شیب و معادلات دیفرانسیل",
    course: "معادلات دیفرانسیل",
    icon: GitBranch,
    prefetch: loadOdeSlopeFieldLab,
  },
  {
    id: "fourier",
    category: "math",
    label: "سری فوریه و طیف هارمونیک",
    course: "ریاضیات مهندسی",
    icon: AudioWaveform,
    prefetch: loadFourierWaveLab,
  },
];

function LabLoadingFallback() {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="w-6 h-6 animate-spin text-[#0F4C81]" />
      <span className="text-xs font-semibold">در حال آماده‌سازی میز آزمایشگاه...</span>
    </div>
  );
}

export function InteractiveScienceLab({
  onLaunchModule,
}: InteractiveScienceLabProps) {
  const [category, setCategory] = useState<LabCategory>("all");
  const [activeLab, setActiveLab] = useState<LabMode>("oscillator");

  const visibleLabs = useMemo(() => {
    if (category === "all") return LAB_CATALOG;
    return LAB_CATALOG.filter((item) => item.category === category);
  }, [category]);

  const activeMeta = useMemo(
    () => LAB_CATALOG.find((item) => item.id === activeLab) ?? LAB_CATALOG[0],
    [activeLab]
  );

  const handleCategoryChange = (nextCat: LabCategory) => {
    setCategory(nextCat);
    if (nextCat !== "all") {
      const currentItem = LAB_CATALOG.find((item) => item.id === activeLab);
      if (currentItem && currentItem.category !== nextCat) {
        const firstInCat = LAB_CATALOG.find((item) => item.category === nextCat);
        if (firstInCat) setActiveLab(firstInCat.id);
      }
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              آزمایشگاه تعاملی و شبیه‌ساز تخصصی ریاضی و فیزیک
            </h2>
            <p className="text-sm text-slate-600">
              ۱۰ میز آزمایشگاه دانشگاهی با محاسبات زنده، کشیدن بردارها و ذرات روی صفحه، معادلات لحظه‌ای و خروجی جدول داده‌ها (کاملاً سریع و آفلاین).
            </p>
          </div>

          {/* Category segmented filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            {(
              [
                ["all", "همه (۱۰)"],
                ["physics", "فیزیک دانشگاهی (۶)"],
                ["math", "ریاضیات دانشگاهی (۴)"],
              ] as Array<[LabCategory, string]>
            ).map(([catId, label]) => (
              <button
                key={catId}
                type="button"
                onClick={() => handleCategoryChange(catId)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  category === catId
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 10-Lab Interactive Switcher Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {visibleLabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeLab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveLab(tab.id)}
                onMouseEnter={() => tab.prefetch?.()}
                onTouchStart={() => tab.prefetch?.()}
                className={`text-right p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                  isActive
                    ? "bg-[#0F4C81]/6 border-[#0F4C81] text-[#0F4C81]"
                    : "bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100/80 hover:border-slate-300"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isActive
                      ? "bg-[#0F4C81] text-white"
                      : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold leading-snug truncate">
                    {tab.label}
                  </span>
                  <span className="block text-[10px] text-slate-500 mt-0.5 truncate">
                    {tab.course}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Active bench indicator bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            میز فعال:{" "}
            <strong className="text-slate-800">{activeMeta.label}</strong>{" "}
            · {activeMeta.course}
          </span>
          <button
            type="button"
            onClick={() =>
              onLaunchModule("graphing", {
                key: Date.now(),
                topic: "رسم نمودار چندمنحنی",
                textbook: "حساب دیفرانسیل و انتگرال توماس",
              })
            }
            className="text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
          >
            باز کردن سیستم رسم نمودار چندمنحنی ←
          </button>
        </div>
      </section>

      <Suspense fallback={<LabLoadingFallback />}>
        {activeLab === "projectile" && (
          <ProjectileLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "incline" && (
          <InclinedPlaneLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "oscillator" && (
          <OscillatorLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "electrostatics" && (
          <ElectrostaticsLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "optics" && (
          <OpticsLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "rlc" && (
          <RlcCircuitLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "calculus" && (
          <AdvancedCalculusLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "linear_algebra" && (
          <LinearAlgebraLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "ode" && (
          <OdeSlopeFieldLab onLaunchModule={onLaunchModule} />
        )}
        {activeLab === "fourier" && (
          <FourierWaveLab onLaunchModule={onLaunchModule} />
        )}
      </Suspense>
    </div>
  );
}
