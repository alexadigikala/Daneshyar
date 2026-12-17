import { useRef, useState } from "react";
import { AcademicMarkdown } from "../AcademicMarkdown";
import {
  fmt,
  LabActionFooter,
  LabModuleProps,
  LabSliderRow,
} from "./labShared";

type OpticalElement = "converging_lens" | "diverging_lens" | "concave_mirror" | "convex_mirror";

export function OpticsLab({ onLaunchModule }: LabModuleProps) {
  const [element, setElement] = useState<OpticalElement>("converging_lens");
  const [focalAbs, setFocalAbs] = useState(120); // cm -> pixels scaled nicely
  const [objDist, setObjDist] = useState(210); // distance left of optic (cm)
  const [objHeight, setObjHeight] = useState(65); // cm
  const [draggingObj, setDraggingObj] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isMirror = element === "concave_mirror" || element === "convex_mirror";
  const isConverging = element === "converging_lens" || element === "concave_mirror";
  const f = isConverging ? focalAbs : -focalAbs;

  // Thin lens / mirror equation: 1/f = 1/do + 1/di  => di = (f * do) / (do - f)
  const denom = objDist - f;
  const atFocus = Math.abs(denom) < 2;
  const di = atFocus ? Infinity : (f * objDist) / denom;
  const magnification = atFocus ? Infinity : -di / objDist;
  const imgHeight = atFocus ? Infinity : magnification * objHeight;

  const isReal = !atFocus && di > 0;
  const isUpright = !atFocus && magnification > 0;
  const natureText = atFocus
    ? "تصویر در بی‌نهایت تشکیل می‌شود (پرتوها موازی)"
    : `${isReal ? "حقیقی" : "مجازی"} · ${isUpright ? "مستقیم" : "وارونه"} · ${
        Math.abs(magnification) > 1.05
          ? "بزرگ‌تر از جسم"
          : Math.abs(magnification) < 0.95
          ? "کوچک‌تر از جسم"
          : "هم‌اندازه جسم"
      }`;

  const W = 720;
  const H = 360;
  const centerX = W / 2;
  const axisY = H / 2;
  const scale = 0.95; // px per cm

  const objX = centerX - objDist * scale;
  const objTopY = axisY - objHeight * scale;

  // Image x on SVG:
  // For lenses: real image (di > 0) is on the RIGHT (+di), virtual (di < 0) on the LEFT (+di)
  // For mirrors: real image (di > 0) is on the LEFT (-di), virtual (di < 0) on the RIGHT (-di)
  const imgX = atFocus
    ? centerX + 9999
    : isMirror
    ? centerX - di * scale
    : centerX + di * scale;
  const imgTopY = atFocus ? axisY : axisY - imgHeight * scale;

  const clampedImgX = Math.max(-200, Math.min(W + 200, imgX));
  const clampedImgTopY = Math.max(-200, Math.min(H + 200, imgTopY));

  const focalLeftX = centerX - focalAbs * scale;
  const focalRightX = centerX + focalAbs * scale;

  // Principal Ray 1: Parallel to axis from object top -> hits lens/mirror at (centerX, objTopY) -> passes through/away from focus
  const ray1End = (() => {
    if (!isMirror) {
      // Lens: refracted ray goes rightward from (centerX, objTopY)
      const targetFocusX = isConverging ? focalRightX : focalLeftX;
      const dx = isConverging ? targetFocusX - centerX : centerX - targetFocusX;
      const dy = isConverging ? axisY - objTopY : objTopY - axisY;
      const t = (W - centerX) / (dx || 1);
      return { x: W, y: objTopY + dy * t };
    }
    // Mirror: reflected ray goes leftward from (centerX, objTopY)
    const targetFocusX = isConverging ? focalLeftX : focalRightX;
    const dx = isConverging ? targetFocusX - centerX : centerX - targetFocusX;
    const dy = isConverging ? axisY - objTopY : objTopY - axisY;
    const t = -centerX / (dx || -1);
    return { x: 0, y: objTopY + dy * t };
  })();

  // Principal Ray 2: Through optic center / vertex (centerX, axisY)
  const ray2End = (() => {
    const dx = centerX - objX;
    const dy = axisY - objTopY;
    if (!isMirror) {
      const t = (W - centerX) / (dx || 1);
      return { x: W, y: axisY + dy * t };
    }
    // Mirror vertex reflection: angle of incidence = angle of reflection => symmetric across axis
    const t = centerX / (dx || 1);
    return { x: 0, y: axisY + dy * t };
  })();

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingObj || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const newDist = Math.round(Math.max(30, Math.min(310, (centerX - sx) / scale)));
    const newH = Math.round(Math.max(20, Math.min(115, (axisY - sy) / scale)));
    setObjDist(newDist);
    setObjHeight(newH);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              میز آزمایشگاه اپتیک هندسی: عدسی‌های نازک و آینه‌های کروی
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              پیکان سبز جسم را روی محور نوری بکشید تا مسیر پرتوهای اصلی و تشکیل تصویر حقیقی یا مجازی را زنده ببینید.
            </p>
          </div>
          <span className="text-xs font-bold text-[#0F4C81]">{natureText}</span>
        </div>

        <div
          dir="ltr"
          className="w-full rounded-xl bg-[#0B192C] border border-slate-800 overflow-hidden"
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingObj(false)}
            onPointerLeave={() => setDraggingObj(false)}
            className="w-full h-auto block select-none touch-none"
          >
            <defs>
              <marker id="optObj" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#34d399" />
              </marker>
              <marker id="optImg" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#f59e0b" />
              </marker>
            </defs>

            {/* Optical Axis */}
            <line x1="0" y1={axisY} x2={W} y2={axisY} stroke="#475569" strokeWidth="1.5" strokeDasharray="6 4" />
            <line x1={centerX} y1="24" x2={centerX} y2={H - 24} stroke="#334155" strokeWidth="1" />

            {/* Focal points F and 2F */}
            {[
              { x: focalLeftX, label: "F" },
              { x: focalRightX, label: "F'" },
              { x: centerX - 2 * focalAbs * scale, label: "2F" },
              { x: centerX + 2 * focalAbs * scale, label: "2F'" },
            ].map(
              (pt) =>
                pt.x > 16 &&
                pt.x < W - 16 && (
                  <g key={pt.label}>
                    <circle cx={pt.x} cy={axisY} r="3.5" fill="#38bdf8" />
                    <text
                      x={pt.x}
                      y={axisY + 18}
                      fill="#7dd3fc"
                      fontSize="11"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      {pt.label}
                    </text>
                  </g>
                )
            )}

            {/* Optical Element Drawing */}
            {element === "converging_lens" && (
              <path
                d={`M ${centerX} 36 Q ${centerX + 24} ${axisY} ${centerX} ${H - 36} Q ${centerX - 24} ${axisY} ${centerX} 36 Z`}
                fill="rgba(56,189,248,0.18)"
                stroke="#38bdf8"
                strokeWidth="2.4"
              />
            )}
            {element === "diverging_lens" && (
              <path
                d={`M ${centerX - 16} 36 L ${centerX + 16} 36 Q ${centerX + 4} ${axisY} ${centerX + 16} ${H - 36} L ${centerX - 16} ${H - 36} Q ${centerX - 4} ${axisY} ${centerX - 16} 36 Z`}
                fill="rgba(56,189,248,0.18)"
                stroke="#38bdf8"
                strokeWidth="2.4"
              />
            )}
            {element === "concave_mirror" && (
              <path
                d={`M ${centerX - 14} 36 Q ${centerX + 22} ${axisY} ${centerX - 14} ${H - 36}`}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="5"
              />
            )}
            {element === "convex_mirror" && (
              <path
                d={`M ${centerX + 14} 36 Q ${centerX - 22} ${axisY} ${centerX + 14} ${H - 36}`}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="5"
              />
            )}

            {/* Principal Ray 1 (Parallel -> Focus) */}
            <line x1={objX} y1={objTopY} x2={centerX} y2={objTopY} stroke="#facc15" strokeWidth="1.8" />
            <line x1={centerX} y1={objTopY} x2={ray1End.x} y2={ray1End.y} stroke="#facc15" strokeWidth="1.8" />

            {/* Principal Ray 2 (Center / Vertex) */}
            <line x1={objX} y1={objTopY} x2={centerX} y2={axisY} stroke="#f472b6" strokeWidth="1.8" />
            <line x1={centerX} y1={axisY} x2={ray2End.x} y2={ray2End.y} stroke="#f472b6" strokeWidth="1.8" />

            {/* Virtual dashed ray extensions when image is virtual */}
            {!atFocus && !isReal && (
              <g strokeDasharray="5 4" opacity="0.65">
                <line x1={centerX} y1={objTopY} x2={clampedImgX} y2={clampedImgTopY} stroke="#facc15" strokeWidth="1.4" />
                <line x1={centerX} y1={axisY} x2={clampedImgX} y2={clampedImgTopY} stroke="#f472b6" strokeWidth="1.4" />
              </g>
            )}

            {/* Image Arrow */}
            {!atFocus && clampedImgX > 10 && clampedImgX < W - 10 && (
              <g opacity={isReal ? 1 : 0.78}>
                <line
                  x1={clampedImgX}
                  y1={axisY}
                  x2={clampedImgX}
                  y2={clampedImgTopY}
                  stroke="#f59e0b"
                  strokeWidth="3.2"
                  strokeDasharray={isReal ? undefined : "5 3"}
                  markerEnd="url(#optImg)"
                />
                <text
                  x={clampedImgX}
                  y={clampedImgTopY + (imgHeight >= 0 ? -10 : 18)}
                  fill="#fcd34d"
                  fontSize="11"
                  fontWeight="bold"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  Image
                </text>
              </g>
            )}

            {/* Draggable Object Arrow */}
            <g
              onPointerDown={() => setDraggingObj(true)}
              className="cursor-grab active:cursor-grabbing"
            >
              <line
                x1={objX}
                y1={axisY}
                x2={objX}
                y2={objTopY}
                stroke="#34d399"
                strokeWidth="3.5"
                markerEnd="url(#optObj)"
              />
              <circle cx={objX} cy={objTopY} r="7" fill="rgba(52,211,153,0.35)" stroke="#34d399" strokeWidth="1.5" />
              <text
                x={objX}
                y={objTopY - 12}
                fill="#6ee7b7"
                fontSize="11"
                fontWeight="bold"
                textAnchor="middle"
                fontFamily="monospace"
              >
                Object
              </text>
            </g>
          </svg>
        </div>

        {/* Live Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">فاصله تصویر (dᵢ)</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81] tabular-nums mt-0.5" dir="ltr">
              {atFocus ? "∞" : `${fmt(di, 1)} cm`}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">بزرگ‌نمایی (M)</div>
            <div className="text-sm font-bold font-mono text-amber-700 tabular-nums mt-0.5" dir="ltr">
              {atFocus ? "∞" : `${fmt(magnification, 2)}×`}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">ارتفاع تصویر (hᵢ)</div>
            <div className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
              {atFocus ? "∞" : `${fmt(imgHeight, 1)} cm`}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <div className="text-[11px] text-slate-500">توان عدسی / آینه (P)</div>
            <div className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-0.5" dir="ltr">
              {fmt(100 / f, 2)} D
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {[
              { id: "converging_lens" as const, label: "عدسی همگرا" },
              { id: "diverging_lens" as const, label: "عدسی واگرا" },
              { id: "concave_mirror" as const, label: "آینه مقعر" },
              { id: "convex_mirror" as const, label: "آینه محدب" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setElement(opt.id)}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  element === opt.id
                    ? "bg-white text-[#0F4C81] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-3.5">
            <LabSliderRow label="فاصله کانونی" symbol="|f|" value={focalAbs} unit="cm" min={50} max={180} step={5} onChange={setFocalAbs} />
            <LabSliderRow label="فاصله جسم" symbol="d₀" value={objDist} unit="cm" min={30} max={310} step={5} onChange={setObjDist} />
            <LabSliderRow label="ارتفاع جسم" symbol="h₀" value={objHeight} unit="cm" min={20} max={110} step={5} onChange={setObjHeight} />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setObjDist(Math.round(focalAbs * 2))}
              className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              جسم روی 2F
            </button>
            <button
              type="button"
              onClick={() => setObjDist(Math.round(focalAbs * 0.6))}
              className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              حالت ذره‌بین (d₀ &lt; f)
            </button>
            <button
              type="button"
              onClick={() => setObjDist(focalAbs)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              جسم روی کانون F
            </button>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
            <AcademicMarkdown
              content={`$$\\frac{1}{f} = \\frac{1}{d_o} + \\frac{1}{d_i}, \\quad M = -\\frac{d_i}{d_o} = \\frac{h_i}{h_o}$$`}
            />
            <AcademicMarkdown
              content={`$$f = ${f > 0 ? `+${f}` : f}\\,\\text{cm}, \\quad d_o = ${objDist}\\,\\text{cm}$$`}
            />
          </div>
        </div>

        <LabActionFooter
          topic="اپتیک هندسی، عدسی‌های نازک و آینه‌های کروی"
          textbook="فیزیک پایه ۲ هالیدی"
          podcastLabel="کلاس صوتی اپتیک"
          examLabel="آزمون اپتیک"
          onLaunchModule={onLaunchModule}
        />
      </div>
    </div>
  );
}
