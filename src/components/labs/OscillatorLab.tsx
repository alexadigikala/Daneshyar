import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import {
  downloadCsvFile,
  fmt,
  LabActionFooter,
  LabModuleProps,
  LabSliderRow,
} from "./labShared";

type OscSystem = "spring" | "pendulum";

interface TraceSample {
  t: number;
  x: number;
  v: number;
  ke: number;
  pe: number;
}

export function OscillatorLab({ onLaunchModule }: LabModuleProps) {
  const [system, setSystem] = useState<OscSystem>("spring");
  const [mass, setMass] = useState(1.5);
  const [stiffness, setStiffness] = useState(24); // k (N/m) for spring OR length*10 for pendulum
  const [pendLength, setPendLength] = useState(1.4); // meters
  const [damping, setDamping] = useState(0.35);
  const [driveAmp, setDriveAmp] = useState(0);
  const [driveFreq, setDriveFreq] = useState(4.0);
  const [xInit, setXInit] = useState(1.2); // meters or radians

  const [isPlaying, setIsPlaying] = useState(true);
  const [viewMode, setViewMode] = useState<"time" | "phase">("time");

  const stateRef = useRef({ t: 0, x: 1.2, v: 0 });
  const traceRef = useRef<TraceSample[]>([]);
  const [renderTick, setRenderTick] = useState(0);

  const g = 9.81;
  const omega0 =
    system === "spring" ? Math.sqrt(stiffness / mass) : Math.sqrt(g / pendLength);
  const periodT = (2 * Math.PI) / omega0;
  const dampingRatio =
    system === "spring"
      ? damping / (2 * Math.sqrt(stiffness * mass))
      : damping / (2 * omega0);

  const resetSimulation = (overrideX?: number) => {
    const startX = overrideX ?? xInit;
    stateRef.current = { t: 0, x: startX, v: 0 };
    traceRef.current = [];
    setRenderTick((n) => n + 1);
  };

  useEffect(() => {
    resetSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system, xInit]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();

    const accelFn = (t: number, x: number, v: number) => {
      if (system === "spring") {
        const drive = driveAmp * Math.cos(driveFreq * t);
        return (-stiffness * x - damping * v + drive) / mass;
      }
      const driveTorque = (driveAmp / (mass * pendLength)) * Math.cos(driveFreq * t);
      return -(g / pendLength) * Math.sin(x) - damping * v + driveTorque;
    };

    const tick = (now: number) => {
      const frameDt = Math.min(0.032, (now - last) / 1000);
      last = now;

      // RK4 sub-stepping for rock-solid energy conservation
      const subSteps = 4;
      const h = frameDt / subSteps;
      let { t, x, v } = stateRef.current;

      for (let s = 0; s < subSteps; s++) {
        const k1x = v;
        const k1v = accelFn(t, x, v);

        const k2x = v + 0.5 * h * k1v;
        const k2v = accelFn(t + 0.5 * h, x + 0.5 * h * k1x, v + 0.5 * h * k1v);

        const k3x = v + 0.5 * h * k2v;
        const k3v = accelFn(t + 0.5 * h, x + 0.5 * h * k2x, v + 0.5 * h * k2v);

        const k4x = v + h * k3v;
        const k4v = accelFn(t + h, x + h * k3x, v + h * k3v);

        x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        t += h;
      }

      // Guard numerical blowup on extreme resonance
      if (Math.abs(x) > 12 || !Number.isFinite(x)) {
        x = Math.sign(x || 1) * 12;
        v = 0;
      }

      stateRef.current = { t, x, v };
      const ke =
        system === "spring"
          ? 0.5 * mass * v * v
          : 0.5 * mass * pendLength * pendLength * v * v;
      const pe =
        system === "spring"
          ? 0.5 * stiffness * x * x
          : mass * g * pendLength * (1 - Math.cos(x));

      const buf = traceRef.current;
      buf.push({ t, x, v, ke, pe });
      if (buf.length > 260) buf.shift();

      setRenderTick((n) => (n + 1) % 100000);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, system, mass, stiffness, pendLength, damping, driveAmp, driveFreq]);

  const cur = stateRef.current;
  const trace = traceRef.current;
  const curKE =
    system === "spring"
      ? 0.5 * mass * cur.v * cur.v
      : 0.5 * mass * pendLength * pendLength * cur.v * cur.v;
  const curPE =
    system === "spring"
      ? 0.5 * stiffness * cur.x * cur.x
      : mass * g * pendLength * (1 - Math.cos(cur.x));
  const totalE = Math.max(0.01, curKE + curPE);

  // Build spring coils SVG path
  const springCoilPath = useMemo(() => {
    const startX = 28;
    const eqX = 168;
    const blockLeft = Math.max(70, Math.min(275, eqX + cur.x * 42));
    const coils = 11;
    const span = blockLeft - startX - 16;
    const step = span / coils;
    let d = `M ${startX} 130 L ${startX + 8} 130`;
    for (let i = 0; i < coils; i++) {
      const x1 = startX + 8 + i * step + step * 0.25;
      const x2 = startX + 8 + i * step + step * 0.75;
      d += ` L ${x1.toFixed(1)} 108 L ${x2.toFixed(1)} 152`;
    }
    d += ` L ${blockLeft.toFixed(1)} 130`;
    return { d, blockLeft };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderTick]);

  // Pendulum bob geometry
  const pendPivotX = 165;
  const pendPivotY = 46;
  const pendArmPx = 110 + pendLength * 32;
  const pendBobX = pendPivotX + pendArmPx * Math.sin(cur.x);
  const pendBobY = pendPivotY + pendArmPx * Math.cos(cur.x);

  // Scope curves (Right panel of SVG: x=335..705, y=28..236)
  const sX0 = 344;
  const sW = 352;
  const sY0 = 26;
  const sH = 210;
  const sMidY = sY0 + sH / 2;

  const maxAbsX = Math.max(
    1.5,
    ...trace.map((p) => Math.abs(p.x))
  );
  const maxAbsV = Math.max(
    2.5,
    ...trace.map((p) => Math.abs(p.v))
  );

  const timePathX =
    trace.length > 1
      ? trace
          .map((pt, i) => {
            const px = sX0 + (i / (trace.length - 1)) * sW;
            const py = sMidY - (pt.x / maxAbsX) * (sH * 0.42);
            return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(" ")
      : "";

  const timePathV =
    trace.length > 1
      ? trace
          .map((pt, i) => {
            const px = sX0 + (i / (trace.length - 1)) * sW;
            const py = sMidY - (pt.v / maxAbsV) * (sH * 0.4);
            return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(" ")
      : "";

  const phasePath =
    trace.length > 1
      ? trace
          .map((pt, i) => {
            const px = sX0 + sW / 2 + (pt.x / maxAbsX) * (sW * 0.42);
            const py = sMidY - (pt.v / maxAbsV) * (sH * 0.42);
            return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(" ")
      : "";

  const curPhaseX = sX0 + sW / 2 + (cur.x / maxAbsX) * (sW * 0.42);
  const curPhaseY = sMidY - (cur.v / maxAbsV) * (sH * 0.42);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              شبیه‌ساز نوسانگر هماهنگ، تشدید (رزونانس) و فضای فاز
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              حلگر عددی دقیق رانگه-کوتای مرتبه ۴ · مشاهده هم‌زمان مکان، سرعت، انرژی و نمودار فضای فاز
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode("time")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === "time"
                  ? "bg-white text-[#0F4C81] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              اسیلوسکوپ زمانی
            </button>
            <button
              type="button"
              onClick={() => setViewMode("phase")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === "phase"
                  ? "bg-white text-[#0F4C81] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              فضای فاز (x, v)
            </button>
          </div>
        </div>

        {/* Main Interactive Instrument Viewport */}
        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg viewBox="0 0 720 280" className="w-full h-auto block select-none">
            {/* Left Mechanical Stage */}
            <rect x="0" y="0" width="326" height="280" fill="#0B192C" />
            <line x1="326" y1="12" x2="326" y2="268" stroke="#1e293b" strokeWidth="1.5" />

            {system === "spring" ? (
              <g>
                {/* Wall */}
                <rect x="14" y="72" width="14" height="116" fill="#334155" rx="2" />
                {/* Equilibrium dashed line */}
                <line
                  x1="194"
                  y1="66"
                  x2="194"
                  y2="210"
                  stroke="#475569"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <text
                  x="194"
                  y="226"
                  fill="#94a3b8"
                  fontSize="10"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  x = 0
                </text>
                {/* Ground */}
                <line x1="14" y1="188" x2="312" y2="188" stroke="#475569" strokeWidth="2" />
                {/* Spring */}
                <path
                  d={springCoilPath.d}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                {/* Mass Block */}
                <rect
                  x={springCoilPath.blockLeft}
                  y="102"
                  width="54"
                  height="56"
                  rx="7"
                  fill="#0f4c81"
                  stroke="#7dd3fc"
                  strokeWidth="2"
                />
                <text
                  x={springCoilPath.blockLeft + 27}
                  y="134"
                  fill="#ffffff"
                  fontSize="12"
                  fontWeight="bold"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {fmt(mass, 1)}kg
                </text>
                {/* Velocity vector */}
                {Math.abs(cur.v) > 0.12 && (
                  <line
                    x1={springCoilPath.blockLeft + 27}
                    y1="92"
                    x2={
                      springCoilPath.blockLeft +
                      27 +
                      Math.max(-55, Math.min(55, cur.v * 12))
                    }
                    y2="92"
                    stroke="#34d399"
                    strokeWidth="2.5"
                  />
                )}
              </g>
            ) : (
              <g>
                {/* Ceiling & Pivot */}
                <line x1="85" y1={pendPivotY} x2="245" y2={pendPivotY} stroke="#475569" strokeWidth="3" />
                <line
                  x1={pendPivotX}
                  y1={pendPivotY}
                  x2={pendPivotX}
                  y2={pendPivotY + pendArmPx + 24}
                  stroke="#334155"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <line
                  x1={pendPivotX}
                  y1={pendPivotY}
                  x2={pendBobX}
                  y2={pendBobY}
                  stroke="#7dd3fc"
                  strokeWidth="2.5"
                />
                <circle cx={pendPivotX} cy={pendPivotY} r="4.5" fill="#94a3b8" />
                <circle
                  cx={pendBobX}
                  cy={pendBobY}
                  r="16"
                  fill="#0f4c81"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                />
                <text
                  x={pendBobX}
                  y={pendBobY + 4}
                  fill="#ffffff"
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  m
                </text>
              </g>
            )}

            {/* Right Oscilloscope / Phase Portrait */}
            <rect
              x={sX0}
              y={sY0}
              width={sW}
              height={sH}
              rx="8"
              fill="#071221"
              stroke="#1e293b"
            />
            <line
              x1={sX0}
              y1={sMidY}
              x2={sX0 + sW}
              y2={sMidY}
              stroke="#334155"
              strokeWidth="1"
            />
            {viewMode === "phase" && (
              <line
                x1={sX0 + sW / 2}
                y1={sY0}
                x2={sX0 + sW / 2}
                y2={sY0 + sH}
                stroke="#334155"
                strokeWidth="1"
              />
            )}

            {viewMode === "time" ? (
              <g>
                {timePathV && (
                  <path
                    d={timePathV}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                    opacity="0.8"
                  />
                )}
                {timePathX && (
                  <path
                    d={timePathX}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.4"
                  />
                )}
                <text x={sX0 + 10} y={sY0 + 16} fill="#38bdf8" fontSize="10.5" fontFamily="monospace">
                  {system === "spring" ? "x(t)" : "θ(t)"}
                </text>
                <text x={sX0 + 55} y={sY0 + 16} fill="#34d399" fontSize="10.5" fontFamily="monospace">
                  {system === "spring" ? "v(t)" : "ω(t)"}
                </text>
              </g>
            ) : (
              <g>
                {phasePath && (
                  <path
                    d={phasePath}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.2"
                  />
                )}
                <circle
                  cx={curPhaseX}
                  cy={curPhaseY}
                  r="5"
                  fill="#ffffff"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                />
                <text x={sX0 + 10} y={sY0 + 16} fill="#fcd34d" fontSize="10.5" fontFamily="monospace">
                  Phase Portrait (x vs v)
                </text>
              </g>
            )}

            {/* Energy Balance Bar at Bottom */}
            <text x={sX0} y={258} fill="#94a3b8" fontSize="10" fontFamily="monospace">
              K={fmt(curKE, 2)}J
            </text>
            <text x={sX0 + 105} y={258} fill="#94a3b8" fontSize="10" fontFamily="monospace">
              U={fmt(curPE, 2)}J
            </text>
            <rect x={sX0 + 195} y={248} width={156} height={11} rx="4" fill="#1e293b" />
            <rect
              x={sX0 + 195}
              y={248}
              width={Math.max(0, Math.min(156, (curKE / totalE) * 156))}
              height={11}
              rx="4"
              fill="#34d399"
            />
            <rect
              x={sX0 + 195 + Math.max(0, Math.min(156, (curKE / totalE) * 156))}
              y={248}
              width={Math.max(0, Math.min(156, (curPE / totalE) * 156))}
              height={11}
              rx="4"
              fill="#38bdf8"
            />
          </svg>
        </div>

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? "توقف" : "ادامه نوسان"}</span>
            </button>
            <button
              type="button"
              onClick={() => resetSimulation()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازنشانی</span>
            </button>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums" dir="ltr">
            t = {fmt(cur.t, 2)} s · ω₀ = {fmt(omega0, 2)} rad/s
          </span>
        </div>

        {/* Live Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">
              {system === "spring" ? "مکان لحظه‌ای x" : "زاویه θ (rad)"}
            </div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              {fmt(cur.x, 2)} {system === "spring" ? "m" : "rad"}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">دوره تناوب طبیعی T₀</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(periodT, 2)} s
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">نسبت میرایی ζ</div>
            <div className="text-sm font-bold font-mono text-amber-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(dampingRatio, 3)}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">انرژی مکانیکی کل</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(curKE + curPE, 2)} J
            </div>
          </div>
        </div>
      </div>

      {/* Controls & Equations */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSystem("spring")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                system === "spring"
                  ? "bg-white text-[#0F4C81] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              جرم و فنر
            </button>
            <button
              type="button"
              onClick={() => setSystem("pendulum")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                system === "pendulum"
                  ? "bg-white text-[#0F4C81] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              آونگ ساده غیرخطی
            </button>
          </div>

          <div className="space-y-3.5">
            {system === "spring" ? (
              <>
                <LabSliderRow label="ثابت فنر" symbol="k" value={stiffness} unit="N/m" min={4} max={80} step={1} onChange={setStiffness} />
                <LabSliderRow label="جرم بلوک" symbol="m" value={mass} unit="kg" min={0.5} max={5} step={0.1} onChange={setMass} />
              </>
            ) : (
              <LabSliderRow label="طول آونگ" symbol="L" value={pendLength} unit="m" min={0.4} max={2.5} step={0.1} onChange={setPendLength} />
            )}
            <LabSliderRow label="ضریب میرایی" symbol="c" value={damping} unit="" min={0} max={4} step={0.05} onChange={setDamping} />
            <LabSliderRow label="دامنه نیروی محرک" symbol="F₀" value={driveAmp} unit="N" min={0} max={12} step={0.5} onChange={setDriveAmp} />
            {driveAmp > 0 && (
              <LabSliderRow label="بسامد محرک" symbol="ωd" value={driveFreq} unit="rad/s" min={0.5} max={10} step={0.1} onChange={setDriveFreq} />
            )}
            <LabSliderRow
              label={system === "spring" ? "جابه‌جایی اولیه" : "زاویه رهاسازی"}
              symbol={system === "spring" ? "x₀" : "θ₀"}
              value={xInit}
              unit={system === "spring" ? "m" : "rad"}
              min={0.2}
              max={2.4}
              step={0.1}
              onChange={setXInit}
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setDamping(0);
                setDriveAmp(0);
                resetSimulation(1.4);
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              نوسان بی‌میرا
            </button>
            <button
              type="button"
              onClick={() => {
                setSystem("spring");
                setDamping(0.25);
                setDriveAmp(4.5);
                setDriveFreq(Number(Math.sqrt(stiffness / mass).toFixed(1)));
                resetSimulation(0.2);
              }}
              className="px-2.5 py-1.5 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
            >
              تشدید (رزونانس)
            </button>
            <button
              type="button"
              onClick={() => {
                setSystem("spring");
                setDriveAmp(0);
                setDamping(Number((2 * Math.sqrt(stiffness * mass)).toFixed(2)));
                resetSimulation(1.6);
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              میرایی بحرانی
            </button>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
            <AcademicMarkdown
              content={
                system === "spring"
                  ? `$$m\\ddot{x} + c\\dot{x} + kx = F_0\\cos(\\omega_d t), \\quad \\omega_0 = \\sqrt{\\frac{k}{m}} = ${fmt(omega0, 2)}$$`
                  : `$$\\ddot{\\theta} + \\gamma\\dot{\\theta} + \\frac{g}{L}\\sin\\theta = 0, \\quad T_0 \\approx 2\\pi\\sqrt{\\frac{L}{g}} = ${fmt(periodT, 2)}\\,\\text{s}$$`
              }
            />
          </div>
        </div>

        <LabActionFooter
          topic="نوسانگر هماهنگ ساده، میرا و واداشته و پدیده تشدید"
          textbook="فیزیک پایه ۱ هالیدی"
          podcastLabel="کلاس صوتی نوسان"
          examLabel="آزمون نوسان"
          onLaunchModule={onLaunchModule}
          onExportCsv={() =>
            downloadCsvFile(
              "oscillator_lab_data.csv",
              ["t_s", "x_or_theta", "v_or_omega", "KE_J", "PE_J"],
              traceRef.current.map((p) => [
                p.t.toFixed(3),
                p.x.toFixed(4),
                p.v.toFixed(4),
                p.ke.toFixed(4),
                p.pe.toFixed(4),
              ])
            )
          }
        />
      </div>
    </div>
  );
}
