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

type WaveType = "square" | "sawtooth" | "triangle" | "rectified";

interface HarmonicTerm {
  n: number;
  amp: number; // positive amplitude
  phase: number; // radians offset for sin(n*t + phase)
  sign: number;
  isCos?: boolean;
}

const WAVE_META: Record<
  WaveType,
  { label: string; latex: string; totalPower: number }
> = {
  square: {
    label: "موج مربعی",
    latex:
      "f(t) = \\frac{4}{\\pi}\\sum_{k=0}^{N-1} \\frac{\\sin((2k+1)\\omega t)}{2k+1}",
    totalPower: 1, // RMS^2 = 1 for +-1 square wave
  },
  sawtooth: {
    label: "دندان‌اره‌ای",
    latex:
      "f(t) = \\frac{2}{\\pi}\\sum_{n=1}^{N} \\frac{(-1)^{n+1}\\sin(n\\omega t)}{n}",
    totalPower: 1 / 3,
  },
  triangle: {
    label: "موج مثلثی",
    latex:
      "f(t) = \\frac{8}{\\pi^2}\\sum_{k=0}^{N-1} \\frac{(-1)^k \\sin((2k+1)\\omega t)}{(2k+1)^2}",
    totalPower: 1 / 3,
  },
  rectified: {
    label: "یکسوساز تمام‌موج",
    latex:
      "f(t) = \\frac{2}{\\pi} - \\frac{4}{\\pi}\\sum_{n=1}^{N} \\frac{\\cos(2n\\omega t)}{4n^2 - 1}",
    totalPower: 0.5,
  },
};

function getHarmonics(wave: WaveType, count: number): {
  dc: number;
  terms: HarmonicTerm[];
} {
  const terms: HarmonicTerm[] = [];
  if (wave === "square") {
    for (let k = 0; k < count; k++) {
      const n = 2 * k + 1;
      terms.push({ n, amp: 4 / (Math.PI * n), phase: 0, sign: 1 });
    }
    return { dc: 0, terms };
  }
  if (wave === "sawtooth") {
    for (let n = 1; n <= count; n++) {
      const sign = n % 2 === 1 ? 1 : -1;
      terms.push({
        n,
        amp: 2 / (Math.PI * n),
        phase: sign === 1 ? 0 : Math.PI,
        sign,
      });
    }
    return { dc: 0, terms };
  }
  if (wave === "triangle") {
    for (let k = 0; k < count; k++) {
      const n = 2 * k + 1;
      const sign = k % 2 === 0 ? 1 : -1;
      terms.push({
        n,
        amp: 8 / (Math.PI * Math.PI * n * n),
        phase: sign === 1 ? 0 : Math.PI,
        sign,
      });
    }
    return { dc: 0, terms };
  }
  // Full-wave rectified |sin(t)|
  for (let k = 1; k <= count; k++) {
    const n = 2 * k;
    terms.push({
      n,
      amp: 4 / (Math.PI * (4 * k * k - 1)),
      phase: -Math.PI / 2, // -cos(2kt) = sin(2kt - pi/2)
      sign: -1,
      isCos: true,
    });
  }
  return { dc: 2 / Math.PI, terms };
}

function evalIdealWave(wave: WaveType, theta: number): number {
  const mod = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  if (wave === "square") return mod < Math.PI ? 1 : -1;
  if (wave === "sawtooth") {
    const shifted = mod > Math.PI ? mod - 2 * Math.PI : mod;
    return shifted / Math.PI;
  }
  if (wave === "triangle") {
    if (mod < Math.PI / 2) return (2 * mod) / Math.PI;
    if (mod < (3 * Math.PI) / 2) return 2 - (2 * mod) / Math.PI;
    return (2 * mod) / Math.PI - 4;
  }
  return Math.abs(Math.sin(mod));
}

