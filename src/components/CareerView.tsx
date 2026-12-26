import { useState } from 'react';
import { ChevronRight, Flag, Lock, Play, Trophy, Users } from 'lucide-react';
import { CAREER_LEVELS, CARS, TRACKS, TRACK_MAP, computeCarStats, createDefaultTuning } from '../data/catalog.ts';
import { CareerLevel, PlayerProfile, RaceConfig, TrackId } from '../types/game.ts';

interface CareerViewProps {
  profile: PlayerProfile;
  onStartRace: (config: RaceConfig) => void;
}

const TIER_RANGES = [
  { index: 0, label: '1–20 · Havaskor', min: 1, max: 20 },
  { index: 1, label: '21–40 · Ko\'cha Pro', min: 21, max: 40 },
  { index: 2, label: '41–60 · GT Ustalar', min: 41, max: 60 },
  { index: 3, label: '61–80 · Superkar', min: 61, max: 80 },
  { index: 4, label: '81–100 · Apex 100', min: 81, max: 100 },
];

export function CareerView({ profile, onStartRace }: CareerViewProps) {
  const initialTier = Math.min(4, Math.floor((profile.level - 1) / 20));
  const [activeTier, setActiveTier] = useState(initialTier);
  const [quickTrack, setQuickTrack] = useState<TrackId>('desert_mega');
  const [quickRivals, setQuickRivals] = useState(17); // 18 total cars!
  const [quickLaps, setQuickLaps] = useState(2);

  const currentCar = CARS.find((c) => c.id === profile.selectedCarId) || CARS[0];
  const currentTuning = profile.tunings[currentCar.id] || createDefaultTuning(currentCar);
  const currentStats = computeCarStats(currentCar, currentTuning);

  const highestCompleted = Object.keys(profile.completedLevels).reduce(
    (max, k) => Math.max(max, Number(k)),
    0
  );
  const nextUnlockedLevel = Math.min(100, Math.max(profile.level, highestCompleted + 1));
  const featuredLevel = CAREER_LEVELS[nextUnlockedLevel - 1];

  const tierLevels = CAREER_LEVELS.filter((l) => l.tierIndex === activeTier);

  const launchCareerLevel = (lvl: CareerLevel) => {
    onStartRace({
      mode: 'career',
      title: lvl.title,
      trackId: lvl.trackId,
      laps: lvl.laps,
      rivalsCount: lvl.rivalsCount,
      aiSkill: lvl.aiSkill,
      careerLevel: lvl.level,
      rewardCredits: lvl.rewardCredits,
      rewardXp: lvl.rewardXp,
    });
  };

  const launchMegaQuickRace = () => {
    const t = TRACK_MAP[quickTrack];
    onStartRace({
      mode: 'quick',
      title: `Katta Poyga · ${t.name}`,
      trackId: quickTrack,
      laps: quickLaps,
      rivalsCount: quickRivals,
      aiSkill: 0.85,
      rewardCredits: 3500 + quickRivals * 450 * quickLaps,
      rewardXp: 450 + quickRivals * 65 * quickLaps,
    });
  };

  return (
    <div className="space-y-8">
      {/* Top 2-Column Hero: Next Career Stage + Mega Race Customizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Featured Next Career Level */}
        <div className="lg:col-span-7 bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-400 font-medium mb-2">
              <span>Karyera Bosqichi</span>
              <span aria-hidden="true">·</span>
              <span>{featuredLevel.tierName}</span>
              <span aria-hidden="true">·</span>
              <span>Level {featuredLevel.level} / 100</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2">
              {featuredLevel.title}
            </h1>
            <p className="text-sm text-slate-400 mb-6">
              {TRACK_MAP[featuredLevel.trackId].subtitle}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-white/10">
              <div>
                <div className="text-xs text-slate-400">Raqiblar</div>
                <div className="font-display text-xl font-bold text-white tabular-nums">
                  {featuredLevel.rivalsCount + 1} ta mashina
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Aylanishlar</div>
                <div className="font-display text-xl font-bold text-white tabular-nums">
                  {featuredLevel.laps} ta
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Marra Mukofoti</div>
                <div className="font-mono-tech text-lg font-semibold text-emerald-400 tabular-nums">
                  $500,000
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Tajriba</div>
                <div className="font-mono-tech text-lg font-semibold text-amber-400 tabular-nums">
                  +{featuredLevel.rewardXp} XP
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              Tanlangan bolid: <span className="text-slate-100 font-medium">{currentCar.name}</span>{' '}
              <span aria-hidden="true">·</span> Reyting{' '}
              <span className="font-mono-tech text-amber-400">{currentStats.rating}</span>
              {' '}(Tavsiya: {featuredLevel.recommendedRating})
            </div>
            <button
              onClick={() => launchCareerLevel(featuredLevel)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Bosqichni Boshlash</span>
            </button>
          </div>
        </div>

        {/* Custom Mega Race Builder */}
        <div className="lg:col-span-5 bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-sky-400 font-medium mb-2">
              <span>Erkin Katta Poyga</span>
              <span aria-hidden="true">·</span>
              <span>18 tagacha ishtirokchi</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white mb-4">
              Katta Poyga Sozlamasi
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Trassa tanlang</label>
                <select
                  value={quickTrack}
                  onChange={(e) => setQuickTrack(e.target.value as TrackId)}
                  className="w-full bg-[#090B10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  {TRACKS.filter((t) => !t.isPointToPoint).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.lengthKm} km · {t.difficulty})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Raqiblar soni ({quickRivals} AI)
                  </label>
                  <input
                    type="range"
                    min={3}
                    max={17}
                    value={quickRivals}
                    onChange={(e) => setQuickRivals(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Aylanishlar ({quickLaps} lap)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={quickLaps}
                    onChange={(e) => setQuickLaps(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={launchMegaQuickRace}
            className="mt-6 w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-4 h-4 text-amber-400" />
            <span>{quickRivals + 1} Mashinali Katta Poygaga Kirish</span>
          </button>
        </div>
      </div>

      {/* 100-Level Roadmap Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              100 Bosqichli Karyera Xaritasi
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Har bir darajada raqiblar kuchayadi va mukofotlar ortadi · Har 10-daraja Mega-Final
            </p>
          </div>

          {/* Tier Segmented Tabs */}
          <div className="flex items-center gap-1 p-1 bg-[#11151F] border border-white/10 rounded-xl overflow-x-auto">
            {TIER_RANGES.map((tier) => (
              <button
                key={tier.index}
                onClick={() => setActiveTier(tier.index)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTier === tier.index
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>
        </div>

        {/* 20 Levels Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {tierLevels.map((lvl) => {
            const unlocked = lvl.level <= nextUnlockedLevel;
            const bestRank = profile.completedLevels[lvl.level];
            const track = TRACK_MAP[lvl.trackId];

            return (
              <button
                key={lvl.level}
                disabled={!unlocked}
                onClick={() => launchCareerLevel(lvl)}
                className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                  !unlocked
                    ? 'bg-[#0D1017]/60 border-white/5 opacity-55 cursor-not-allowed'
                    : lvl.isBoss
                      ? 'bg-[#17141D] border-amber-500/40 hover:border-amber-400 cursor-pointer'
                      : 'bg-[#11151F] border-white/10 hover:border-white/25 cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span
                      className={`font-mono-tech font-bold ${
                        lvl.isBoss ? 'text-amber-400' : 'text-slate-300'
                      }`}
                    >
                      LEVEL {lvl.level}
                      {lvl.isBoss ? ' · MEGA' : ''}
                    </span>
                    {!unlocked ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    ) : bestRank ? (
                      <span className="flex items-center gap-1 text-emerald-400 font-mono-tech">
                        <Trophy className="w-3.5 h-3.5" /> #{bestRank}
                      </span>
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div className="font-semibold text-sm text-white truncate">{track.name}</div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-white/5">
                  <span className="flex items-center gap-1 tabular-nums">
                    <Users className="w-3.5 h-3.5" /> {lvl.rivalsCount + 1} · {lvl.laps} aylanish
                  </span>
                  <span className="font-mono-tech text-emerald-400 tabular-nums">
                    $500,000
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
