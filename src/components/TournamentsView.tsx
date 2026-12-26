import { Award, Flag, Lock, Play, RotateCcw, Trophy } from 'lucide-react';
import { F1_POINTS, TOURNAMENTS, TRACK_MAP } from '../data/catalog.ts';
import {
  ActiveTournamentProgress,
  PlayerProfile,
  RaceConfig,
  TournamentSpec,
} from '../types/game.ts';

interface TournamentsViewProps {
  profile: PlayerProfile;
  activeTournament: ActiveTournamentProgress | null;
  onStartTournament: (spec: TournamentSpec) => void;
  onContinueTournament: (config: RaceConfig) => void;
  onAbandonTournament: () => void;
}

export function TournamentsView({
  profile,
  activeTournament,
  onStartTournament,
  onContinueTournament,
  onAbandonTournament,
}: TournamentsViewProps) {
  const activeSpec = activeTournament
    ? TOURNAMENTS.find((t) => t.id === activeTournament.tournamentId) || null
    : null;

  const sortedStandings = activeTournament
    ? Object.entries(activeTournament.standings)
        .map(([id, s]) => ({ id, ...s }))
        .sort((a, b) => b.points - a.points)
    : [];

  return (
    <div className="space-y-8">
      {/* Active Tournament Standings Panel */}
      {activeTournament && activeSpec && (
        <div className="bg-[#11151F] border border-amber-500/40 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-amber-400 font-medium">
                Faol Turnir · Bosqich {activeTournament.currentRoundIndex + 1} /{' '}
                {activeSpec.rounds.length}
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                {activeSpec.name}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onAbandonTournament}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Turnirni bekor qilish</span>
              </button>
              <button
                onClick={() => {
                  const round = activeSpec.rounds[activeTournament.currentRoundIndex];
                  onContinueTournament({
                    mode: 'tournament',
                    title: `${activeSpec.name} · ${round.roundNumber}-bosqich`,
                    trackId: round.trackId,
                    laps: round.laps,
                    rivalsCount: activeSpec.rivalsCount,
                    aiSkill: activeSpec.aiSkill,
                    tournamentId: activeSpec.id,
                    tournamentRoundIndex: activeTournament.currentRoundIndex,
                    rewardCredits: Math.round(activeSpec.prizePool * 0.25),
                    rewardXp: Math.round(activeSpec.xpBonus * 0.3),
                  });
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Keyingi Bosqichni Boshlash</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Rounds Progress */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-xs font-medium text-slate-400">Turnir Taqvim Rejasi</div>
              {activeSpec.rounds.map((r, idx) => {
                const done = idx < activeTournament.currentRoundIndex;
                const current = idx === activeTournament.currentRoundIndex;
                const track = TRACK_MAP[r.trackId];
                return (
                  <div
                    key={r.roundNumber}
                    className={`p-3.5 rounded-xl border flex items-center justify-between ${
                      current
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : done
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-[#0B0E14] border-white/5'
                    }`}
                  >
                    <div>
                      <div className="text-xs text-slate-400">
                        {r.roundNumber}-Bosqich · {r.laps} aylanish
                      </div>
                      <div className="font-semibold text-sm text-white">{track.name}</div>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        done
                          ? 'text-emerald-400'
                          : current
                            ? 'text-amber-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {done ? 'Tugadi' : current ? 'Navbatdagi' : 'Kutilmoqda'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Championship Points Table */}
            <div className="lg:col-span-7 bg-[#0B0E14] border border-white/10 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">Turnir Jadvali (Top 8)</span>
                <span className="text-[11px] text-slate-500">
                  Ochko: 1-o'rin {F1_POINTS[0]} · 2-o'rin {F1_POINTS[1]} · 3-o'rin {F1_POINTS[2]}
                </span>
              </div>
              <div className="space-y-1.5">
                {sortedStandings.slice(0, 8).map((row, idx) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm ${
                      row.isPlayer
                        ? 'bg-amber-500/15 text-amber-300 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tech w-5 text-slate-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="truncate">{row.name}</span>
                    </div>
                    <span className="font-mono-tech font-bold tabular-nums">
                      {row.points} ball
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* All 4 Championship Cups */}
      <div>
        <div className="mb-4">
          <h1 className="font-display text-2xl font-bold text-white">
            Chempionat Turnirlari
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Har bir turnir 3 ta bosqichdan iborat · Umumiy ochkolar bo'yicha chempion kubogini qo'lga kiriting
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {TOURNAMENTS.map((cup) => {
            const locked = profile.level < cup.minLevel;
            const wonBefore = profile.tournamentWins.includes(cup.id);
            const isActive = activeTournament?.tournamentId === cup.id;

            return (
              <div
                key={cup.id}
                className="bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-2">
                    <span className="text-amber-400 font-medium">
                      {cup.rivalsCount + 1} Mashina · 3 Bosqich · Min Level {cup.minLevel}
                    </span>
                    {wonBefore && (
                      <span className="flex items-center gap-1 text-emerald-400 font-medium">
                        <Award className="w-3.5 h-3.5" /> Chempion
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{cup.name}</h3>
                  <p className="text-xs text-slate-400 mt-1">{cup.subtitle}</p>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-300">
                    {cup.rounds.map((r) => (
                      <div key={r.roundNumber} className="flex items-center justify-between py-1 border-b border-white/5 last:border-0">
                        <span>
                          {r.roundNumber}. {TRACK_MAP[r.trackId].name}
                        </span>
                        <span className="text-slate-400 tabular-nums">{r.laps} aylanish</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                  <div>
                    <div className="text-[11px] text-slate-400">Kubok Mukofoti</div>
                    <div className="font-mono-tech text-lg font-bold text-emerald-400 tabular-nums">
                      ${cup.prizePool.toLocaleString()}
                    </div>
                  </div>

                  {locked ? (
                    <div className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-400 text-xs font-medium">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Level {cup.minLevel} da ochiladi</span>
                    </div>
                  ) : (
                    <button
                      disabled={isActive}
                      onClick={() => onStartTournament(cup)}
                      className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-display font-bold text-sm transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Trophy className="w-4 h-4" />
                          <span>Faol Turnir</span>
                        </>
                      ) : (
                        <>
                          <Flag className="w-4 h-4" />
                          <span>Turnirga Kirish</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
