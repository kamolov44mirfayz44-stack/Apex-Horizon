import { useState } from 'react';
import { Check, Copy, LogIn, Play, Plus, Trophy, Users, Wifi, WifiOff } from 'lucide-react';
import { CARS, TRACKS, TRACK_MAP } from '../data/catalog.ts';
import { PlayerProfile, RoomStatePayload, TrackId } from '../types/game.ts';

interface MultiplayerViewProps {
  profile: PlayerProfile;
  wsConnected: boolean;
  room: RoomStatePayload | null;
  playerId: string | null;
  errorMessage: string | null;
  onUpdateNickname: (name: string) => void;
  onCreateRoom: (opts: {
    trackId: TrackId;
    laps: number;
    aiCount: number;
    isTournament: boolean;
  }) => void;
  onJoinRoom: (code: string) => void;
  onUpdateRoomSettings: (patch: {
    trackId?: TrackId;
    laps?: number;
    aiCount?: number;
    isTournament?: boolean;
    ready?: boolean;
  }) => void;
  onStartMultiplayerRace: () => void;
  onLeaveRoom: () => void;
}

export function MultiplayerView({
  profile,
  wsConnected,
  room,
  playerId,
  errorMessage,
  onUpdateNickname,
  onCreateRoom,
  onJoinRoom,
  onUpdateRoomSettings,
  onStartMultiplayerRace,
  onLeaveRoom,
}: MultiplayerViewProps) {
  const [joinCode, setJoinCode] = useState('');
  const [createTrack, setCreateTrack] = useState<TrackId>('desert_mega');
  const [createLaps, setCreateLaps] = useState(2);
  const [createAiCount, setCreateAiCount] = useState(10);
  const [createTournament, setCreateTournament] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (room) {
    const isHost = room.hostId === playerId;
    const me = room.players.find((p) => p.id === playerId);
    const sortedStandings = Object.entries(room.standings || {})
      .map(([id, s]) => ({ id, ...s }))
      .sort((a, b) => b.points - a.points);

    return (
      <div className="space-y-6">
        {/* Room Header */}
        <div className="bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <span>{room.isTournament ? `Multiplayer Turnir · ${room.tournamentRound}/${room.tournamentTotalRounds}-bosqich` : 'Multiplayer Xonasi'}</span>
              <span aria-hidden="true">·</span>
              <span>{room.players.length} o'yinchi + {room.aiCount} AI raqib</span>
            </div>
            <div className="flex items-center gap-3 mt-1.5">
              <span className="text-sm text-slate-400">Xona Kodi:</span>
              <span className="font-mono-tech text-3xl font-bold tracking-widest text-white bg-[#090B10] border border-amber-500/40 px-4 py-1 rounded-xl">
                {room.code}
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Nusxalandi' : 'Kodni nusxalash'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onLeaveRoom}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Chiqish
            </button>
            {isHost ? (
              <button
                onClick={onStartMultiplayerRace}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Poygani Boshlash</span>
              </button>
            ) : (
              <button
                onClick={() => onUpdateRoomSettings({ ready: !me?.ready })}
                className={`px-6 py-3 rounded-xl font-display font-bold text-sm cursor-pointer whitespace-nowrap transition-colors ${
                  me?.ready
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {me?.ready ? 'Tayyor!' : 'Tayyorman'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Connected Players List */}
          <div className="lg:col-span-7 bg-[#11151F] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <span>Ulangan O'yinchilar ({room.players.length})</span>
              </h2>
              <span className="text-xs text-slate-400">
                Do'stlaringizga <strong className="text-white">{room.code}</strong> kodini yuboring
              </span>
            </div>

            <div className="space-y-2.5">
              {room.players.map((p) => {
                const car = CARS.find((c) => c.id === p.carId) || CARS[0];
                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-3.5 h-8 rounded-sm shrink-0"
                        style={{ backgroundColor: p.tuning?.paintColor || car.defaultColor }}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {p.name} {p.id === playerId ? '(Siz)' : ''} {p.isHost ? '· Boshlovchi' : ''}
                        </div>
                        <div className="text-xs text-slate-400">{car.name}</div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        p.ready || p.isHost ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {p.isHost ? 'Boshlovchi' : p.ready ? 'Tayyor' : 'Kutilmoqda'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Tournament Standings if Tournament Mode */}
            {room.isTournament && sortedStandings.length > 0 && (
              <div className="pt-4 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 mb-2">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Turnir Ochkolar Jadvali</span>
                </div>
                <div className="space-y-1">
                  {sortedStandings.map((s, i) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[#0B0E14] text-slate-200"
                    >
                      <span>
                        {i + 1}. {s.name}
                      </span>
                      <span className="font-mono-tech font-bold text-amber-400">{s.points} ball</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Room Race Settings */}
          <div className="lg:col-span-5 bg-[#11151F] border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Poyga Sozlamalari</h2>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Trassa</label>
              <select
                disabled={!isHost}
                value={room.trackId}
                onChange={(e) => onUpdateRoomSettings({ trackId: e.target.value as TrackId })}
                className="w-full bg-[#090B10] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white disabled:opacity-60"
              >
                {TRACKS.filter((t) => !t.isPointToPoint).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.lengthKm} km)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Aylanishlar ({room.laps})
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={1}
                  max={5}
                  value={room.laps}
                  onChange={(e) => onUpdateRoomSettings({ laps: Number(e.target.value) })}
                  className="w-full accent-amber-500 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Qo'shimcha AI ({room.aiCount})
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={0}
                  max={16}
                  value={room.aiCount}
                  onChange={(e) => onUpdateRoomSettings({ aiCount: Number(e.target.value) })}
                  className="w-full accent-amber-500 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B0E14] border border-white/10">
              <div>
                <div className="text-sm font-medium text-white">3 Bosqichli Turnir Rejimi</div>
                <div className="text-xs text-slate-400">3 ta poygada ochko yig'ib g'olibni aniqlash</div>
              </div>
              <input
                disabled={!isHost}
                type="checkbox"
                checked={room.isTournament}
                onChange={(e) => onUpdateRoomSettings({ isTournament: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </div>

            <div className="text-xs text-slate-400 pt-2 border-t border-white/10">
              Tanlangan trassa: <span className="text-white">{TRACK_MAP[room.trackId].name}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Connection & Nickname Strip */}
      <div className="bg-[#11151F] border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Kod Orqali Multiplayer & Turnir
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Ro'yxatdan o'tish shart emas · Ismingizni yozing va xona kodini terib poygaga kiring
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            value={profile.nickname}
            onChange={(e) => onUpdateNickname(e.target.value)}
            maxLength={18}
            placeholder="Ismingiz (Nik)"
            className="bg-[#090B10] border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white w-44 focus:outline-none focus:border-amber-500"
          />
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {wsConnected ? (
              <span className="flex items-center gap-1 text-emerald-400">
                <Wifi className="w-4 h-4" /> Server ulangan
              </span>
            ) : (
              <span className="flex items-center gap-1 text-rose-400">
                <WifiOff className="w-4 h-4" /> Ulanmoqda...
              </span>
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm text-rose-200">
          {errorMessage}
        </div>
      )}

      {/* Two Main Cards: Join by Code | Create Room */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Join by Code */}
        <div className="bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="text-xs text-sky-400 font-medium mb-1">Tezkor Kirish</div>
            <h2 className="font-display text-xl font-bold text-white mb-2">
              Kod Terib Kirish
            </h2>
            <p className="text-sm text-slate-400 mb-6">
              Do'stingiz yaratgan 6 belgili xona kodini kiriting va darhol umumiy poygaga qo'shiling.
            </p>

            <label className="block text-xs text-slate-400 mb-2">6 belgili xona kodi</label>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="MASALAN: HZN482"
              className="w-full bg-[#090B10] border border-white/15 rounded-xl px-4 py-4 font-mono-tech text-2xl font-bold tracking-[0.25em] text-center text-white uppercase focus:outline-none focus:border-amber-500"
            />
          </div>

          <button
            disabled={!wsConnected || joinCode.length < 4}
            onClick={() => onJoinRoom(joinCode)}
            className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            <span>Xonaga Kirish</span>
          </button>
        </div>

        {/* Create Room */}
        <div className="bg-[#11151F] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div>
              <div className="text-xs text-amber-400 font-medium mb-1">Yangi Xona</div>
              <h2 className="font-display text-xl font-bold text-white">
                Xona Yaratish (Kod Olish)
              </h2>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Trassa</label>
              <select
                value={createTrack}
                onChange={(e) => setCreateTrack(e.target.value as TrackId)}
                className="w-full bg-[#090B10] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white"
              >
                {TRACKS.filter((t) => !t.isPointToPoint).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.lengthKm} km)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Aylanishlar ({createLaps})
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={createLaps}
                  onChange={(e) => setCreateLaps(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Qo'shimcha AI ({createAiCount})
                </label>
                <input
                  type="range"
                  min={0}
                  max={16}
                  value={createAiCount}
                  onChange={(e) => setCreateAiCount(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-[#0B0E14] border border-white/10 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-white">Turnir Seriyasi (3 poyga)</div>
                <div className="text-xs text-slate-400">Do'stlar bilan 3 bosqichli chempionat</div>
              </div>
              <input
                type="checkbox"
                checked={createTournament}
                onChange={(e) => setCreateTournament(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>

          <button
            disabled={!wsConnected}
            onClick={() =>
              onCreateRoom({
                trackId: createTrack,
                laps: createLaps,
                aiCount: createAiCount,
                isTournament: createTournament,
              })
            }
            className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Xona Ochish va Kod Olish</span>
          </button>
        </div>
      </div>
    </div>
  );
}