export function FourierWaveLab({ onLaunchModule }: LabModuleProps) {
  const [wave, setWave] = useState<WaveType>("square");
  const [harmonicsCount, setHarmonicsCount] = useState(5);
  const [speed, setSpeed] = useState(1.0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showTarget, setShowTarget] = useState(true);

  const [theta, setTheta] = useState(0);
  const traceRef = useRef<number[]>([]);

  const { dc, terms } = useMemo(
    () => getHarmonics(wave, harmonicsCount),
    [wave, harmonicsCount]
  );

  // Reset trail when switching wave type
  useEffect(() => {
    traceRef.current = [];
  }, [wave, harmonicsCount]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTheta((prev) => prev + dt * 1.45 * speed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, speed]);

  // Compute epicycle circle chain at current theta
  const epicycleData = useMemo(() => {
    const cx0 = 135;
    const cy0 = 155;
    const radiusScale = 76;

    let x = cx0;
    let y = cy0 - dc * radiusScale;
    const circles: Array<{
      cx: number;
      cy: number;
      r: number;
      tx: number;
      ty: number;
      n: number;
    }> = [];

    for (const term of terms) {
      const r = term.amp * radiusScale;
      const angle = term.n * theta + term.phase;
      // sin projection on vertical (y goes up when sin > 0)
      const nx = x + r * Math.cos(angle);
      const ny = y - r * Math.sin(angle);
      circles.push({ cx: x, cy: y, r, tx: nx, ty: ny, n: term.n });
      x = nx;
      y = ny;
    }

    return { cx0, cy0, radiusScale, circles, tipX: x, tipY: y };
  }, [dc, terms, theta]);

  // Compute wave & target paths across 2 full cycles cleanly synchronized with epicycle tip!
  const { wavePath, targetPath, rmsError, energyPct } = useMemo(() => {
    const startX = 278;
    const waveW = 335;
    const samples = 220;
    const spanRad = 2.5 * Math.PI;
    const { cy0, radiusScale } = epicycleData;

    const evalSeries = (ang: number) => {
      let s = dc;
      for (const term of terms) {
        s += term.amp * Math.sin(term.n * ang + term.phase);
      }
      return s;
    };

    const wPts: string[] = [];
    const tPts: string[] = [];
    let sqErrSum = 0;

    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      const sx = startX + frac * waveW;
      const ang = theta - frac * spanRad;
      const yVal = evalSeries(ang);
      const idealVal = evalIdealWave(wave, ang);
      sqErrSum += (yVal - idealVal) * (yVal - idealVal);

      wPts.push(
        `${i === 0 ? "M" : "L"} ${sx.toFixed(1)} ${(cy0 - yVal * radiusScale).toFixed(1)}`
      );
      tPts.push(
        `${i === 0 ? "M" : "L"} ${sx.toFixed(1)} ${(cy0 - idealVal * radiusScale).toFixed(1)}`
      );
    }

    const rms = Math.sqrt(sqErrSum / (samples + 1));

    // Parseval captured energy fraction
    const capturedPower =
      dc * dc + terms.reduce((acc, term) => acc + 0.5 * term.amp * term.amp, 0);
    const pct = Math.min(100, (capturedPower / WAVE_META[wave].totalPower) * 100);

    return {
      wavePath: wPts.join(" "),
      targetPath: tPts.join(" "),
      rmsError: rms,
      energyPct: pct,
    };
  }, [dc, terms, theta, wave, epicycleData]);

  const handleExportCsv = () => {
    const rows = terms.map((term) => [
      term.n,
      fmt(term.amp, 5),
      fmt(0.5 * term.amp * term.amp, 5),
    ]);
    downloadCsvFile(
      `danesh-yar-fourier-${wave}.csv`,
      ["Harmonic_n", "Amplitude_|c_n|", "Power_0.5*c_n^2"],
      rows
    );
  };

  const maxAmp = terms[0]?.amp || 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Epicycles + Live Waveform + Spectrum */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                سنتز فوریه زنده با چرخ‌دنده‌های دوار (اپی‌سایکل) و طیف فرکانسی
              </h3>
              <p className="text-xs text-slate-500">
                مشاهده جمع هارمونیک‌ها، همگرایی موج و پدیده گیبس در لبه‌های ناپیوسته
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0B3B65] cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>توقف</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>پخش</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTheta(0)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Epicycle + Live Trace SVG */}
          <div
            className="rounded-xl overflow-hidden bg-[#0B192C] border border-slate-800"
            dir="ltr"
          >
            <svg viewBox="0 0 630 310" className="w-full h-auto block">
              {/* Divider */}
              <line
                x1="266"
                y1="16"
                x2="266"
                y2="294"
                stroke="#1E293B"
                strokeDasharray="4 4"
              />

              {/* Zero baseline */}
              <line
                x1="20"
                y1={epicycleData.cy0}
                x2="615"
                y2={epicycleData.cy0}
                stroke="#334155"
                strokeWidth="1"
              />

              {/* Titles */}
              <text
                x="135"
                y="22"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="10"
                fontFamily="monospace"
              >
                Rotating Epicycles (N={harmonicsCount})
              </text>
              <text
                x="445"
                y="22"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="10"
                fontFamily="monospace"
              >
                Synthesized Wave S_N(t)
              </text>

              {/* Rotating circles and phasor arms */}
              {epicycleData.circles.map((c, idx) => (
                <g key={idx}>
                  <circle
                    cx={c.cx}
                    cy={c.cy}
                    r={Math.max(0.8, c.r)}
                    fill="none"
                    stroke={idx === 0 ? "#38BDF8" : "#64748B"}
                    strokeOpacity={idx === 0 ? 0.55 : 0.4}
                    strokeWidth={idx === 0 ? 1.4 : 1}
                  />
                  <line
                    x1={c.cx}
                    y1={c.cy}
                    x2={c.tx}
                    y2={c.ty}
                    stroke={idx === 0 ? "#38BDF8" : "#FBBF24"}
                    strokeWidth={idx === 0 ? 2 : 1.4}
                  />
                  <circle cx={c.tx} cy={c.ty} r="2.2" fill="#F8FAFC" />
                </g>
              ))}

              {/* Laser beam connecting epicycle tip to live waveform start */}
              <line
                x1={epicycleData.tipX}
                y1={epicycleData.tipY}
                x2={278}
                y2={epicycleData.tipY}
                stroke="#34D399"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <circle
                cx={epicycleData.tipX}
                cy={epicycleData.tipY}
                r="4.2"
                fill="#34D399"
              />
              <circle cx={278} cy={epicycleData.tipY} r="4.5" fill="#34D399" />

              {/* Ideal target wave */}
              {showTarget && (
                <path
                  d={targetPath}
                  fill="none"
                  stroke="#94A3B8"
                  strokeOpacity="0.45"
                  strokeWidth="1.4"
                  strokeDasharray="5 4"
                />
              )}

              {/* Synthesized Fourier Series Wave */}
              <path
                d={wavePath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Harmonic Amplitude Spectrum Bar Chart */}
          <div className="rounded-xl bg-[#0B192C] border border-slate-800 p-3" dir="ltr">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2">
              <span>Harmonic Amplitude Spectrum |c_n|</span>
              <span>Parseval Energy Captured: {fmt(energyPct, 1)}%</span>
            </div>
            <svg viewBox="0 0 600 92" className="w-full h-auto block">
              <line x1="16" y1="74" x2="584" y2="74" stroke="#334155" strokeWidth="1" />
              {terms.slice(0, 20).map((term, idx) => {
                const countVisible = Math.min(terms.length, 20);
                const slotW = 556 / Math.max(countVisible, 6);
                const barW = Math.min(22, slotW * 0.65);
                const x = 22 + idx * slotW + (slotW - barW) / 2;
                const h = Math.max(3, (term.amp / maxAmp) * 58);
                return (
                  <g key={term.n}>
                    <rect
                      x={x}
                      y={74 - h}
                      width={barW}
                      height={h}
                      rx="2"
                      fill={idx === 0 ? "#38BDF8" : "#818CF8"}
                    />
                    <text
                      x={x + barW / 2}
                      y="86"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {term.n}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Readouts */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">تعداد جملات هارمونیک</div>
              <div
                className="text-sm font-mono font-bold text-[#0F4C81] mt-1 tabular-nums"
                dir="ltr"
              >
                N = {harmonicsCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">انرژی جذب‌شده (پارسوال)</div>
              <div
                className="text-sm font-mono font-bold text-emerald-700 mt-1 tabular-nums"
                dir="ltr"
              >
                {fmt(energyPct, 1)}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">خطای جذر میانگین (RMS)</div>
              <div
                className="text-sm font-mono font-bold text-violet-700 mt-1 tabular-nums"
                dir="ltr"
              >
                {fmt(rmsError, 3)}
              </div>
            </div>
          </div>
        </div>

        {/* Formula Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <h4 className="text-xs font-bold text-slate-700">
            رابطه تحلیلی سری فوریه {WAVE_META[wave].label}
          </h4>
          <div className="overflow-x-auto">
            <AcademicMarkdown content={`$$${WAVE_META[wave].latex}$$`} />
          </div>
        </div>
      </div>

      {/* Right: Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">انتخاب شکل موج دوره‌ای</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(WAVE_META) as WaveType[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWave(w)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                  wave === w
                    ? "bg-[#0F4C81] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {WAVE_META[w].label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 pt-2 border-t border-slate-100">
          <LabSliderRow
            label="تعداد هارمونیک‌ها (پدیده گیبس)"
            symbol="N"
            value={harmonicsCount}
            unit=""
            min={1}
            max={25}
            step={1}
            onChange={setHarmonicsCount}
          />
          <LabSliderRow
            label="سرعت چرخش بردارهای فازور"
            symbol="ω"
            value={speed}
            unit="×"
            min={0.2}
            max={2.5}
            step={0.1}
            onChange={setSpeed}
          />
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showTarget}
              onChange={(e) => setShowTarget(e.target.checked)}
              className="accent-[#0F4C81]"
            />
            <span>نمایش شکل موج ایده‌آل هدف (خط‌چین خاکستری)</span>
          </label>
        </div>

        {/* Educational Insight */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed space-y-1">
          <div className="font-bold text-slate-800">نکته تحلیلی ریاضی مهندسی:</div>
          {wave === "square" || wave === "sawtooth" ? (
            <p>
              چون این موج دارای ناپیوستگی پرشی است، ضرایب آن با نرخ{" "}
              <span className="font-mono" dir="ltr">1/n</span> کاهش می‌یابند و حتی با افزایش{" "}
              <span className="font-mono" dir="ltr">N</span> حدود ۹٪ فراجهش در لبه‌ها باقی می‌ماند (پدیده گیبس).
            </p>
          ) : (
            <p>
              چون این موج پیوسته است، ضرایب فوریه با سرعت بسیار زیاد{" "}
              <span className="font-mono" dir="ltr">1/n²</span> کاهش می‌یابند و تنها با چند هارمونیک اول بیش از ۹۹٪ انرژی موج بازسازی می‌شود!
            </p>
          )}
        </div>

        <LabActionFooter
          topic={`سری فوریه ${WAVE_META[wave].label}، طیف فرکانسی، قضیه پارسوال و پدیده گیبس`}
          textbook="ریاضیات مهندسی پیشرفته اروین کرایزیک"
          podcastLabel="پادکست سری فوریه"
          examLabel="آزمون ریاضی مهندسی"
          onLaunchModule={onLaunchModule}
          onExportCsv={handleExportCsv}
        />
      </div>
    </div>
  );
}
