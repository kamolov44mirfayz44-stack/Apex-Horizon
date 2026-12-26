import { useState } from 'react';
import { Check, ShoppingBag } from 'lucide-react';
import { CARS, computeCarStats, createDefaultTuning } from '../data/catalog.ts';
import { GaragePreviewCanvas } from '../engine/GaragePreviewCanvas.tsx';
import { CarSpec, PlayerProfile } from '../types/game.ts';

interface ShowroomViewProps {
  profile: PlayerProfile;
  onBuyCar: (car: CarSpec) => void;
  onSelectCar: (carId: string) => void;
}

export function ShowroomView({ profile, onBuyCar, onSelectCar }: ShowroomViewProps) {
  const [inspectId, setInspectId] = useState(profile.selectedCarId);
  const inspectedCar = CARS.find((c) => c.id === inspectId) || CARS[0];
  const inspectedTuning =
    profile.tunings[inspectedCar.id] || createDefaultTuning(inspectedCar);
  const stats = computeCarStats(inspectedCar, inspectedTuning);

  const isOwned = profile.ownedCarIds.includes(inspectedCar.id);
  const isSelected = profile.selectedCarId === inspectedCar.id;
  const canAfford = profile.credits >= inspectedCar.price;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: 3D Showroom Preview + Purchase Card */}
      <div className="lg:col-span-7 flex flex-col gap-4">
        <div className="h-[360px] lg:h-[440px]">
          <GaragePreviewCanvas car={inspectedCar} tuning={inspectedTuning} />
        </div>

        <div className="bg-[#11151F] border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <span>{inspectedCar.carClass}</span>
              <span aria-hidden="true">·</span>
              <span>Tavsiya etilgan daraja: Level {inspectedCar.unlockLevel}+</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              {inspectedCar.name}
            </h2>
            <p className="text-xs text-slate-400 mt-1">{inspectedCar.subtitle}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isOwned ? (
              <button
                onClick={() => onSelectCar(inspectedCar.id)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : 'bg-white/10 hover:bg-white/15 text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{isSelected ? 'Tanlangan' : 'Tanlash'}</span>
              </button>
            ) : (
              <button
                disabled={!canAfford}
                onClick={() => onBuyCar(inspectedCar)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl font-display font-bold text-sm transition-colors whitespace-nowrap ${
                  canAfford
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Sotib olish · ${inspectedCar.price.toLocaleString()}</span>
              </button>
            )}
          </div>
        </div>

        {/* Spec Bars */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#11151F] border border-white/10 rounded-2xl p-4">
          <div>
            <div className="text-xs text-slate-400">Max Tezlik</div>
            <div className="font-mono-tech text-lg font-bold text-white tabular-nums">
              {stats.topSpeedKmh} km/h
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Tezlanish</div>
            <div className="font-mono-tech text-lg font-bold text-amber-400 tabular-nums">
              {stats.acceleration}/100
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Boshqaruv</div>
            <div className="font-mono-tech text-lg font-bold text-sky-400 tabular-nums">
              {stats.handling}/100
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Reyting</div>
            <div className="font-mono-tech text-lg font-bold text-emerald-400 tabular-nums">
              {stats.rating}
            </div>
          </div>
        </div>
      </div>

      {/* Right: All 8 Cars Catalog */}
      <div className="lg:col-span-5 space-y-2.5 max-h-[660px] overflow-y-auto pr-1">
        {CARS.map((car) => {
          const owned = profile.ownedCarIds.includes(car.id);
          const active = car.id === inspectId;

          return (
            <button
              key={car.id}
              onClick={() => setInspectId(car.id)}
              className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                active
                  ? 'bg-[#171C29] border-amber-500'
                  : 'bg-[#11151F] border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-4 h-10 rounded-sm shrink-0"
                  style={{ backgroundColor: car.defaultColor }}
                />
                <div className="min-w-0">
                  <div className="text-xs text-slate-400">
                    {car.carClass} · {car.baseTopSpeedKmh} km/h
                  </div>
                  <div className="font-display font-bold text-base text-white truncate">
                    {car.name}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                {owned ? (
                  <span className="text-xs font-medium text-emerald-400">Garajda bor</span>
                ) : (
                  <span className="font-mono-tech text-sm font-semibold text-amber-400 tabular-nums">
                    ${car.price.toLocaleString()}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
