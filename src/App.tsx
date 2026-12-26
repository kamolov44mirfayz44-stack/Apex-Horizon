import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AI_RACER_NAMES,
  CAREER_LEVELS,
  CARS,
  F1_POINTS,
  FAN_REWARD_PER_PERSON,
  FanPackageSpec,
  TOURNAMENTS,
  TRACK_MAP,
  computeCarStats,
  createDefaultTuning,
  createInitialProfile,
  getXpForNextLevel,
} from './data/catalog.ts';
import { CareerView } from './components/CareerView.tsx';
import { FansView } from './components/FansView.tsx';
import { GarageTuningView } from './components/GarageTuningView.tsx';
import { MountainClimbView } from './components/MountainClimbView.tsx';
import { MultiplayerView } from './components/MultiplayerView.tsx';
import { RaceResultsModal } from './components/RaceResultsModal.tsx';
import { ShowroomView } from './components/ShowroomView.tsx';
import { TournamentsView } from './components/TournamentsView.tsx';
import { RaceCanvas } from './engine/RaceCanvas.tsx';
import {
  ActiveTournamentProgress,
  CarSpec,
  CarTuning,
  PlayerProfile,
  RaceConfig,
  RacerResult,
  RemoteRacerTelemetry,
  RoomStatePayload,
  TournamentSpec,
  TrackId,
} from './types/game.ts';

type AppTab = 'career' | 'mountain' | 'fans' | 'garage' | 'showroom' | 'tournaments' | 'multiplayer';

const PROFILE_STORAGE_KEY = 'apex_horizon_profile_v1';
const TOURNAMENT_STORAGE_KEY = 'apex_horizon_tournament_v1';

