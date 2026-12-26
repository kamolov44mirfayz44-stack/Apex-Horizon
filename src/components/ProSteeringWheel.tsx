import { memo, useRef, useState } from 'react';

interface ProSteeringWheelProps {
  /** Called with continuous steering value in [-1, 1]: +1 = FULL LEFT, -1 = FULL RIGHT */
  onSteerChange: (value: number) => void;
  /** Quantized shift-light LED count [0..8] */
  ledCount: number;
  /** Current gear [1..6] shown in wheel telemetry hub */
  gear: number;
}

const MAX_WHEEL_DEG = 122;

export const ProSteeringWheel = memo(function ProSteeringWheel({
  onSteerChange,
  ledCount,
  gear,
}: ProSteeringWheelProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const wheelElRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [steerPct, setSteerPct] = useState(0); // -100..+100 (+ = right UI label, - = left)

  const applySteerFromClientX = (clientX: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const radius = Math.max(40, rect.width * 0.5);

    // Dragging/holding LEFT (clientX < cx) => positive steer (+1 = LEFT)
    // Dragging/holding RIGHT (clientX > cx) => negative steer (-1 = RIGHT)
    const raw = -(clientX - cx) / (radius * 0.74);
    const clamped = Math.max(-1, Math.min(1, raw));
    const abs = Math.abs(clamped);

    let shaped = 0;
    if (abs > 0.045) {
      const normalized = (abs - 0.045) / 0.955;
      shaped = Math.sign(clamped) * Math.pow(normalized, 1.12);
    }

    onSteerChange(shaped);
    setSteerPct(Math.round(-shaped * 100));

    if (wheelElRef.current) {
      wheelElRef.current.style.transform = `rotate(${(-shaped * MAX_WHEEL_DEG).toFixed(1)}deg)`;
    }
  };

  const resetWheel = () => {
    activePointerIdRef.current = null;
    setEngaged(false);
    setSteerPct(0);
    onSteerChange(0);
    if (wheelElRef.current) {
      wheelElRef.current.style.transform = 'rotate(0deg)';
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if synthetic pointer
    }
    setEngaged(true);
    applySteerFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    applySteerFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resetWheel();
  };

  const ledActiveCount = Math.max(0, Math.min(8, ledCount));

  return (
    <div
      ref={padRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`race-touch-surface relative w-36 h-36 sm:w-44 sm:h-44 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing ${
        engaged
          ? 'ring-2 ring-amber-400/70 bg-[#0A0D13]/65'
          : 'ring-1 ring-white/15 bg-[#0A0D13]/50'
      }`}
      aria-label="Rul boshqaruvi"
    >
      {/* Outer Fixed Direction Indicators */}
      <div className="pointer-events-none absolute inset-0 rounded-full">
        <span
          className={`absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-display font-bold transition-colors ${
            steerPct < -10 ? 'text-amber-400' : 'text-slate-500/70'
          }`}
        >
          ◀
        </span>
        <span
          className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-display font-bold transition-colors ${
            steerPct > 10 ? 'text-amber-400' : 'text-slate-500/70'
          }`}
        >
          ▶
        </span>
      </div>

      {/* Rotating Motorsport Steering Wheel */}
      <div
        ref={wheelElRef}
        className={`pointer-events-none w-[92%] h-[92%] will-change-transform ${
          engaged ? 'transition-none' : 'transition-transform duration-150 ease-out'
        }`}
      >
        <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)]">
          <defs>
            <linearGradient id="rimMetal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2A3142" />
              <stop offset="50%" stopColor="#141821" />
              <stop offset="100%" stopColor="#232938" />
            </linearGradient>
            <linearGradient id="spokeSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748B" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="hubGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0B0E14" />
            </linearGradient>
          </defs>

          {/* Outer Carbon Rim */}
          <circle
            cx="100"
            cy="100"
            r="84"
            fill="none"
            stroke="url(#rimMetal)"
            strokeWidth="18"
          />
          <circle
            cx="100"
            cy="100"
            r="92.5"
            fill="none"
            stroke="#090B10"
            strokeWidth="2"
          />
          <circle
            cx="100"
            cy="100"
            r="75.5"
            fill="none"
            stroke="#334155"
            strokeWidth="1.2"
            strokeOpacity="0.65"
          />

          {/* 12 O'Clock Amber Motorsport Center Marker */}
          <rect x="94" y="7" width="12" height="19" rx="2" fill="#F59E0B" />

          {/* Left & Right Perforated Alcantara Side Grips */}
          <path
            d="M 27 62 A 84 84 0 0 0 27 138"
            fill="none"
            stroke="#0F141D"
            strokeWidth="21"
            strokeLinecap="round"
          />
          <path
            d="M 27 65 A 84 84 0 0 0 27 135"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.2"
            strokeDasharray="3 4"
            strokeOpacity="0.55"
          />
          <path
            d="M 173 62 A 84 84 0 0 1 173 138"
            fill="none"
            stroke="#0F141D"
            strokeWidth="21"
            strokeLinecap="round"
          />
          <path
            d="M 173 65 A 84 84 0 0 1 173 135"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.2"
            strokeDasharray="3 4"
            strokeOpacity="0.55"
          />

          {/* 3-Spoke Brushed Aluminum Frame */}
          <path
            d="M 28 91 L 76 93 L 76 111 L 31 116 Z"
            fill="url(#spokeSteel)"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          <path
            d="M 172 91 L 124 93 L 124 111 L 169 116 Z"
            fill="url(#spokeSteel)"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          <path
            d="M 88 122 L 112 122 L 116 177 L 84 177 Z"
            fill="url(#spokeSteel)"
            stroke="#0F172A"
            strokeWidth="1.5"
          />

          {/* Spoke Thumb Bolster Buttons */}
          <circle cx="52" cy="102" r="4.5" fill="#EF4444" stroke="#090B10" strokeWidth="1.2" />
          <circle cx="148" cy="102" r="4.5" fill="#0EA5E9" stroke="#090B10" strokeWidth="1.2" />

          {/* Shift Light LED Strip at Top Inner Rim */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const x = 67 + i * 9.4;
            const active = i < ledActiveCount;
            const color = i < 3 ? '#10B981' : i < 6 ? '#F59E0B' : '#EF4444';
            return (
              <circle
                key={i}
                cx={x}
                cy="42"
                r="2.7"
                fill={active ? color : '#1E293B'}
              />
            );
          })}

          {/* Center Racing Hub */}
          <circle cx="100" cy="102" r="30" fill="url(#hubGrad)" stroke="#475569" strokeWidth="2.5" />
          <circle cx="100" cy="102" r="24" fill="none" stroke="#F59E0B" strokeWidth="1" strokeOpacity="0.45" />

          {/* Hub Bolts */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={100 + Math.cos(rad) * 26}
                cy={102 + Math.sin(rad) * 26}
                r="1.4"
                fill="#94A3B8"
              />
            );
          })}

          {/* Telemetry Gear Readout in Hub */}
          <text
            x="100"
            y="95"
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="7"
            fontWeight="700"
            fontFamily="Chakra Petch, sans-serif"
            letterSpacing="1"
          >
            UZATMA
          </text>
          <text
            x="100"
            y="114"
            textAnchor="middle"
            fill="#F59E0B"
            fontSize="20"
            fontWeight="700"
            fontFamily="Chakra Petch, sans-serif"
          >
            {gear}
          </text>
        </svg>
      </div>

      {/* Subtle Bottom Label */}
      <div className="pointer-events-none absolute -bottom-1 px-2 py-0.5 rounded bg-[#090B10]/90 border border-white/10 text-[9px] font-mono-tech text-slate-300 tabular-nums">
        RUL {steerPct === 0 ? '0°' : `${steerPct > 0 ? '+' : ''}${Math.round((steerPct / 100) * MAX_WHEEL_DEG)}°`}
      </div>
    </div>
  );
});
