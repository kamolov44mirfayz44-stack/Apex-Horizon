import { useState } from 'react';
import { Check, Palette, Sliders, Sparkles, Wrench } from 'lucide-react';
import {
  CARS,
  NITRO_COLORS,
  PAINT_SWATCHES,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  computeCarStats,
  createDefaultTuning,
  getUpgradeCost,
} from '../data/catalog.ts';
import { GaragePreviewCanvas } from '../engine/GaragePreviewCanvas.tsx';
import { CarTuning, PlayerProfile } from '../types/game.ts';

interface GarageTuningViewProps {
  profile: PlayerProfile;
  onSelectCar: (carId: string) => void;
  onUpdateTuning: (carId: string, nextTuning: CarTuning, creditCost: number) => void;
}

type TuningTab = 'performance' | 'visual';

export function GarageTuningView({
  profile,
  onSelectCar,
  onUpdateTuning,
}: GarageTuningViewProps) {
  const [tab, setTab] = useState<TuningTab>('performance');
  const ownedCars = CARS.filter((c) => profile.ownedCarIds.includes(c.id));
  const activeCar = ownedCars.find((c) => c.id === profile.selectedCarId) || ownedCars[0];
  const tuning = profile.tunings[activeCar.id] || createDefaultTuning(activeCar);
  const stats = computeCarStats(activeCar, tuning);

  const upgradeField = (
    key: 'engineLevel' | 'turboLevel' | 'tiresLevel' | 'gearboxLevel' | 'brakesLevel'
  ) => {
    const currentLvl = tuning[key];
    if (currentLvl >= 5) return;
    const cost = getUpgradeCost(currentLvl, Math.max(20000, activeCar.price));
    if (profile.credits < cost) return;
    onUpdateTuning(activeCar.id, { ...tuning, [key]: currentLvl + 1 }, cost);
  };

  const performanceItems: Array<{
    key: 'engineLevel' | 'turboLevel' | 'tiresLevel' | 'gearboxLevel' | 'brakesLevel';
    name: string;
    desc: string;
  }> = [
    { key: 'engineLevel', name: 'Dvigatel (Engine)', desc: 'Maksimal tezlik va ot kuchini oshiradi' },
    { key: 'turboLevel', name: 'Turbo & Nitro', desc: 'Nitro kuchi va tezlanish portlashini oshiradi' },
    { key: 'tiresLevel', name: 'Shinalar & Podveska', desc: 'Burilishlarda ushlab turish va drift nazorati' },
    { key: 'gearboxLevel', name: 'Uzatmalar Qutisi', desc: 'Startdan tezlanish va uzatma almashuvi' },
    { key: 'brakesLevel', name: 'Tormoz Tizimi', desc: 'O\'tkir burilishlar oldidan tez sekinlashish' },
  ];

  return (
    <div className="space-y-6">
      {/* Owned Cars Strip */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {ownedCars.map((c) => {
          const isSelected = c.id === activeCar.id;
          return (
            <button
              key={c.id}
              onClick={() => onSelectCar(c.id)}
              className={`px-4 py-2.5 rounded-xl border text-left transition-colors cursor-pointer shrink-0 ${
                isSelected
                  ? 'bg-amber-500/15 border-amber-500 text-white'
                  : 'bg-[#11151F] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="text-xs text-slate-400">{c.carClass}</div>
              <div className="font-display font-bold text-sm whitespace-nowrap">{c.name}</div>
            </button>
          );
        })}
      </div>

      {/* Main Split: 3D Showroom + Tuning Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 3D Interactive Garage */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="h-[380px] lg:h-[460px]">
            <GaragePreviewCanvas car={activeCar} tuning={tuning} />
          </div>

          {/* Live Telemetry Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#11151F] border border-white/10 rounded-2xl p-4">
            <div>
              <div className="text-xs text-slate-400">Max Tezlik</div>
              <div className="font-display text-xl font-bold text-white tabular-nums">
                {stats.topSpeedKmh} km/h
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Tezlanish</div>
              <div className="font-display text-xl font-bold text-amber-400 tabular-nums">
                {stats.acceleration}/100
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Boshqaruv</div>
              <div className="font-display text-xl font-bold text-sky-400 tabular-nums">
                {stats.handling}/100
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Nitro Kuchi</div>
              <div className="font-display text-xl font-bold text-emerald-400 tabular-nums">
                {stats.nitroPower}/100
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Umumiy Reyting</div>
              <div className="font-display text-xl font-bold text-white tabular-nums">
                {stats.rating}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Tuning Controls */}
        <div className="lg:col-span-5 bg-[#11151F] border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">{activeCar.name}</h2>
                <p className="text-xs text-slate-400">{activeCar.subtitle}</p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#090B10] rounded-lg border border-white/10">
                <button
                  onClick={() => setTab('performance')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    tab === 'performance'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Texnik</span>
                </button>
                <button
                  onClick={() => setTab('visual')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    tab === 'visual'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Tashqi</span>
                </button>
              </div>
            </div>

            {tab === 'performance' ? (
              <div className="space-y-3">
                {performanceItems.map((item) => {
                  const lvl = tuning[item.key];
                  const isMax = lvl >= 5;
                  const cost = isMax ? 0 : getUpgradeCost(lvl, Math.max(20000, activeCar.price));
                  const canAfford = profile.credits >= cost;

                  return (
                    <div
                      key={item.key}
                      className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{item.name}</span>
                          <span className="font-mono-tech text-xs text-amber-400">Lv {lvl}/5</span>
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-0.5">{item.desc}</p>
                        <div className="flex gap-1 mt-2">
                          {[1, 2, 3, 4, 5].map((step) => (
                            <div
                              key={step}
                              className={`h-1.5 w-7 rounded-sm ${
                                step <= lvl ? 'bg-amber-500' : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        disabled={isMax || !canAfford}
                        onClick={() => upgradeField(item.key)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-mono-tech font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          isMax
                            ? 'bg-emerald-500/15 text-emerald-400 cursor-default'
                            : canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'MAX' : `$${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Paint Colors */}
                <div>
                  <div className="text-xs text-slate-400 mb-2 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" /> Kuzov rangi (Metallik Clearcoat)
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {PAINT_SWATCHES.map((sw) => {
                      const active = tuning.paintColor.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          title={sw.name}
                          onClick={() =>
                            onUpdateTuning(
                              activeCar.id,
                              { ...tuning, paintColor: sw.hex, accentColor: sw.accent },
                              0
                            )
                          }
                          className={`h-9 rounded-lg border-2 flex items-center justify-center cursor-pointer transition-transform ${
                            active ? 'border-white scale-105' : 'border-white/15 hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        >
                          {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rim Style */}
                <div>
                  <div className="text-xs text-slate-400 mb-2">G'ildirak disklari</div>
                  <div className="grid grid-cols-2 gap-2">
                    {RIM_OPTIONS.map((rim) => {
                      const active = tuning.rimStyle === rim.id;
                      return (
                        <button
                          key={rim.id}
                          onClick={() =>
                            onUpdateTuning(activeCar.id, { ...tuning, rimStyle: rim.id }, 0)
                          }
                          className={`px-3 py-2 rounded-lg border text-xs font-medium text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-500 text-white'
                              : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {rim.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Spoiler */}
                <div>
                  <div className="text-xs text-slate-400 mb-2">Orqa Spoiler (Aerodinamika)</div>
                  <div className="grid grid-cols-2 gap-2">
                    {SPOILER_OPTIONS.map((sp) => {
                      const active = tuning.spoilerStyle === sp.id;
                      return (
                        <button
                          key={sp.id}
                          onClick={() =>
                            onUpdateTuning(activeCar.id, { ...tuning, spoilerStyle: sp.id }, 0)
                          }
                          className={`px-3 py-2 rounded-lg border text-xs font-medium text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-500 text-white'
                              : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span>{sp.name}</span>
                          {sp.handlingBonus > 0 && (
                            <span className="text-emerald-400 ml-1.5">+{sp.handlingBonus}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Livery Stripe & Nitro Flame Color */}
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    onClick={() =>
                      onUpdateTuning(
                        activeCar.id,
                        { ...tuning, liveryStripe: !tuning.liveryStripe },
                        0
                      )
                    }
                    className={`px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      tuning.liveryStripe
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300'
                    }`}
                  >
                    Poyga Chizig'i: {tuning.liveryStripe ? 'Yoqilgan' : 'O\'chirilgan'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    {NITRO_COLORS.map((nc) => (
                      <button
                        key={nc.hex}
                        title={nc.name}
                        onClick={() =>
                          onUpdateTuning(activeCar.id, { ...tuning, nitroColor: nc.hex }, 0)
                        }
                        className={`w-6 h-6 rounded-md border cursor-pointer ${
                          tuning.nitroColor === nc.hex ? 'border-white scale-110' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: nc.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
