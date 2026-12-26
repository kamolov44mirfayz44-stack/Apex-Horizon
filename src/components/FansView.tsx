import { CheckCircle2, Coins, Sparkles, Trophy, Users } from 'lucide-react';
import { FAN_PACKAGES, FAN_REWARD_PER_PERSON, FanPackageSpec } from '../data/catalog.ts';
import { PlayerProfile } from '../types/game.ts';

interface FansViewProps {
  profile: PlayerProfile;
  onBuyFans: (pkg: FanPackageSpec) => void;
}

function getStadiumTier(fanCount: number): { name: string; nextAt: number | null } {
  if (fanCount >= 5000) return { name: 'Afsonaviy Mega-Stadion', nextAt: null };
  if (fanCount >= 2000) return { name: 'Jahon Gran-Prisi Arenasi', nextAt: 5000 };
  if (fanCount >= 800) return { name: 'Milliy Avtodrom Tribunasi', nextAt: 2000 };
  if (fanCount >= 300) return { name: 'Shahar Katta Tribunasi', nextAt: 800 };
  return { name: 'Mahalliy Fan-Klub', nextAt: 300 };
}

export function FansView({ profile, onBuyFans }: FansViewProps) {
  const fanCount = profile.fanCount ?? 100;
  const fanBonusPerRace = fanCount * FAN_REWARD_PER_PERSON;
  const tier = getStadiumTier(fanCount);
  const progressPct = tier.nextAt ? Math.min(100, Math.round((fanCount / tier.nextAt) * 100)) : 100;

  return (
    <div className="space-y-6">
      {/* Stadium Overview Banner */}
      <section className="bg-[#11151F] border border-white/10 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-semibold text-amber-300">
              <Users className="w-3.5 h-3.5" />
              <span>Barcha Zonalarda Jonli Muxlislar</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Muxlislar &amp; Stadion Tribunasi
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Poyga trassasining barcha 8 ta zonasidagi katta tribunalar va VIP joylarda odamlar sizni olqishlab qo&apos;llab-quvvatlaydi. Muxlislar soni qancha ko&apos;p bo&apos;lsa, har bir marra uchun shuncha ko&apos;p pul olasiz!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="bg-[#0B0E14] border border-white/10 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400">Jami Muxlislar</div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-amber-400 tabular-nums mt-0.5">
                {fanCount.toLocaleString()} ta
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{tier.name}</div>
            </div>

            <div className="bg-[#0B0E14] border border-emerald-500/30 rounded-xl px-4 py-3">
              <div className="text-xs text-slate-400">Har Poygada Qo&apos;shimcha Pul</div>
              <div className="font-mono-tech text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
                +${fanBonusPerRace.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-300/80 mt-1">
                1 odam = +${FAN_REWARD_PER_PERSON.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span>Stadion To&apos;lishi ({tier.name})</span>
            <span className="font-mono-tech text-slate-200">
              {tier.nextAt ? `${fanCount.toLocaleString()} / ${tier.nextAt.toLocaleString()}` : 'Maksimal Stadion!'}
            </span>
          </div>
          <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Purchasable Spectator / Crowd Packages */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>Odamlar (Muxlislar) Sotib Olish</span>
          </h2>
          <span className="text-xs text-slate-400">
            Balansingiz:{' '}
            <strong className="font-mono-tech text-emerald-400">${profile.credits.toLocaleString()}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FAN_PACKAGES.map((pkg) => {
            const canAfford = profile.credits >= pkg.price;
            const perRaceGain = pkg.fansAdded * FAN_REWARD_PER_PERSON;
            return (
              <div
                key={pkg.id}
                className="bg-[#11151F] border border-white/10 hover:border-amber-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-300">
                      {pkg.badge}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-mono-tech text-emerald-400 font-semibold">
                      <Coins className="w-3.5 h-3.5" />
                      +${perRaceGain.toLocaleString()} / poyga
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-bold text-white">{pkg.title}</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{pkg.subtitle}</p>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Narxi:</span>
                    <span className="font-mono-tech text-lg font-bold text-white tabular-nums">
                      ${pkg.price.toLocaleString()}
                    </span>
                  </div>

                  <button
                    onClick={() => onBuyFans(pkg)}
                    disabled={!canAfford}
                    className={`w-full py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                      canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>+{pkg.fansAdded.toLocaleString()} ta Odam Sotib Olish</span>
                      </>
                    ) : (
                      <>
                        <Trophy className="w-4 h-4" />
                        <span>Mablag&apos; yetarli emas</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
