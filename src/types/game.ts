export type TrackId =
  | 'grand_circuit'
  | 'night_city'
  | 'canyon_drift'
  | 'desert_mega'
  | 'alpine_apex'
  | 'mountain_climb';

export type CarClass = 'Sport' | 'Muscle' | 'Rally' | 'GT3' | 'Hyper' | 'Prototype';

export type RimStyle = 'five_spoke' | 'mesh_gold' | 'aero_carbon' | 'split_y' | 'turbine';
export type SpoilerStyle = 'none' | 'lip' | 'street' | 'gt_carbon';

export interface CarTuning {
  engineLevel: number; // 1..5
  turboLevel: number; // 1..5
  tiresLevel: number; // 1..5
  gearboxLevel: number; // 1..5
  brakesLevel: number; // 1..5
  paintColor: string;
  accentColor: string;
  rimStyle: RimStyle;
  spoilerStyle: SpoilerStyle;
  liveryStripe: boolean;
  nitroColor: string;
}

export interface CarSpec {
  id: string;
  name: string;
  subtitle: string;
  carClass: CarClass;
  price: number;
  unlockLevel: number;
  baseTopSpeedKmh: number;
  baseAcceleration: number; // 1..100
  baseHandling: number; // 1..100
  baseNitro: number; // 1..100
  bodyStyle: 'coupe' | 'muscle' | 'rally' | 'gt3' | 'hyper' | 'formula';
  defaultColor: string;
  dimensions: {
    width: number;
    height: number;
    length: number;
    cabinScale: number;
  };
}

export interface ComputedCarStats {
  topSpeedKmh: number;
  acceleration: number;
  handling: number;
  nitroPower: number;
  braking: number;
  rating: number;
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  subtitle: string;
  environment: 'day_circuit' | 'night_city' | 'canyon' | 'desert' | 'alpine';
  isPointToPoint?: boolean;
  lengthKm: number;
  roadWidth: number;
  difficulty: 'Oson' | 'O\'rtacha' | 'Qiyin' | 'Ekspert';
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  ambientSky: string;
  ambientGround: string;
  sunColor: string;
  sunIntensity: number;
  isNight: boolean;
  controlPoints: Array<[number, number, number]>;
}

export interface CareerLevel {
  level: number; // 1..100
  tierIndex: number; // 0..4
  tierName: string;
  title: string;
  trackId: TrackId;
  laps: number;
  rivalsCount: number; // AI opponents (total grid = rivalsCount + 1)
  aiSkill: number; // 0.55 .. 1.18
  rewardCredits: number;
  rewardXp: number;
  isBoss: boolean;
  recommendedRating: number;
}

export interface TournamentRound {
  roundNumber: number;
  trackId: TrackId;
  laps: number;
}

export interface TournamentSpec {
  id: string;
  name: string;
  subtitle: string;
  minLevel: number;
  rivalsCount: number;
  aiSkill: number;
  prizePool: number;
  xpBonus: number;
  rounds: TournamentRound[];
}

export interface ActiveTournamentProgress {
  tournamentId: string;
  currentRoundIndex: number;
  standings: Record<string, { name: string; points: number; isPlayer: boolean; carName: string }>;
}

export interface PlayerProfile {
  nickname: string;
  level: number; // 1..100
  xp: number;
  credits: number;
  fanCount: number; // Number of spectators/fans supporting the player
  ownedCarIds: string[];
  selectedCarId: string;
  tunings: Record<string, CarTuning>;
  completedLevels: Record<number, number>; // level -> best rank (1 = 1st place)
  tournamentWins: string[];
  totalRaces: number;
  totalWins: number;
}

export interface RaceConfig {
  mode: 'career' | 'quick' | 'tournament' | 'multiplayer' | 'mountain';
  title: string;
  trackId: TrackId;
  laps: number;
  rivalsCount: number;
  aiSkill: number;
  careerLevel?: number;
  tournamentId?: string;
  tournamentRoundIndex?: number;
  rewardCredits: number;
  rewardXp: number;
  withCargo?: boolean;
  speedLimitKmh?: number;
  fineAmount?: number;
  roomCode?: string;
  playerId?: string;
  isHost?: boolean;
  gridSeed?: number;
  multiplayerPlayers?: RoomPlayerInfo[];
}

export interface RacerResult {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  isHuman: boolean;
  position: number;
  totalTimeMs: number;
  bestLapMs: number;
  finished: boolean;
}

export interface RoomPlayerInfo {
  id: string;
  name: string;
  carId: string;
  tuning: CarTuning;
  ready: boolean;
  isHost: boolean;
  gridIndex: number;
  connected: boolean;
}

export interface RoomStatePayload {
  code: string;
  hostId: string;
  trackId: TrackId;
  laps: number;
  aiCount: number;
  isTournament: boolean;
  tournamentRound: number;
  tournamentTotalRounds: number;
  tournamentTracks: TrackId[];
  status: 'lobby' | 'countdown' | 'racing' | 'results';
  players: RoomPlayerInfo[];
  standings: Record<string, { name: string; points: number }>;
  lastResults: RacerResult[];
}

export interface RemoteRacerTelemetry {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speedKmh: number;
  steer: number;
  braking: boolean;
  nitro: boolean;
  lap: number;
  progress: number;
  finished: boolean;
  finishTimeMs: number;
}
