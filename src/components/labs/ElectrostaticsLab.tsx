import { useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import {
  fmt,
  LabActionFooter,
  LabModuleProps,
  LabSliderRow,
} from "./labShared";

interface PointCharge {
  id: string;
  x: number; // world meters [-5, 5]
  y: number; // world meters [-3, 3]
  q: number; // microCoulombs (-5 .. +5)
}

const K_COULOMB = 8.98755e9; // N m^2 / C^2

export function ElectrostaticsLab({ onLaunchModule }: LabModuleProps) {
  const [charges, setCharges] = useState<PointCharge[]>([
    { id: "c1", x: -1.8, y: 0, q: 3 },
    { id: "c2", x: 1.8, y: 0, q: -3 },
  ]);
  const [selectedId, setSelectedId] = useState<string>("c1");
  const [showFieldGrid, setShowFieldGrid] = useState(true);
  const [showStreamlines, setShowStreamlines] = useState(true);
  const [showPotential, setShowPotential] = useState(true);
  const [probe, setProbe] = useState<{ x: number; y: number }>({ x: 0, y: 1.4 });
  const [draggingTarget, setDraggingTarget] = useState<string | "probe" | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 720;
  const H = 400;
  const xSpan = 5.4;
  const ySpan = 3.0;
  const toSx = (x: number) => ((x + xSpan) / (2 * xSpan)) * W;
  const toSy = (y: number) => ((ySpan - y) / (2 * ySpan)) * H;
  const toWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    const x = Math.max(-xSpan + 0.3, Math.min(xSpan - 0.3, (sx / W) * 2 * xSpan - xSpan));
    const y = Math.max(-ySpan + 0.3, Math.min(ySpan - 0.3, ySpan - (sy / H) * 2 * ySpan));
    return { x, y };
  };

  const evalFieldAndV = (px: number, py: number) => {
    let ex = 0;
    let ey = 0;
    let V = 0;
    for (const c of charges) {
      const dx = px - c.x;
      const dy = py - c.y;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2 + 0.04);
      const qC = c.q * 1e-6;
      const mag = (K_COULOMB * qC) / Math.pow(r2 + 0.04, 1.5);
      ex += mag * dx;
      ey += mag * dy;
      V += (K_COULOMB * qC) / r;
    }
    return { ex, ey, eMag: Math.hypot(ex, ey), angleDeg: (Math.atan2(ey, ex) * 180) / Math.PI, V };
  };

  const probeData = useMemo(
    () => evalFieldAndV(probe.x, probe.y),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [probe, charges]
  );

  // Vector grid arrows
  const vectorArrows = useMemo(() => {
    if (!showFieldGrid) return [];
    const cols = 15;
    const rows = 9;
    const arrows: Array<{ x1: number; y1: number; x2: number; y2: number; opacity: number }> = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const wx = -xSpan + 0.55 + (i / (cols - 1)) * (2 * xSpan - 1.1);
        const wy = -ySpan + 0.4 + (j / (rows - 1)) * (2 * ySpan - 0.8);
        if (charges.some((c) => Math.hypot(wx - c.x, wy - c.y) < 0.45)) continue;
        const { ex, ey, eMag } = evalFieldAndV(wx, wy);
        if (eMag < 10) continue;
        const ux = ex / eMag;
        const uy = ey / eMag;
        const sx = toSx(wx);
        const sy = toSy(wy);
        const len = 18;
        const op = Math.max(0.22, Math.min(0.95, Math.log10(eMag + 1) / 5.2));
        arrows.push({
          x1: sx - ux * len * 0.45,
          y1: sy + uy * len * 0.45,
          x2: sx + ux * len * 0.55,
          y2: sy - uy * len * 0.55,
          opacity: op,
        });
      }
    }
    return arrows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charges, showFieldGrid]);

  // Traced field streamlines (RK2) starting from positive charges (or backward from negative if none positive)
  const streamlines = useMemo(() => {
    if (!showStreamlines || charges.length === 0) return [];
    const lines: string[] = [];
    const positive = charges.filter((c) => c.q > 0);
    const seeds = positive.length > 0 ? positive : charges.filter((c) => c.q < 0);
    const dir = positive.length > 0 ? 1 : -1;

    for (const seed of seeds) {
      const rays = Math.min(16, Math.max(8, Math.round(Math.abs(seed.q) * 3)));
      for (let k = 0; k < rays; k++) {
        const theta = (2 * Math.PI * k) / rays;
        let x = seed.x + 0.24 * Math.cos(theta);
        let y = seed.y + 0.24 * Math.sin(theta);
        const pts: string[] = [`M${toSx(x).toFixed(1)},${toSy(y).toFixed(1)}`];

        for (let step = 0; step < 95; step++) {
          const { ex, ey, eMag } = evalFieldAndV(x, y);
          if (eMag < 5) break;
          const ds = 0.14 * dir;
          const vx1 = (ex / eMag) * ds;
          const vy1 = (ey / eMag) * ds;
          const mid = evalFieldAndV(x + 0.5 * vx1, y + 0.5 * vy1);
          if (mid.eMag < 5) break;
          x += (mid.ex / mid.eMag) * ds;
          y += (mid.ey / mid.eMag) * ds;
          pts.push(`L${toSx(x).toFixed(1)},${toSy(y).toFixed(1)}`);

          if (Math.abs(x) > xSpan + 0.4 || Math.abs(y) > ySpan + 0.4) break;
          if (
            charges.some(
              (c) => c.id !== seed.id && Math.hypot(x - c.x, y - c.y) < 0.22
            )
          ) {
            break;
          }
        }
        if (pts.length > 2) lines.push(pts.join(" "));
      }
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charges, showStreamlines]);

  // Coarse potential heatmap tiles
  const potentialTiles = useMemo(() => {
    if (!showPotential) return [];
    const cols = 30;
    const rows = 16;
    const cw = W / cols;
    const ch = H / rows;
    const tiles: Array<{ x: number; y: number; fill: string }> = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const wx = -xSpan + ((i + 0.5) / cols) * 2 * xSpan;
        const wy = ySpan - ((j + 0.5) / rows) * 2 * ySpan;
        const { V } = evalFieldAndV(wx, wy);
        const norm = Math.tanh(V / 28000);
        if (Math.abs(norm) < 0.04) continue;
        const alpha = (Math.abs(norm) * 0.34).toFixed(3);
        const fill = norm > 0 ? `rgba(244,63,94,${alpha})` : `rgba(56,189,248,${alpha})`;
        tiles.push({ x: i * cw, y: j * ch, fill });
      }
    }
    return tiles;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charges, showPotential]);

  const selectedCharge = charges.find((c) => c.id === selectedId) || charges[0];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingTarget) return;
    const pos = toWorld(e.clientX, e.clientY);
    if (draggingTarget === "probe") {
      setProbe(pos);
    } else {
      setCharges((prev) =>
        prev.map((c) => (c.id === draggingTarget ? { ...c, x: pos.x, y: pos.y } : c))
      );
    }
  };

  const applyPreset = (name: "dipole" | "same" | "quadrupole" | "capacitor") => {
    if (name === "dipole") {
      setCharges([
        { id: "c1", x: -1.8, y: 0, q: 3 },
        { id: "c2", x: 1.8, y: 0, q: -3 },
      ]);
      setSelectedId("c1");
    } else if (name === "same") {
      setCharges([
        { id: "c1", x: -1.8, y: 0, q: 3 },
        { id: "c2", x: 1.8, y: 0, q: 3 },
      ]);
      setSelectedId("c1");
    } else if (name === "quadrupole") {
      setCharges([
        { id: "c1", x: -1.6, y: 1.2, q: 3 },
        { id: "c2", x: 1.6, y: 1.2, q: -3 },
        { id: "c3", x: 1.6, y: -1.2, q: 3 },
        { id: "c4", x: -1.6, y: -1.2, q: -3 },
      ]);
      setSelectedId("c1");
    } else {
      setCharges([
        { id: "c1", x: -2.0, y: 1.5, q: 2 },
        { id: "c2", x: -2.0, y: 0, q: 2 },
        { id: "c3", x: -2.0, y: -1.5, q: 2 },
        { id: "c4", x: 2.0, y: 1.5, q: -2 },
        { id: "c5", x: 2.0, y: 0, q: -2 },
        { id: "c6", x: 2.0, y: -1.5, q: -2 },
      ]);
      setSelectedId("c1");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              آزمایشگاه میدان الکتریکی، خطوط نیرو و پتانسیل (قانون کولن)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              بارها یا حسگر زردرنگ را روی صفحه بکشید تا بردار میدان و پتانسیل الکتریکی زنده محاسبه شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input type="checkbox" checked={showStreamlines} onChange={(e) => setShowStreamlines(e.target.checked)} className="accent-[#0F4C81]" />
              <span>خطوط میدان</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input type="checkbox" checked={showFieldGrid} onChange={(e) => setShowFieldGrid(e.target.checked)} className="accent-[#0F4C81]" />
              <span>شبکه برداری</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input type="checkbox" checked={showPotential} onChange={(e) => setShowPotential(e.target.checked)} className="accent-[#0F4C81]" />
              <span>نقشه پتانسیل</span>
            </label>
          </div>
        </div>

        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingTarget(null)}
            onPointerLeave={() => setDraggingTarget(null)}
            className="w-full h-auto block select-none touch-none"
          >
            <defs>
              <marker id="eArr" markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto">
                <path d="M0,0 L5.5,3 L0,6 Z" fill="#94a3b8" />
              </marker>
              <marker id="probeArr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                <path d="M0,0 L7,3 L0,6 Z" fill="#fbbf24" />
              </marker>
            </defs>

            {/* Potential Heatmap */}
            {potentialTiles.map((t, idx) => (
              <rect
                key={idx}
                x={t.x}
                y={t.y}
                width={W / 30 + 1}
                height={H / 16 + 1}
                fill={t.fill}
              />
            ))}

            {/* Field Streamlines */}
            {streamlines.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.5"
                opacity="0.6"
              />
            ))}

            {/* Vector Grid */}
            {vectorArrows.map((a, idx) => (
              <line
                key={idx}
                x1={a.x1}
                y1={a.y1}
                x2={a.x2}
                y2={a.y2}
                stroke="#cbd5e1"
                strokeWidth="1.2"
                opacity={a.opacity}
                markerEnd="url(#eArr)"
              />
            ))}

            {/* Point Charges */}
            {charges.map((c) => {
              const cx = toSx(c.x);
              const cy = toSy(c.y);
              const isPos = c.q >= 0;
              const isSel = c.id === selectedCharge?.id;
              return (
                <g
                  key={c.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedId(c.id);
                    setDraggingTarget(c.id);
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {isSel && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="22"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="16"
                    fill={isPos ? "#e11d48" : "#0284c7"}
                    stroke="#ffffff"
                    strokeWidth="2.2"
                  />
                  <text
                    x={cx}
                    y={cy + 4}
                    fill="#ffffff"
                    fontSize="11.5"
                    fontWeight="bold"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {c.q > 0 ? `+${c.q}` : c.q}
                  </text>
                </g>
              );
            })}

            {/* Interactive Field Sensor Probe */}
            {(() => {
              const px = toSx(probe.x);
              const py = toSy(probe.y);
              const ux = probeData.eMag > 1 ? probeData.ex / probeData.eMag : 0;
              const uy = probeData.eMag > 1 ? probeData.ey / probeData.eMag : 0;
              const arrowLen = Math.min(64, Math.max(18, Math.log10(probeData.eMag + 1) * 14));
              return (
                <g
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingTarget("probe");
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {probeData.eMag > 10 && (
                    <line
                      x1={px}
                      y1={py}
                      x2={px + ux * arrowLen}
                      y2={py - uy * arrowLen}
                      stroke="#fbbf24"
                      strokeWidth="2.8"
                      markerEnd="url(#probeArr)"
                    />
                  )}
                  <circle
                    cx={px}
                    cy={py}
                    r="8"
                    fill="#fbbf24"
                    stroke="#0B192C"
                    strokeWidth="2.5"
                  />
                  <text
                    x={px}
                    y={py - 12}
                    fill="#fde68a"
                    fontSize="10.5"
                    fontWeight="bold"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    Sensor
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Live Sensor Readout */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">شدت میدان |E| در حسگر</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              {probeData.eMag >= 1000
                ? `${fmt(probeData.eMag / 1000, 2)} kN/C`
                : `${fmt(probeData.eMag, 1)} N/C`}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">پتانسیل الکتریکی V</div>
            <div className="text-sm font-bold font-mono text-amber-700 tabular-nums mt-0.5" dir="ltr">
              {Math.abs(probeData.V) >= 1000
                ? `${fmt(probeData.V / 1000, 2)} kV`
                : `${fmt(probeData.V, 1)} V`}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">زاویه بردار میدان θ</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {fmt(probeData.angleDeg, 1)}°
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">مختصات حسگر</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              ({fmt(probe.x, 1)}, {fmt(probe.y, 1)}) m
            </div>
          </div>
        </div>
      </div>

      {/* Charge Controls */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">مدیریت بارهای نقطه‌ای</h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={charges.length >= 8}
                onClick={() => {
                  const id = `c${Date.now()}`;
                  const offset = (charges.length % 3) * 0.7 - 0.7;
                  setCharges((prev) => [...prev, { id, x: offset, y: 0.6, q: 2 }]);
                  setSelectedId(id);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>بار +</span>
              </button>
              <button
                type="button"
                disabled={charges.length >= 8}
                onClick={() => {
                  const id = `c${Date.now()}`;
                  const offset = (charges.length % 3) * 0.7 - 0.7;
                  setCharges((prev) => [...prev, { id, x: offset, y: -0.6, q: -2 }]);
                  setSelectedId(id);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>بار −</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 block">آرایش‌های آماده فیزیک ۲:</span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "dipole" as const, label: "دوقطبی (+/−)" },
                { id: "same" as const, label: "دو بار همنام (+/+)" },
                { id: "quadrupole" as const, label: "چهارقطبی" },
                { id: "capacitor" as const, label: "خازن تخت" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {selectedCharge && (
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  تنظیم بار انتخاب‌شده
                </span>
                {charges.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = charges.filter((c) => c.id !== selectedCharge.id);
                      setCharges(next);
                      setSelectedId(next[0]?.id || "");
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف بار</span>
                  </button>
                )}
              </div>
              <LabSliderRow
                label="مقدار بار الکتریکی"
                symbol="q"
                value={selectedCharge.q}
                unit="μC"
                min={-5}
                max={5}
                step={0.5}
                onChange={(val) =>
                  setCharges((prev) =>
                    prev.map((c) => (c.id === selectedCharge.id ? { ...c, q: val } : c))
                  )
                }
              />
            </div>
          )}

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
            <AcademicMarkdown
              content={`$$\\vec{E}(\\vec{r}) = \\sum_{i} \\frac{k_e q_i}{|\\vec{r}-\\vec{r}_i|^3}(\\vec{r}-\\vec{r}_i), \\quad V(\\vec{r}) = \\sum_{i} \\frac{k_e q_i}{|\\vec{r}-\\vec{r}_i|}$$`}
            />
          </div>
        </div>

        <LabActionFooter
          topic="قانون کولن، میدان الکتریکی، خطوط میدان و پتانسیل الکتریکی"
          textbook="فیزیک پایه ۲ هالیدی"
          podcastLabel="کلاس صوتی الکترواستاتیک"
          examLabel="آزمون فیزیک ۲"
          onLaunchModule={onLaunchModule}
        />
      </div>
    </div>
  );
}
