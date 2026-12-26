import { useState } from 'react';
import { Mountain, Package, Play, ShieldAlert } from 'lucide-react';
import { CARS, TRACK_MAP, computeCarStats, createDefaultTuning } from '../data/catalog.ts';
import { GaragePreviewCanvas } from '../engine/GaragePreviewCanvas.tsx';
import { PlayerProfile, RaceConfig } from '../types/game.ts';

interface MountainClimbViewProps {
  profile: PlayerProfile;
  onStartMountainClimb: (config: RaceConfig) => void;
}

export function MountainClimbView({
  profile,
  onStartMountainClimb,
}: MountainClimbViewProps) {
  const [withCargo, setWithCargo] = useState(true);
  const selectedCar = CARS.find((c) => c.id === profile.selectedCarId) || CARS[0];
  const tuning = profile.tunings[selectedCar.id] || createDefaultTuning(selectedCar);
  const stats = computeCarStats(selectedCar, tuning);
  const mountainTrack = TRACK_MAP.mountain_climb;

  const handleLaunch = () => {
    onStartMountainClimb({
      mode: 'mountain',
      title: withCargo ? "Tog'ga Yuk Bilan Chiqish" : "Tog'ga Yuksiz Chiqish",
      trackId: 'mountain_climb',
      laps: 1,
      rivalsCount: 0,
      aiSkill: 0.7,
      rewardCredits: withCargo ? 700000 : 500000,
      rewardXp: withCargo ? 1800 : 1200,
      withCargo,
      speedLimitKmh: 100,
      fineAmount: 500000,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: 3D Preview showing cargo crates loaded on the car */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <Mountain className="w-6 h-6 text-amber-400" />
              <span>{mountainTrack.name}</span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">{mountainTrack.subtitle}</p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">Balandlik · Masofa</div>
            <div className="font-mono-tech text-sm font-bold text-white tabular-nums">
              115 m · {mountainTrack.lengthKm} km
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-[380px]">
          <GaragePreviewCanvas
            car={selectedCar}
            tuning={tuning}
            autoRotate={true}
            withCargo={withCargo}
          />
        </div>
      </div>

      {/* Right: Cargo Selector, GAI Speed Rules & Launch */}
      <div className="lg:col-span-5 bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Safar Rejimini Tanlang
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Raqiblarsiz yakka o'zingiz tog' cho'qqisigacha ko'tariling.
            </p>
          </div>

          {/* Two Clear Choices: With Cargo vs Free Climb */}
          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={() => setWithCargo(true)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                withCargo
                  ? 'bg-amber-500/15 border-amber-500/60 text-white'
                  : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Package className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <div className="font-display font-bold text-base">
                      Yuk Bilan Chiqish
                    </div>
                    <div className="text-xs text-slate-400">
                      Mashina tomiga yuk ortiladi · Cho'qqiga yetkazib berasiz
                    </div>
                  </div>
                </div>
                <div className="font-mono-tech font-bold text-emerald-400 text-base whitespace-nowrap">
                  +$700,000
                </div>
              </div>
            </button>

            <button
              onClick={() => setWithCargo(false)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                !withCargo
                  ? 'bg-amber-500/15 border-amber-500/60 text-white'
                  : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Mountain className="w-5 h-5 text-sky-400 shrink-0" />
                  <div>
                    <div className="font-display font-bold text-base">
                      Yuksiz Erkin Chiqish
                    </div>
                    <div className="text-xs text-slate-400">
                      Yengil vazn bilan tog' yo'lida sayr va cho'qqi marrasi
                    </div>
                  </div>
                </div>
                <div className="font-mono-tech font-bold text-emerald-400 text-base whitespace-nowrap">
                  +$500,000
                </div>
              </div>
            </button>
          </div>

          {/* GAI Rules Card */}
          <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/40 space-y-2">
            <div className="flex items-center gap-2 text-rose-300 font-display font-bold text-sm">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>GAI Nazorati · Tayoqcha va Quvalash Rejimi</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Tog' yo'lida GAI xodimlari <strong className="text-white">uzun tayoqchalarini uzatib</strong> to'xtashni buyuradi (yoki 100 km/h dan oshsangiz ushlaydi). To'xtasangiz{' '}
              <strong className="text-rose-300">500,000</strong> to'laysiz. Agar bo'ysunmay qochib ketsangiz, GAI patrul mashinasiga minib sizni quvalaydi!
            </p>
          </div>

          {/* Selected Car Telemetry */}
          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="p-2.5 rounded-xl bg-[#0B0E14] border border-white/10">
              <div className="text-[11px] text-slate-400">Mashina</div>
              <div className="text-xs font-semibold text-white truncate mt-0.5">
                {selectedCar.name}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0B0E14] border border-white/10">
              <div className="text-[11px] text-slate-400">Maks. Tezlik</div>
              <div className="font-mono-tech text-xs font-bold text-amber-400 mt-0.5">
                {stats.topSpeedKmh} km/h
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0B0E14] border border-white/10">
              <div className="text-[11px] text-slate-400">Yuk Mukofoti</div>
              <div className="font-mono-tech text-xs font-bold text-emerald-400 mt-0.5">
                {withCargo ? '+$700,000' : '+$500,000'}
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={handleLaunch}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Tog'ga Chiqishni Boshlash</span>
        </button>
      </div>
    </div>
  );
}