function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerProfile;
      if (parsed && Array.isArray(parsed.ownedCarIds) && parsed.ownedCarIds.length > 0) {
        return {
          ...parsed,
          fanCount: typeof parsed.fanCount === 'number' ? parsed.fanCount : 100,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialProfile();
}

function loadActiveTournament(): ActiveTournamentProgress | null {
  try {
    const raw = localStorage.getItem(TOURNAMENT_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ActiveTournamentProgress;
  } catch {
    // ignore
  }
  return null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('career');
  const [profile, setProfile] = useState<PlayerProfile>(loadProfile);
  const [activeTournament, setActiveTournament] = useState<ActiveTournamentProgress | null>(
    loadActiveTournament
  );
  const [activeRace, setActiveRace] = useState<RaceConfig | null>(null);
  const mountainFinesRef = useRef(0);
  const [raceResults, setRaceResults] = useState<{
    config: RaceConfig;
    results: RacerResult[];
    earnedCredits: number;
    earnedXp: number;
    leveledUpTo: number | null;
    finesPaid: number;
    fanCount: number;
    fanBonus: number;
  } | null>(null);

  // Multiplayer WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const remoteTelemetryRef = useRef<Record<string, RemoteRacerTelemetry>>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [mpRoom, setMpRoom] = useState<RoomStatePayload | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const mpPlayerIdRef = useRef(mpPlayerId);
  mpPlayerIdRef.current = mpPlayerId;

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      if (activeTournament) {
        localStorage.setItem(TOURNAMENT_STORAGE_KEY, JSON.stringify(activeTournament));
      } else {
        localStorage.removeItem(TOURNAMENT_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [activeTournament]);

  // Connect WebSocket when app loads (auto-reconnect)
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer = 0;

    const connect = () => {
      if (closedByUnmount) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setMpError(null);
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };

      ws.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data));
        } catch {
          return;
        }

        const type = String(msg.type || '');
        if (type === 'error') {
          setMpError(String(msg.message || 'Xatolik yuz berdi'));
          return;
        }
        if (type === 'room:joined') {
          setMpError(null);
          setMpPlayerId(String(msg.playerId));
          setMpRoom(msg.room as RoomStatePayload);
          return;
        }
        if (type === 'room:state') {
          setMpRoom(msg.room as RoomStatePayload);
          return;
        }
        if (type === 'race:telemetry') {
          const t = msg.telemetry as RemoteRacerTelemetry;
          if (t && t.id) {
            remoteTelemetryRef.current[t.id] = t;
          }
          return;
        }
        if (type === 'race:start') {
          const room = msg.room as RoomStatePayload;
          setMpRoom(room);
          remoteTelemetryRef.current = {};
          const pid = mpPlayerIdRef.current || '';
          const trackName = TRACK_MAP[room.trackId].name;
          setActiveRace({
            mode: 'multiplayer',
            title: room.isTournament
              ? `Online Turnir · ${room.tournamentRound}/${room.tournamentTotalRounds}-bosqich`
              : `Online Poyga · ${trackName}`,
            trackId: room.trackId,
            laps: room.laps,
            rivalsCount: room.aiCount,
            aiSkill: 0.88,
            rewardCredits: 6000 + room.laps * 2000 + room.players.length * 1500,
            rewardXp: 800 + room.laps * 350,
            roomCode: room.code,
            playerId: pid,
            isHost: room.hostId === pid,
            gridSeed: Number(msg.gridSeed || 1),
            multiplayerPlayers: room.players,
          });
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const enterRace = useCallback((cfg: RaceConfig) => {
    mountainFinesRef.current = 0;
    setActiveRace(cfg);
    if (typeof window !== 'undefined') {
      const isTouch =
        window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
      if (isTouch) {
        try {
          const docEl = document.documentElement as HTMLElement & {
            webkitRequestFullscreen?: () => Promise<void>;
          };
          if (!document.fullscreenElement) {
            if (docEl.requestFullscreen) {
              docEl.requestFullscreen().catch(() => {});
            } else if (docEl.webkitRequestFullscreen) {
              docEl.webkitRequestFullscreen().catch?.(() => {});
            }
          }
          const ori = screen.orientation as ScreenOrientation & {
            lock?: (orientation: string) => Promise<void>;
          };
          ori?.lock?.('landscape')?.catch(() => {});
        } catch {
          // ignore if browser blocks orientation lock
        }
      }
    }
  }, []);

  const selectedCar = CARS.find((c) => c.id === profile.selectedCarId) || CARS[0];
  const selectedTuning = profile.tunings[selectedCar.id] || createDefaultTuning(selectedCar);
  const selectedStats = computeCarStats(selectedCar, selectedTuning);

  const handleSelectCar = (carId: string) => {
    setProfile((prev) => ({
      ...prev,
      selectedCarId: carId,
    }));
    if (mpRoom) {
      const car = CARS.find((c) => c.id === carId) || CARS[0];
      const tuning = profile.tunings[carId] || createDefaultTuning(car);
      sendWs({ type: 'room:update', carId, tuning });
    }
  };

  const handleBuyCar = (car: CarSpec) => {
    setProfile((prev) => {
      if (prev.ownedCarIds.includes(car.id) || prev.credits < car.price) return prev;
      return {
        ...prev,
        credits: prev.credits - car.price,
        ownedCarIds: [...prev.ownedCarIds, car.id],
        selectedCarId: car.id,
        tunings: {
          ...prev.tunings,
          [car.id]: prev.tunings[car.id] || createDefaultTuning(car),
        },
      };
    });
  };

  const handleUpdateTuning = (carId: string, nextTuning: CarTuning, creditCost: number) => {
    setProfile((prev) => {
      if (prev.credits < creditCost) return prev;
      const updated = {
        ...prev,
        credits: prev.credits - creditCost,
        tunings: {
          ...prev.tunings,
          [carId]: nextTuning,
        },
      };
      if (mpRoom && carId === prev.selectedCarId) {
        sendWs({ type: 'room:update', carId, tuning: nextTuning });
      }
      return updated;
    });
  };

  const handleBuyFans = (pkg: FanPackageSpec) => {
    setProfile((prev) => {
      if (prev.credits < pkg.price) return prev;
      return {
        ...prev,
        credits: prev.credits - pkg.price,
        fanCount: (prev.fanCount ?? 100) + pkg.fansAdded,
      };
    });
  };

  const handleStartTournament = (spec: TournamentSpec) => {
    const standings: ActiveTournamentProgress['standings'] = {
      player: {
        name: profile.nickname || 'Siz',
        points: 0,
        isPlayer: true,
        carName: selectedCar.name,
      },
    };
    for (let i = 0; i < spec.rivalsCount; i++) {
      standings[`ai_${i}`] = {
        name: AI_RACER_NAMES[i % AI_RACER_NAMES.length],
        points: 0,
        isPlayer: false,
        carName: 'Raqib GT',
      };
    }
    const progress: ActiveTournamentProgress = {
      tournamentId: spec.id,
      currentRoundIndex: 0,
      standings,
    };
    setActiveTournament(progress);

    const firstRound = spec.rounds[0];
    enterRace({
      mode: 'tournament',
      title: `${spec.name} · 1-bosqich`,
      trackId: firstRound.trackId,
      laps: firstRound.laps,
      rivalsCount: spec.rivalsCount,
      aiSkill: spec.aiSkill,
      tournamentId: spec.id,
      tournamentRoundIndex: 0,
      rewardCredits: Math.round(spec.prizePool * 0.25),
      rewardXp: Math.round(spec.xpBonus * 0.3),
    });
  };

  const handleFinishRace = useCallback(
    (results: RacerResult[]) => {
      const cfg = activeRace;
      if (!cfg) return;

      if (cfg.mode === 'multiplayer' && cfg.isHost) {
        sendWs({ type: 'race:finish', results });
      }

      const playerRes = results.find((r) => r.isPlayer);
      const pos = playerRes?.position ?? results.length;

      const currentFans = profileRef.current.fanCount ?? 100;
      const fanBonus = currentFans * FAN_REWARD_PER_PERSON;
      const baseCredits =
        cfg.mode === 'mountain'
          ? cfg.withCargo
            ? 700000
            : 500000
          : 500000;
      let earnedCredits = baseCredits + fanBonus;
      let earnedXp = Math.round(cfg.rewardXp * (pos === 1 ? 1 : 0.65));

      // Update Singleplayer Tournament Points
      if (cfg.mode === 'tournament' && cfg.tournamentId && activeTournament) {
        const spec = TOURNAMENTS.find((t) => t.id === cfg.tournamentId);
        if (spec) {
          const nextStandings = { ...activeTournament.standings };
          for (const r of results) {
            const key = r.isPlayer ? 'player' : r.id;
            const pts = F1_POINTS[r.position - 1] || 0;
            if (!nextStandings[key]) {
              nextStandings[key] = {
                name: r.name,
                points: 0,
                isPlayer: r.isPlayer,
                carName: r.carName,
              };
            }
            nextStandings[key] = {
              ...nextStandings[key],
              points: nextStandings[key].points + pts,
            };
          }

          const nextIdx = activeTournament.currentRoundIndex + 1;
          if (nextIdx >= spec.rounds.length) {
            // Tournament completed!
            const sorted = Object.entries(nextStandings).sort((a, b) => b[1].points - a[1].points);
            const playerWonCup = sorted[0]?.[0] === 'player';
            if (playerWonCup) {
              earnedCredits += spec.prizePool;
              earnedXp += spec.xpBonus;
              setProfile((prev) => ({
                ...prev,
                tournamentWins: prev.tournamentWins.includes(spec.id)
                  ? prev.tournamentWins
                  : [...prev.tournamentWins, spec.id],
              }));
            }
            setActiveTournament(null);
          } else {
            setActiveTournament({
              ...activeTournament,
              currentRoundIndex: nextIdx,
              standings: nextStandings,
            });
          }
        }
      }

      let leveledUpTo: number | null = null;
      setProfile((prev) => {
        let xp = prev.xp + earnedXp;
        let level = prev.level;
        while (level < 100 && xp >= getXpForNextLevel(level)) {
          xp -= getXpForNextLevel(level);
          level += 1;
          leveledUpTo = level;
        }
        const nextCompleted = { ...prev.completedLevels };
        if (cfg.careerLevel) {
          const existing = nextCompleted[cfg.careerLevel];
          if (!existing || pos < existing) {
            nextCompleted[cfg.careerLevel] = pos;
          }
        }
        return {
          ...prev,
          level,
          xp,
          credits: prev.credits + earnedCredits,
          completedLevels: nextCompleted,
          totalRaces: prev.totalRaces + 1,
          totalWins: prev.totalWins + (pos === 1 ? 1 : 0),
        };
      });

      const finesPaid = mountainFinesRef.current;
      mountainFinesRef.current = 0;
      setActiveRace(null);
      setRaceResults({
        config: cfg,
        results,
        earnedCredits,
        earnedXp,
        leveledUpTo,
        finesPaid,
        fanCount: currentFans,
        fanBonus,
      });
    },
    [activeRace, activeTournament, sendWs]
  );

  const handlePayFine = useCallback((amount: number) => {
    mountainFinesRef.current += amount;
    setProfile((prev) => ({
      ...prev,
      credits: Math.max(0, prev.credits - amount),
    }));
  }, []);

  const handleSendTelemetry = useCallback(
    (packet: Omit<RemoteRacerTelemetry, 'id'>) => {
      sendWs({ type: 'race:telemetry', ...packet });
    },
    [sendWs]
  );

  const launchInstantQuickRace = () => {
    const nextLvl = CAREER_LEVELS[Math.min(99, profile.level - 1)];
    enterRace({
      mode: 'quick',
      title: `Tez Katta Poyga · ${TRACK_MAP[nextLvl.trackId].name}`,
      trackId: nextLvl.trackId,
      laps: 2,
      rivalsCount: 15,
      aiSkill: nextLvl.aiSkill,
      rewardCredits: 4500 + profile.level * 250,
      rewardXp: 550 + profile.level * 40,
    });
  };

  const xpNeeded = getXpForNextLevel(profile.level);
  const xpPercent = Math.min(100, Math.round((profile.xp / xpNeeded) * 100));

  return (
    <div className="min-h-screen flex flex-col bg-[#090B10] text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-white/10 bg-[#0B0E14]/95 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            onClick={() => setActiveTab('career')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Apex Horizon GP
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
            {(
              [
                ['career', 'Karyera'],
                ['mountain', "Tog'ga Chiqish"],
                ['fans', 'Muxlislar'],
                ['garage', 'Garaj & Salon'],
                ['tournaments', 'Turnirlar'],
                ['multiplayer', 'Multiplayer'],
              ] as Array<[AppTab, string]>
            ).map(([id, label]) => {
              const isSelected =
                activeTab === id || (id === 'garage' && activeTab === 'showroom');
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <button
            onClick={launchInstantQuickRace}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tez Poyga
          </button>
        </div>

        {/* Mobile / Landscape Tablet Nav Row */}
        <div className="lg:hidden flex items-center gap-2 px-4 pb-2.5 overflow-x-auto">
          {(
            [
              ['career', 'Karyera'],
              ['mountain', "Tog'ga Chiqish"],
              ['fans', 'Muxlislar'],
              ['garage', 'Tyuning'],
              ['showroom', 'Avtosalon'],
              ['tournaments', 'Turnirlar'],
              ['multiplayer', 'Multiplayer'],
            ] as Array<[AppTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'bg-white/5 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Player Career & Garage Summary Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[#11151F] border border-white/10 rounded-2xl p-4">
          <div>
            <label htmlFor="player-nickname-input" className="block text-xs text-slate-400">
              Haydovchi Nomi va Daraja
            </label>
            <div className="flex items-center gap-2 mt-1">
              <input
                id="player-nickname-input"
                type="text"
                value={profile.nickname}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    nickname: e.target.value.slice(0, 18),
                  }))
                }
                placeholder="Ismingizni kiriting"
                className="bg-[#090B10] border border-white/15 rounded-lg px-2.5 py-1 text-sm font-semibold text-white w-36 focus:outline-none focus:border-amber-500"
              />
              <span className="font-display text-sm font-bold text-amber-400 tabular-nums whitespace-nowrap">
                Lv {profile.level}/100
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${xpPercent}%` }}
              />
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Balans (Kredit)</div>
            <div className="font-mono-tech text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
              ${profile.credits.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Poygalar: {profile.totalRaces} · G'alabalar: {profile.totalWins}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-400">Faol Mashina</div>
              <div className="font-display text-lg font-bold text-white truncate mt-0.5">
                {selectedCar.name}
              </div>
              <div className="text-xs text-slate-400 mt-1 tabular-nums">
                {selectedStats.topSpeedKmh} km/h · Reyting {selectedStats.rating}
              </div>
            </div>
            <button
              onClick={() => setActiveTab('garage')}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Tyuning
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">Muxlislar (Odamlar)</div>
              <div className="font-display text-lg font-bold text-amber-400 tabular-nums mt-0.5">
                {(profile.fanCount ?? 100).toLocaleString()} ta
              </div>
              <div className="text-xs text-emerald-400/90 mt-1 tabular-nums">
                +${((profile.fanCount ?? 100) * FAN_REWARD_PER_PERSON).toLocaleString()} / poyga
              </div>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                onClick={() => setActiveTab('fans')}
                className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                Odam Sotib Olish
              </button>
              <button
                onClick={() => setActiveTab('showroom')}
                className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Avtosalon ({profile.ownedCarIds.length}/{CARS.length})
              </button>
            </div>
          </div>
        </section>

        {/* Active View */}
        {activeTab === 'career' && (
          <CareerView
            profile={profile}
            onStartRace={(cfg) => enterRace(cfg)}
          />
        )}

        {activeTab === 'mountain' && (
          <MountainClimbView
            profile={profile}
            onStartMountainClimb={(cfg) => enterRace(cfg)}
          />
        )}

        {activeTab === 'fans' && (
          <FansView
            profile={profile}
            onBuyFans={handleBuyFans}
          />
        )}

        {(activeTab === 'garage' || activeTab === 'showroom') && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <button
                onClick={() => setActiveTab('garage')}
                className={`px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                  activeTab === 'garage'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Garaj & Tyuning
              </button>
              <button
                onClick={() => setActiveTab('showroom')}
                className={`px-4 py-2 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                  activeTab === 'showroom'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Avtosalon (Mashina Sotib Olish)
              </button>
            </div>

            {activeTab === 'garage' ? (
              <GarageTuningView
                profile={profile}
                onSelectCar={handleSelectCar}
                onUpdateTuning={handleUpdateTuning}
              />
            ) : (
              <ShowroomView
                profile={profile}
                onBuyCar={handleBuyCar}
                onSelectCar={handleSelectCar}
              />
            )}
          </div>
        )}

        {activeTab === 'tournaments' && (
          <TournamentsView
            profile={profile}
            activeTournament={activeTournament}
            onStartTournament={handleStartTournament}
            onContinueTournament={(cfg) => enterRace(cfg)}
            onAbandonTournament={() => setActiveTournament(null)}
          />
        )}

        {activeTab === 'multiplayer' && (
          <MultiplayerView
            profile={profile}
            wsConnected={wsConnected}
            room={mpRoom}
            playerId={mpPlayerId}
            errorMessage={mpError}
            onUpdateNickname={(nickname) =>
              setProfile((prev) => ({ ...prev, nickname: nickname || 'Poygachi' }))
            }
            onCreateRoom={(opts: {
              trackId: TrackId;
              laps: number;
              aiCount: number;
              isTournament: boolean;
            }) => {
              setMpError(null);
              sendWs({
                type: 'room:create',
                nickname: profile.nickname,
                carId: selectedCar.id,
                tuning: selectedTuning,
                ...opts,
              });
            }}
            onJoinRoom={(code) => {
              setMpError(null);
              sendWs({
                type: 'room:join',
                code,
                nickname: profile.nickname,
                carId: selectedCar.id,
                tuning: selectedTuning,
              });
            }}
            onUpdateRoomSettings={(patch) => {
              sendWs({ type: 'room:update', ...patch });
            }}
            onStartMultiplayerRace={() => {
              sendWs({ type: 'room:start' });
            }}
            onLeaveRoom={() => {
              sendWs({ type: 'room:leave' });
              setMpRoom(null);
              setMpPlayerId(null);
            }}
          />
        )}
      </main>

      {/* Fullscreen 3D Race Engine */}
      {activeRace && (
        <RaceCanvas
          config={activeRace}
          playerCar={selectedCar}
          playerTuning={selectedTuning}
          playerNickname={profile.nickname}
          fanCount={profile.fanCount ?? 100}
          remoteTelemetryRef={remoteTelemetryRef}
          onSendTelemetry={activeRace.mode === 'multiplayer' ? handleSendTelemetry : undefined}
          onPayFine={handlePayFine}
          onFinishRace={handleFinishRace}
          onExitRace={() => {
            if (activeRace.mode === 'multiplayer') {
              sendWs({ type: 'room:leave' });
              setMpRoom(null);
              setMpPlayerId(null);
            }
            mountainFinesRef.current = 0;
            setActiveRace(null);
          }}
        />
      )}

      {/* Post-Race Results Modal */}
      {raceResults && (
        <RaceResultsModal
          config={raceResults.config}
          results={raceResults.results}
          earnedCredits={raceResults.earnedCredits}
          earnedXp={raceResults.earnedXp}
          leveledUpTo={raceResults.leveledUpTo}
          finesPaid={raceResults.finesPaid}
          fanCount={raceResults.fanCount}
          fanBonus={raceResults.fanBonus}
          onGoToGarage={() => {
            setRaceResults(null);
            setActiveTab('garage');
          }}
          onGoToShowroom={() => {
            setRaceResults(null);
            setActiveTab('showroom');
          }}
          onReplay={() => {
            const cfg = raceResults.config;
            setRaceResults(null);
            enterRace(cfg);
          }}
          onContinue={() => setRaceResults(null)}
        />
      )}
    </div>
  );
}
