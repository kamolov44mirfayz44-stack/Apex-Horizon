import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, Gauge, Maximize2, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX, X, Zap } from 'lucide-react';
import {
  AI_RACER_NAMES,
  CARS,
  PAINT_SWATCHES,
  TRACK_MAP,
  computeCarStats,
  createDefaultTuning,
} from '../data/catalog.ts';
import {
  CarSpec,
  CarTuning,
  RaceConfig,
  RacerResult,
  RemoteRacerTelemetry,
} from '../types/game.ts';
import { ProSteeringWheel } from '../components/ProSteeringWheel.tsx';
import { racingAudio } from './audio.ts';
import { buildRealisticCar, BuiltCarRig } from './carBuilder.ts';
import { buildTrackScene } from './trackBuilder.ts';

interface RaceCanvasProps {
  config: RaceConfig;
  playerCar: CarSpec;
  playerTuning: CarTuning;
  playerNickname: string;
  fanCount: number;
  remoteTelemetryRef: React.MutableRefObject<Record<string, RemoteRacerTelemetry>>;
  onSendTelemetry?: (packet: Omit<RemoteRacerTelemetry, 'id'>) => void;
  onPayFine?: (amount: number) => void;
  onFinishRace: (results: RacerResult[]) => void;
  onExitRace: () => void;
}

interface RacerEntity {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  isHuman: boolean;
  rig: BuiltCarRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  steerAngle: number;
  speedMs: number;
  maxSpeedMs: number;
  accelForce: number;
  gripFactor: number;
  nitroPower: number;
  nitroAmount: number; // 0..100
  isNitro: boolean;
  braking: boolean;
  sampleIdx: number;
  lap: number; // 1-based current lap
  lastProgress: number; // 0..1
  totalProgress: number; // lap + progress
  aiLaneOffset: number;
  aiTargetLane: number;
  aiSkillMult: number;
  finished: boolean;
  finishTimeMs: number;
  bestLapMs: number;
  currentLapStartMs: number;
  crashTimer: number;
  crashCooldown: number;
  crashHeight: number;
  crashVy: number;
  crashRoll: number;
  crashPitch: number;
  crashRollVel: number;
  crashPitchVel: number;
  crashYawVel: number;
  health: number; // 100..0
  stallTimer: number; // > 0 when engine stalled before cranking/restarting
  brokenDown: boolean;
  nameSprite?: THREE.Sprite;
}

interface HudState {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitro: number;
  carHealth: number;
  stalling: boolean;
  brokenDown: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  countdown: number; // 3,2,1,0 (KETDIK!), -1 (racing)
  cameraMode: 'chase' | 'far' | 'hood';
  wrongWay: boolean;
  crashed: boolean;
  elevationM: number;
  climbPercent: number;
  gaiAlert: 'none' | 'ordering' | 'boarding' | 'chasing' | 'escaped';
  gaiChaseDistM: number;
  cheeringZone: string | null;
  rearView: boolean;
  minimapRacers: Array<{ x: number; z: number; isPlayer: boolean; isHuman: boolean; isPolice?: boolean }>;
  standingsTop: Array<{ id: string; name: string; position: number; isPlayer: boolean }>;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();

function createNameTagSprite(label: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(9, 11, 16, 0.78)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 44, 10);
  ctx.fill();
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.8, 1);
  sprite.position.set(0, 2.35, 0);
  return sprite;
}

export function RaceCanvas({
  config,
  playerCar,
  playerTuning,
  playerNickname,
  fanCount,
  remoteTelemetryRef,
  onSendTelemetry,
  onPayFine,
  onFinishRace,
  onExitRace,
}: RaceCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);
  const cameraModeRef = useRef<'chase' | 'far' | 'hood'>('chase');
  const rearViewRef = useRef(false);
  const autoGasRef = useRef(false);
  const resetTriggerRef = useRef(false);
  const repairTriggerRef = useRef(false);
  const finishedTriggeredRef = useRef(false);
  const gaiStoppedRef = useRef(false);
  const gaiCooldownRef = useRef(0);
  const overSpeedTimerRef = useRef(0);

  const keysRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    nitro: false,
  });
  const steerAnalogRef = useRef(0);

  const [paused, setPaused] = useState(false);
  const [autoGas, setAutoGas] = useState(false);
  const [muted, setMuted] = useState(racingAudio.isMuted());
  const [cameraMode, setCameraMode] = useState<'chase' | 'far' | 'hood'>('chase');
  const [rearView, setRearView] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [gaiStop, setGaiStop] = useState<{ caughtSpeed: number; fineAmount: number; wasChased?: boolean } | null>(null);
  const [carBrokenModal, setCarBrokenModal] = useState(false);
  const [finesCount, setFinesCount] = useState(0);

  const [showTouchControls, setShowTouchControls] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 1024
    );
  });
  const [pedalActive, setPedalActive] = useState({ gas: false, brake: false, nitro: false });
  const [isPortraitMobile, setIsPortraitMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    const mobileLike =
      window.matchMedia?.('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 820;
    return mobileLike && window.innerHeight > window.innerWidth;
  });
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  const requestLandscapeMode = async () => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen().catch(() => {});
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
      }
    } catch {
      // ignore fullscreen restrictions
    }
    try {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (ori?.lock) {
        await ori.lock('landscape');
      }
    } catch {
      // ignore orientation lock restrictions (e.g. iOS Safari)
    }
  };

  const trackSpec = TRACK_MAP[config.trackId];

  const [hud, setHud] = useState<HudState>({
    speedKmh: 0,
    rpmRatio: 0.2,
    gear: 1,
    nitro: 100,
    carHealth: 100,
    stalling: false,
    brokenDown: false,
    lap: 1,
    totalLaps: config.laps,
    position: 1,
    totalRacers: 1 + config.rivalsCount,
    raceTimeMs: 0,
    countdown: 3,
    cameraMode: 'chase',
    wrongWay: false,
    crashed: false,
    elevationM: 0,
    climbPercent: 0,
    gaiAlert: 'none',
    gaiChaseDistM: 0,
    cheeringZone: null,
    rearView: false,
    minimapRacers: [],
    standingsTop: [],
  });

  // Minimap path projection pre-computed from trackSpec control points
  const minimapBounds = (() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, , z] of trackSpec.controlPoints) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const pad = 45;
    minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
    const span = Math.max(maxX - minX, maxZ - minZ) || 1;
    return { minX, minZ, span };
  })();

  const onFinishRef = useRef(onFinishRace);
  onFinishRef.current = onFinishRace;
  const onSendTelRef = useRef(onSendTelemetry);
  onSendTelRef.current = onSendTelemetry;
  const onPayFineRef = useRef(onPayFine);
  onPayFineRef.current = onPayFine;

  const resumeFromGaiStop = () => {
    gaiStoppedRef.current = false;
    gaiCooldownRef.current = 4.0;
    overSpeedTimerRef.current = 0;
    setGaiStop(null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (gaiStoppedRef.current && (e.code === 'Enter' || e.code === 'Space')) {
        resumeFromGaiStop();
        return;
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keysRef.current.up = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keysRef.current.down = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keysRef.current.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keysRef.current.right = true;
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.nitro = true;
      }
      if (e.code === 'KeyC') {
        const order: Array<'chase' | 'far' | 'hood'> = ['chase', 'far', 'hood'];
        const next = order[(order.indexOf(cameraModeRef.current) + 1) % order.length];
        cameraModeRef.current = next;
        setCameraMode(next);
      }
      if (e.code === 'KeyV') {
        rearViewRef.current = true;
        setRearView(true);
      }
      if (e.code === 'KeyR') {
        resetTriggerRef.current = true;
      }
      if (e.code === 'KeyG') {
        autoGasRef.current = !autoGasRef.current;
        setAutoGas(autoGasRef.current);
      }
      if (e.code === 'Escape') {
        pausedRef.current = !pausedRef.current;
        setPaused(pausedRef.current);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keysRef.current.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keysRef.current.down = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keysRef.current.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keysRef.current.right = false;
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.nitro = false;
      }
      if (e.code === 'KeyV') {
        rearViewRef.current = false;
        setRearView(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Mobile landscape orientation tracking & best-effort lock
  useEffect(() => {
    const checkOrientation = () => {
      const mobileLike =
        window.matchMedia?.('(pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 820;
      const portrait = mobileLike && window.innerHeight > window.innerWidth;
      setIsPortraitMobile(portrait);
      if (!portrait) {
        setPortraitDismissed(false);
      }
    };
    checkOrientation();

    // Best-effort landscape lock on mobile race start
    const isCoarse =
      window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    if (isCoarse) {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      ori?.lock?.('landscape')?.catch(() => {});
    }

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      try {
        const ori = screen.orientation as ScreenOrientation & { unlock?: () => void };
        ori?.unlock?.();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    finishedTriggeredRef.current = false;
    pausedRef.current = false;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 900;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobileGpu,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = trackSpec.isNight ? 1.25 : 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileGpu ? 1.2 : 1.5)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(trackSpec.skyColor);
    scene.fog = new THREE.FogExp2(trackSpec.fogColor, trackSpec.fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.25, 650);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      trackSpec.ambientSky,
      trackSpec.ambientGround,
      trackSpec.isNight ? 0.65 : 0.85
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(trackSpec.sunColor, trackSpec.sunIntensity);
    sun.position.set(140, 220, 90);
    sun.castShadow = !isSoftwareGl;
    const shadowSize = isMobileGpu ? 512 : 1024;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    const sd = isMobileGpu ? 65 : 95;
    sun.shadow.camera.left = -sd;
    sun.shadow.camera.right = sd;
    sun.shadow.camera.top = sd;
    sun.shadow.camera.bottom = -sd;
    sun.shadow.bias = -0.0005;
    sun.target.position.set(0, 0, 0);
    scene.add(sun);
    scene.add(sun.target);

    // Build 3D Track
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const builtTrack = buildTrackScene(trackSpec, maxAniso, isSoftwareGl, fanCount);
    scene.add(builtTrack.group);

    // Build Racers (Player + Multiplayer Humans + AI Opponents)
    const racers: RacerEntity[] = [];
    const totalSamples = builtTrack.samples.length;

    const isPointToPoint = Boolean(trackSpec.isPointToPoint);

    const spawnAtGridSlot = (slotIdx: number, entity: Omit<RacerEntity, 'x' | 'y' | 'z' | 'yaw' | 'sampleIdx'>): RacerEntity => {
      let sampleIdx: number;
      let laneOffset: number;
      if (isPointToPoint) {
        sampleIdx = Math.min(totalSamples - 1, 3 + slotIdx * 2);
        laneOffset = 0;
      } else {
        // Place grid cleanly behind start line facing straight forward along track tangent
        const row = Math.floor(slotIdx / 2);
        const col = slotIdx % 2 === 0 ? -1 : 1;
        const sampleOffset = 6 + row * 5;
        sampleIdx = (totalSamples - sampleOffset + totalSamples * 4) % totalSamples;
        laneOffset = col * 3.8;
      }
      const sample = builtTrack.samples[sampleIdx];

      const x = sample.position.x + sample.normal.x * laneOffset;
      const y = sample.position.y + 0.06;
      const z = sample.position.z + sample.normal.z * laneOffset;
      const yaw = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      entity.rig.root.position.set(x, y, z);
      entity.rig.root.rotation.y = yaw;
      scene.add(entity.rig.root);

      return {
        ...entity,
        x,
        y,
        z,
        yaw,
        sampleIdx,
        aiLaneOffset: entity.isHuman ? entity.aiLaneOffset : laneOffset,
        aiTargetLane: entity.isHuman ? entity.aiTargetLane : laneOffset,
      };
    };

    const pStats = computeCarStats(playerCar, playerTuning);
    const playerRig = buildRealisticCar(playerCar, playerTuning, {
      castShadows: !isSoftwareGl,
      withCargo: config.withCargo,
    });

    const humanPlayers = config.multiplayerPlayers ?? [];
    const remoteHumans = humanPlayers.filter((p) => p.id !== config.playerId);
    const localPlayerSlot = isPointToPoint
      ? 0
      : humanPlayers.find((p) => p.id === config.playerId)?.gridIndex ??
        Math.min(config.rivalsCount, Math.max(2, Math.floor(config.rivalsCount * 0.5)));

    const playerEntity = spawnAtGridSlot(localPlayerSlot, {
      id: config.playerId || 'player',
      name: playerNickname || 'Siz',
      carName: playerCar.name,
      isPlayer: true,
      isHuman: true,
      rig: playerRig,
      vx: 0,
      vz: 0,
      steerAngle: 0,
      speedMs: 0,
      maxSpeedMs: pStats.topSpeedKmh / 3.6,
      accelForce: 14.5 + pStats.acceleration * 0.24,
      gripFactor: 4.5 + pStats.handling * 0.065,
      nitroPower: 1.24 + pStats.nitroPower * 0.0028,
      nitroAmount: 100,
      isNitro: false,
      braking: false,
      lap: 1,
      lastProgress: isPointToPoint ? 0 : 0.97,
      totalProgress: isPointToPoint ? 0 : -0.03,
      aiLaneOffset: 0,
      aiTargetLane: 0,
      aiSkillMult: 1,
      finished: false,
      finishTimeMs: 0,
      bestLapMs: 0,
      currentLapStartMs: 0,
      crashTimer: 0,
      crashCooldown: 0,
      crashHeight: 0,
      crashVy: 0,
      crashRoll: 0,
      crashPitch: 0,
      crashRollVel: 0,
      crashPitchVel: 0,
      crashYawVel: 0,
      health: 100,
      stallTimer: 0,
      brokenDown: false,
    });
    playerEntity.rig.root.rotation.order = 'YXZ';
    racers.push(playerEntity);

    // Spawn remote human players (Multiplayer)
    for (const rp of remoteHumans) {
      const rpCar = CARS.find((c) => c.id === rp.carId) || CARS[0];
      const rpRig = buildRealisticCar(rpCar, rp.tuning || createDefaultTuning(rpCar), {
        castShadows: false,
        isLowCost: true,
      });
      const sprite = createNameTagSprite(rp.name, '#38BDF8');
      rpRig.root.add(sprite);
      const rpEntity = spawnAtGridSlot(rp.gridIndex, {
        id: rp.id,
        name: rp.name,
        carName: rpCar.name,
        isPlayer: false,
        isHuman: true,
        rig: rpRig,
        vx: 0,
        vz: 0,
        steerAngle: 0,
        speedMs: 0,
        maxSpeedMs: 95,
        accelForce: 25,
        gripFactor: 7,
        nitroPower: 1.3,
        nitroAmount: 100,
        isNitro: false,
        braking: false,
        lap: 1,
        lastProgress: 0.97,
        totalProgress: -0.03,
        aiLaneOffset: 0,
        aiTargetLane: 0,
        aiSkillMult: 1,
        finished: false,
        finishTimeMs: 0,
        bestLapMs: 0,
        currentLapStartMs: 0,
        crashTimer: 0,
        crashCooldown: 0,
        crashHeight: 0,
        crashVy: 0,
        crashRoll: 0,
        crashPitch: 0,
        crashRollVel: 0,
        crashPitchVel: 0,
        crashYawVel: 0,
        health: 100,
        stallTimer: 0,
        brokenDown: false,
        nameSprite: sprite,
      });
      rpEntity.rig.root.rotation.order = 'YXZ';
      racers.push(rpEntity);
    }

    // Spawn AI Rivals (avoiding occupied human slots)
    const occupiedSlots = new Set<number>([localPlayerSlot, ...remoteHumans.map((h) => h.gridIndex)]);
    let nextSlot = 0;
    const playerCarIndex = Math.max(0, CARS.findIndex((c) => c.id === playerCar.id));

    for (let i = 0; i < config.rivalsCount; i++) {
      while (occupiedSlots.has(nextSlot)) nextSlot++;
      occupiedSlots.add(nextSlot);

      const aiCarIdx = Math.min(
        CARS.length - 1,
        Math.max(0, playerCarIndex + (i % 3) - 1)
      );
      const aiCar = CARS[aiCarIdx];
      const swatch = PAINT_SWATCHES[(i * 3 + 2) % PAINT_SWATCHES.length];
      const aiTuning: CarTuning = {
        ...createDefaultTuning(aiCar),
        paintColor: swatch.hex,
        accentColor: swatch.accent,
        spoilerStyle: i % 2 === 0 ? 'gt_carbon' : 'street',
        liveryStripe: i % 3 === 0,
      };
      const aiRig = buildRealisticCar(aiCar, aiTuning, { castShadows: false, isLowCost: true });
      const aiStats = computeCarStats(aiCar, aiTuning);
      const skillVariation = 0.9 + ((i % 7) * 0.035);
      const lanePref = ((i % 5) - 2) * 2.4;

      const aiEntity = spawnAtGridSlot(nextSlot, {
        id: `ai_${i}`,
        name: AI_RACER_NAMES[i % AI_RACER_NAMES.length],
        carName: aiCar.name,
        isPlayer: false,
        isHuman: false,
        rig: aiRig,
        vx: 0,
        vz: 0,
        steerAngle: 0,
        speedMs: 0,
        maxSpeedMs: (aiStats.topSpeedKmh / 3.6) * config.aiSkill * skillVariation,
        accelForce: (14 + aiStats.acceleration * 0.21) * config.aiSkill * skillVariation,
        gripFactor: 6.2,
        nitroPower: 1.22,
        nitroAmount: 100,
        isNitro: false,
        braking: false,
        lap: 1,
        lastProgress: 0.97,
        totalProgress: -0.03,
        aiLaneOffset: lanePref,
        aiTargetLane: lanePref,
        aiSkillMult: config.aiSkill * skillVariation,
        finished: false,
        finishTimeMs: 0,
        bestLapMs: 0,
        currentLapStartMs: 0,
        crashTimer: 0,
        crashCooldown: 0,
        crashHeight: 0,
        crashVy: 0,
        crashRoll: 0,
        crashPitch: 0,
        crashRollVel: 0,
        crashPitchVel: 0,
        crashYawVel: 0,
        health: 100,
        stallTimer: 0,
        brokenDown: false,
      });
      aiEntity.rig.root.rotation.order = 'YXZ';
      racers.push(aiEntity);
      nextSlot++;
    }

    // Tire smoke / nitro particles pool
    const particleCount = 60;
    const pGeo = new THREE.SphereGeometry(0.28, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const smokeInst = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    smokeInst.frustumCulled = false;
    scene.add(smokeInst);
    const particles = Array.from({ length: particleCount }, () => ({
      x: 0, y: -50, z: 0, life: 0, maxLife: 0.5, scale: 1,
    }));
    let particleCursor = 0;
    let smokeDirty = false;
    const dummy = new THREE.Object3D();

    const spawnSmoke = (px: number, py: number, pz: number, sc = 1) => {
      const p = particles[particleCursor];
      particleCursor = (particleCursor + 1) % particleCount;
      p.x = px + (Math.random() - 0.5) * 0.4;
      p.y = py + 0.15;
      p.z = pz + (Math.random() - 0.5) * 0.4;
      p.life = 0.45;
      p.maxLife = 0.45;
      p.scale = sc;
      smokeDirty = true;
    };

    // Fast O(1) track closest sample finder around last known index
    const findClosestSample = (x: number, y: number, z: number, hintIdx: number): number => {
      let bestIdx = hintIdx;
      let bestDistSq = Infinity;
      for (let offset = -24; offset <= 24; offset++) {
        const idx = isPointToPoint
          ? THREE.MathUtils.clamp(hintIdx + offset, 0, totalSamples - 1)
          : (hintIdx + offset + totalSamples) % totalSamples;
        const sp = builtTrack.samples[idx].position;
        const dx = x - sp.x;
        const dz = z - sp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      // Fallback full scan if teleported/far off
      if (bestDistSq > 1600) {
        for (let idx = 0; idx < totalSamples; idx++) {
          const sp = builtTrack.samples[idx].position;
          const dx = x - sp.x;
          const dy = y - sp.y;
          const dz = z - sp.z;
          const d2 = dx * dx + dz * dz + dy * dy * 2;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = idx;
          }
        }
      }
      return bestIdx;
    };

    const updateProgressAndLaps = (r: RacerEntity, nowRaceMs: number) => {
      const newIdx = findClosestSample(r.x, r.y, r.z, r.sampleIdx);
      r.sampleIdx = newIdx;

      if (isPointToPoint) {
        const newProg = newIdx / (totalSamples - 1);
        r.lastProgress = newProg;
        r.totalProgress = newProg;
        if (newIdx >= totalSamples - 6 && !r.finished) {
          r.finished = true;
          r.finishTimeMs = nowRaceMs;
          r.bestLapMs = nowRaceMs;
          if (r.isPlayer) {
            racingAudio.playBeep(true);
          }
        }
        return;
      }

      const newProg = newIdx / totalSamples;

      // Wrap detection across start/finish line (0.9 -> 0.1 = forward lap; 0.1 -> 0.9 = backward)
      if (r.lastProgress > 0.8 && newProg < 0.2) {
        if (r.totalProgress >= 0.4) {
          // Completed a valid lap!
          const lapDuration = nowRaceMs - r.currentLapStartMs;
          if (lapDuration > 4000) {
            r.bestLapMs = r.bestLapMs === 0 ? lapDuration : Math.min(r.bestLapMs, lapDuration);
          }
          r.currentLapStartMs = nowRaceMs;
          r.lap += 1;
          if (r.isPlayer && r.lap <= config.laps) {
            racingAudio.playBeep(true);
          }
          if (r.lap > config.laps && !r.finished) {
            r.finished = true;
            r.finishTimeMs = nowRaceMs;
          }
        } else {
          // Just crossed start line from grid (-0.03 -> +0.01)
          r.currentLapStartMs = nowRaceMs;
        }
      } else if (r.lastProgress < 0.2 && newProg > 0.8) {
        if (r.lap > 1) r.lap -= 1;
      }

      r.lastProgress = newProg;
      if (r.finished) {
        r.totalProgress = config.laps + 1 + (1 / Math.max(1, r.finishTimeMs));
      } else if (r.totalProgress < 0 && newProg > 0.5) {
        r.totalProgress = newProg - 1;
      } else {
        r.totalProgress = (r.lap - 1) + newProg;
      }
    };

    // Initialize camera behind player car
    camera.position.set(
      playerEntity.x + Math.sin(playerEntity.yaw) * 8.5,
      playerEntity.y + 3.4,
      playerEntity.z + Math.cos(playerEntity.yaw) * 8.5
    );
    camera.lookAt(playerEntity.x, playerEntity.y + 1, playerEntity.z);

    racingAudio.start();

    const clock = new THREE.Clock();
    let countdownTimer = 3.0;
    let lastBeepCount = 4;
    let goBannerTimer = 0;
    let engineSmokeAcc = 0;
    let raceElapsedMs = 0;
    let hudAccumulator = 0;
    let telemetryAccumulator = 0;
    let cameraShake = 0;
    let crowdAnimTime = 0;
    let crowdFrameSkip = 0;
    let activeCheeringZone: string | null = null;
    let lastCheeredZone: string | null = null;
    let cheerSoundCooldown = 0;
    let disposed = false;
    let frameId = 0;
    const roadHalfW = builtTrack.roadWidth / 2 + 0.6;

    // GAI Officer Baton Stop, Running Boarding & Patrol Car Chase State
    type GaiCpStatus = 'idle' | 'ordering' | 'boarding' | 'chasing' | 'resolved';
    let gaiEscapedTimer = 0;
    const gaiStates = builtTrack.gaiCheckpoints.map((cp) => ({
      cp,
      status: 'idle' as GaiCpStatus,
      carSampleIdx: cp.sampleIdx,
      carX: cp.homePos.x,
      carY: cp.homePos.y,
      carZ: cp.homePos.z,
      carYaw: cp.homeYaw,
      carSpeedMs: 0,
      sirenTimer: 0,
      orderElapsed: 0,
      boardElapsed: 0,
      chaseElapsed: 0,
      pinTimer: 0,
      bumpCooldown: 0,
      returningBehind: false,
    }));

    const triggerCrash = (
      target: RacerEntity,
      impactNx: number,
      impactNz: number,
      impactStrength: number
    ) => {
      if (target.crashTimer > 0 || target.crashCooldown > 0) return;
      const intensity = THREE.MathUtils.clamp(impactStrength, 0.7, 2.2);
      target.crashTimer = 1.15 + intensity * 0.35;
      target.crashVy = 6.2 + intensity * 3.8;
      target.crashHeight = Math.max(target.crashHeight, 0.15);
      const sideSign = Math.random() > 0.5 ? 1 : -1;
      target.crashRollVel = sideSign * (7.5 + intensity * 4.5);
      target.crashPitchVel = (Math.random() > 0.4 ? 1 : -1) * (5.2 + intensity * 3.2);
      target.crashYawVel = sideSign * (3.5 + intensity * 2.2);
      target.vx += impactNx * (10 + intensity * 8);
      target.vz += impactNz * (10 + intensity * 8);
      target.isNitro = false;

      if (!isSoftwareGl) {
        for (let s = 0; s < 5; s++) {
          spawnSmoke(target.x, target.y + 0.4, target.z, 1.5);
        }
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      if (!pausedRef.current && !gaiStoppedRef.current) {
        // 3..2..1 Countdown before cars begin moving
        if (countdownTimer > 0) {
          const countInt = Math.ceil(countdownTimer);
          if (countInt < lastBeepCount) {
            lastBeepCount = countInt;
            racingAudio.playBeep(false);
          }
          countdownTimer = Math.max(0, countdownTimer - dt);
          if (countdownTimer <= 0) {
            goBannerTimer = 0.85;
            racingAudio.playBeep(true);
          }
        } else if (goBannerTimer > 0) {
          goBannerTimer = Math.max(0, goBannerTimer - dt);
        }

        const isRacingNow = countdownTimer <= 0;
        if (gaiCooldownRef.current > 0) {
          gaiCooldownRef.current = Math.max(0, gaiCooldownRef.current - dt);
        }
        if (isRacingNow) {
          raceElapsedMs += dt * 1000;
        }

        // Flash GAI patrol beacons red & blue (faster during boarding & active pursuit)
        const anyChasing = gaiStates.some((st) => st.status === 'chasing' || st.status === 'boarding');
        if (builtTrack.gaiRedLightMat && builtTrack.gaiBlueLightMat) {
          const flashMs = anyChasing ? 110 : 240;
          const redPhase = Math.floor(raceElapsedMs / flashMs) % 2 === 0;
          builtTrack.gaiRedLightMat.emissiveIntensity = redPhase ? 4.8 : 0.35;
          builtTrack.gaiBlueLightMat.emissiveIntensity = redPhase ? 0.35 : 4.8;
        }

        if (gaiEscapedTimer > 0) {
          gaiEscapedTimer = Math.max(0, gaiEscapedTimer - dt);
        }

        // Handle Repair & Restart after breakdown
        if (repairTriggerRef.current) {
          repairTriggerRef.current = false;
          const sp = builtTrack.samples[playerEntity.sampleIdx];
          playerEntity.health = 100;
          playerEntity.brokenDown = false;
          playerEntity.stallTimer = 0;
          playerEntity.crashTimer = 0;
          playerEntity.crashCooldown = 1.6;
          playerEntity.crashHeight = 0;
          playerEntity.crashRoll = 0;
          playerEntity.crashPitch = 0;
          playerEntity.x = sp.position.x;
          playerEntity.y = sp.position.y + 0.06;
          playerEntity.z = sp.position.z;
          playerEntity.vx = 0;
          playerEntity.vz = 0;
          playerEntity.speedMs = 0;
          playerEntity.yaw = Math.atan2(-sp.tangent.x, -sp.tangent.z);
          racingAudio.playBeep(true);
        }

        // Handle Reset to Track ('R')
        if (resetTriggerRef.current) {
          resetTriggerRef.current = false;
          const sp = builtTrack.samples[playerEntity.sampleIdx];
          playerEntity.x = sp.position.x;
          playerEntity.y = sp.position.y + 0.06;
          playerEntity.z = sp.position.z;
          playerEntity.vx = 0;
          playerEntity.vz = 0;
          playerEntity.speedMs = 0;
          playerEntity.stallTimer = 0;
          playerEntity.yaw = Math.atan2(-sp.tangent.x, -sp.tangent.z);
        }

        if (cameraShake > 0) {
          cameraShake = Math.max(0, cameraShake - dt * 2.8);
        }

        // Update Player Physics
        const keys = keysRef.current;
        const fwdX = -Math.sin(playerEntity.yaw);
        const fwdZ = -Math.cos(playerEntity.yaw);
        const rightX = Math.cos(playerEntity.yaw);
        const rightZ = -Math.sin(playerEntity.yaw);

        const currentFwdSpeed = playerEntity.vx * fwdX + playerEntity.vz * fwdZ;
        const currentLatSpeed = playerEntity.vx * rightX + playerEntity.vz * rightZ;

        // Heavy smoke from damaged / broken down engine bay
        if ((playerEntity.brokenDown || playerEntity.health < 45) && !isSoftwareGl) {
          engineSmokeAcc += dt;
          const smokeInterval = playerEntity.brokenDown ? 0.09 : 0.22;
          if (engineSmokeAcc >= smokeInterval) {
            engineSmokeAcc = 0;
            spawnSmoke(
              playerEntity.x + fwdX * 1.45,
              playerEntity.y + 0.65,
              playerEntity.z + fwdZ * 1.45,
              playerEntity.brokenDown ? 2.1 : 1.25
            );
          }
        }

        if (playerEntity.crashTimer > 0) {
          // Player is mid-flip/tumble: slide uncontrollably while spinning through air
          playerEntity.vx *= Math.exp(-1.1 * dt);
          playerEntity.vz *= Math.exp(-1.1 * dt);
          playerEntity.x += playerEntity.vx * dt;
          playerEntity.z += playerEntity.vz * dt;
          playerEntity.speedMs = Math.hypot(playerEntity.vx, playerEntity.vz);
          playerEntity.isNitro = false;
          racingAudio.update(0.18, false, 0.4);
        } else if (playerEntity.brokenDown) {
          // Car is broken down after a hard slam: engine dead, coasts to stop, then opens repair modal
          playerEntity.vx *= Math.exp(-1.7 * dt);
          playerEntity.vz *= Math.exp(-1.7 * dt);
          playerEntity.x += playerEntity.vx * dt;
          playerEntity.z += playerEntity.vz * dt;
          playerEntity.speedMs = Math.hypot(playerEntity.vx, playerEntity.vz);
          playerEntity.isNitro = false;
          playerEntity.braking = false;
          racingAudio.update(0.05, false, 0);
          if (playerEntity.speedMs < 3.5) {
            setCarBrokenModal(true);
          }
        } else if (isRacingNow && !playerEntity.finished) {
          if (playerEntity.stallTimer > 0) {
            playerEntity.stallTimer = Math.max(0, playerEntity.stallTimer - dt);
            if (playerEntity.stallTimer === 0) {
              // Engine cranks & restarts cleanly ("keyin yana moshinasi zavod olsin")
              racingAudio.playBeep(true);
            }
          }

          const isStalling = playerEntity.stallTimer > 0;
          const brake = keys.down ? 1 : 0;
          const throttle = !isStalling && (keys.up || autoGasRef.current) && !keys.down ? 1 : 0;
          const keySteer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
          const steerInput = keySteer !== 0 ? keySteer : THREE.MathUtils.clamp(steerAnalogRef.current, -1, 1);

          const canNitro = !isStalling && keys.nitro && playerEntity.nitroAmount > 2 && throttle > 0;
          playerEntity.isNitro = canNitro;
          if (canNitro) {
            playerEntity.nitroAmount = Math.max(0, playerEntity.nitroAmount - dt * 26);
          } else {
            playerEntity.nitroAmount = Math.min(100, playerEntity.nitroAmount + dt * 7.5);
          }

          const topSpeed = playerEntity.maxSpeedMs * (canNitro ? playerEntity.nitroPower : 1);
          const slopeDrag = isPointToPoint
            ? builtTrack.samples[playerEntity.sampleIdx].tangent.y * (config.withCargo ? 11.5 : 8.5)
            : 0;
          let accel = -slopeDrag;
          if (throttle > 0) {
            const speedRatio = Math.max(0, currentFwdSpeed / topSpeed);
            const cargoPenalty = config.withCargo ? 0.92 : 1;
            accel += playerEntity.accelForce * cargoPenalty * (1.05 - speedRatio * 0.72) * (canNitro ? 1.48 : 1);
          } else if (brake > 0) {
            accel += currentFwdSpeed > 1.5 ? -36 : -14;
          } else {
            // Natural rolling drag
            accel += -currentFwdSpeed * (isStalling ? 0.95 : 0.42);
          }

          playerEntity.braking = brake > 0 && currentFwdSpeed > 2;

          // Steering
          const speedSteerFactor = THREE.MathUtils.clamp(Math.abs(currentFwdSpeed) / 14, 0.18, 1);
          const steerSign = currentFwdSpeed >= -0.5 ? 1 : -1;
          const targetSteer = steerInput * 0.55;
          playerEntity.steerAngle = THREE.MathUtils.damp(playerEntity.steerAngle, targetSteer, 12, dt);
          const turnRate = steerInput * 2.15 * speedSteerFactor * steerSign * (1 - Math.min(0.45, Math.abs(currentFwdSpeed) / 160));
          playerEntity.yaw += turnRate * dt;

          // Recompute forward/right after yaw update
          const nFwdX = -Math.sin(playerEntity.yaw);
          const nFwdZ = -Math.cos(playerEntity.yaw);
          const nRightX = Math.cos(playerEntity.yaw);
          const nRightZ = -Math.sin(playerEntity.yaw);

          const nextFwdSpeed = THREE.MathUtils.clamp(currentFwdSpeed + accel * dt, -22, topSpeed);
          // Lateral grip decays drift velocity
          const nextLatSpeed = currentLatSpeed * Math.exp(-playerEntity.gripFactor * dt);

          playerEntity.vx = nFwdX * nextFwdSpeed + nRightX * nextLatSpeed;
          playerEntity.vz = nFwdZ * nextFwdSpeed + nRightZ * nextLatSpeed;
          playerEntity.x += playerEntity.vx * dt;
          playerEntity.z += playerEntity.vz * dt;
          playerEntity.speedMs = Math.hypot(playerEntity.vx, playerEntity.vz);

          // Drift smoke & audio
          const driftMag = Math.abs(nextLatSpeed);
          if (driftMag > 4.2 && playerEntity.speedMs > 14 && !isSoftwareGl) {
            spawnSmoke(playerEntity.x, playerEntity.y, playerEntity.z, 1.1);
          }
          const gear = Math.min(6, Math.max(1, Math.floor((playerEntity.speedMs * 3.6) / 62) + 1));
          const gearProgress = ((playerEntity.speedMs * 3.6) % 62) / 62;
          const rpmRatio = isStalling ? 0.14 : 0.25 + gearProgress * 0.72;
          racingAudio.update(rpmRatio, canNitro, Math.max(0, (driftMag - 3.5) / 12));
        } else if (playerEntity.finished) {
          // Gentle coast after finish
          playerEntity.vx *= Math.exp(-1.8 * dt);
          playerEntity.vz *= Math.exp(-1.8 * dt);
          playerEntity.x += playerEntity.vx * dt;
          playerEntity.z += playerEntity.vz * dt;
          playerEntity.speedMs = Math.hypot(playerEntity.vx, playerEntity.vz);
          playerEntity.isNitro = false;
          racingAudio.update(0.2, false, 0);
        } else {
          // Countdown grid idle / revving (nobody moves until countdown hits 0!)
          playerEntity.vx = 0;
          playerEntity.vz = 0;
          playerEntity.speedMs = 0;
          racingAudio.update(keys.up ? 0.78 : 0.18, false, 0);
        }

        // GAI Officer Baton Stop, Boarding, Rear Pursuit & GAI Collision Flip/Crash Logic
        if (config.speedLimitKmh && gaiStates.length > 0 && !playerEntity.finished) {
          const currentKmh = playerEntity.speedMs * 3.6;
          const hasActiveStopOrChase = gaiStates.some(
            (st) => st.status === 'ordering' || st.status === 'boarding' || st.status === 'chasing'
          );

          // Trigger GAI officer baton order when approaching a checkpoint OR exceeding 100 km/h
          if (playerEntity.crashTimer <= 0 && !hasActiveStopOrChase && gaiCooldownRef.current <= 0) {
            const nearCp = gaiStates.find(
              (st) =>
                st.status === 'idle' &&
                playerEntity.sampleIdx >= st.cp.sampleIdx - 22 &&
                playerEntity.sampleIdx <= st.cp.sampleIdx + 1
            );
            if (nearCp && currentKmh > 12) {
              nearCp.status = 'ordering';
              nearCp.orderElapsed = 0;
              racingAudio.playBeep(false);
            } else if (currentKmh > config.speedLimitKmh) {
              overSpeedTimerRef.current += dt;
              if (overSpeedTimerRef.current >= 0.3) {
                overSpeedTimerRef.current = 0;
                const behindCp = gaiStates
                  .slice()
                  .reverse()
                  .find((st) => st.status === 'idle' && st.cp.sampleIdx < playerEntity.sampleIdx - 1);
                const aheadCp = gaiStates.find(
                  (st) => st.status === 'idle' && st.cp.sampleIdx >= playerEntity.sampleIdx - 1
                );
                if (behindCp && (!aheadCp || aheadCp.cp.sampleIdx - playerEntity.sampleIdx > 28)) {
                  behindCp.status = 'boarding';
                  behindCp.boardElapsed = 0;
                  racingAudio.playSiren();
                } else if (aheadCp) {
                  aheadCp.status = 'ordering';
                  aheadCp.orderElapsed = 0;
                  racingAudio.playBeep(false);
                }
              }
            } else {
              overSpeedTimerRef.current = 0;
            }
          }

          // Player's lateral offset on road so GAI patrol car targets right behind player
          const pSample = builtTrack.samples[playerEntity.sampleIdx];
          const playerLatOffset =
            (playerEntity.x - pSample.position.x) * pSample.normal.x +
            (playerEntity.z - pSample.position.z) * pSample.normal.z;

          // Update each GAI checkpoint state
          for (const st of gaiStates) {
            if (st.bumpCooldown > 0) {
              st.bumpCooldown = Math.max(0, st.bumpCooldown - dt);
            }

            if (st.status === 'idle') {
              st.cp.armPivot.rotation.z = THREE.MathUtils.damp(st.cp.armPivot.rotation.z, -0.22, 8, dt);
              st.cp.armPivot.rotation.x = THREE.MathUtils.damp(st.cp.armPivot.rotation.x, 0, 8, dt);
              st.cp.leftArmPivot.rotation.x = THREE.MathUtils.damp(st.cp.leftArmPivot.rotation.x, 0, 8, dt);
              st.cp.leftLegPivot.rotation.x = THREE.MathUtils.damp(st.cp.leftLegPivot.rotation.x, 0, 8, dt);
              st.cp.rightLegPivot.rotation.x = THREE.MathUtils.damp(st.cp.rightLegPivot.rotation.x, 0, 8, dt);
            } else if (st.status === 'ordering') {
              st.orderElapsed += dt;
              const wave = Math.sin(raceElapsedMs * 0.012) * 0.18;
              st.cp.armPivot.rotation.z = THREE.MathUtils.damp(
                st.cp.armPivot.rotation.z,
                -Math.PI * 0.56 + wave,
                14,
                dt
              );
              st.cp.armPivot.rotation.x = THREE.MathUtils.damp(st.cp.armPivot.rotation.x, 0.24, 14, dt);

              if (playerEntity.crashTimer <= 0 && currentKmh <= 8 && st.orderElapsed >= 0.35) {
                st.status = 'resolved';
                playerEntity.vx = 0;
                playerEntity.vz = 0;
                playerEntity.speedMs = 0;
                playerEntity.isNitro = false;
                racingAudio.update(0.18, false, 0);
                racingAudio.playSiren();
                const fine = config.fineAmount ?? 500000;
                onPayFineRef.current?.(fine);
                setFinesCount((c) => c + 1);
                gaiStoppedRef.current = true;
                setGaiStop({
                  caughtSpeed: Math.max(Math.round(currentKmh), config.speedLimitKmh),
                  fineAmount: fine,
                  wasChased: false,
                });
              } else if (playerEntity.sampleIdx > st.cp.sampleIdx + 1 && currentKmh > 12) {
                st.status = 'boarding';
                st.boardElapsed = 0;
                racingAudio.playSiren();
              }
            } else if (st.status === 'boarding') {
              st.boardElapsed += dt;
              const boardDuration = 0.52;
              const t = Math.min(1, st.boardElapsed / boardDuration);

              _v1.lerpVectors(st.cp.officerStartPos, st.cp.officerDoorPos, t);
              const hopY =
                t > 0.72
                  ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.35
                  : Math.abs(Math.sin(t * Math.PI * 5)) * 0.08;
              st.cp.officerGroup.position.set(_v1.x, _v1.y + hopY, _v1.z);
              st.cp.officerGroup.lookAt(
                st.cp.officerDoorPos.x,
                _v1.y + hopY,
                st.cp.officerDoorPos.z
              );

              const stride = Math.sin(st.boardElapsed * 24);
              st.cp.leftLegPivot.rotation.x = stride * 0.85;
              st.cp.rightLegPivot.rotation.x = -stride * 0.85;
              st.cp.leftArmPivot.rotation.x = -stride * 0.75;
              st.cp.armPivot.rotation.z = THREE.MathUtils.damp(st.cp.armPivot.rotation.z, -0.22, 14, dt);
              st.cp.armPivot.rotation.x = stride * 0.75;

              if (t > 0.82) {
                const sScale = 1 - ((t - 0.82) / 0.18) * 0.35;
                st.cp.officerGroup.scale.setScalar(sScale);
              }

              if (t >= 1) {
                st.status = 'chasing';
                st.chaseElapsed = 0;
                st.sirenTimer = 0;
                st.pinTimer = 0;
                st.cp.officerGroup.visible = false;
                st.cp.driverInCarGroup.visible = true;
                st.carSpeedMs = Math.max(20, playerEntity.speedMs * 0.85);
                racingAudio.playSiren();
              }
            } else if (st.status === 'chasing') {
              st.chaseElapsed += dt;
              st.sirenTimer += dt;
              if (st.sirenTimer >= 1.05) {
                st.sirenTimer = 0;
                racingAudio.playSiren();
              }

              st.carSampleIdx = findClosestSample(st.carX, st.carY, st.carZ, st.carSampleIdx);
              const alongGapM =
                (st.carX - playerEntity.x) * pSample.tangent.x +
                (st.carZ - playerEntity.z) * pSample.tangent.z;
              const distToPlayer = Math.hypot(playerEntity.x - st.carX, playerEntity.z - st.carZ);
              const patrolTopSpeed = Math.max(46, playerEntity.maxSpeedMs * 1.03);

              if (alongGapM > 2.0) {
                st.returningBehind = true;
              } else if (alongGapM <= -8.0) {
                st.returningBehind = false;
              }

              const sideClearLane =
                playerLatOffset > 0
                  ? Math.max(-roadHalfW + 1.4, playerLatOffset - 4.0)
                  : Math.min(roadHalfW - 1.4, playerLatOffset + 4.0);

              let targetPosSampleIdx: number;
              let targetLane: number;
              let desiredChaseSpeed: number;

              if (playerEntity.crashTimer > 0 && distToPlayer < 16) {
                // Hold back slightly while player tumbles through air so patrol doesn't get stuck underneath
                targetPosSampleIdx = Math.min(totalSamples - 1, st.carSampleIdx + 7);
                targetLane = THREE.MathUtils.clamp(playerLatOffset, -roadHalfW + 1.2, roadHalfW - 1.2);
                desiredChaseSpeed = Math.max(6, playerEntity.speedMs * 0.5);
              } else if (st.returningBehind) {
                targetPosSampleIdx = Math.max(0, playerEntity.sampleIdx - 4);
                targetLane = sideClearLane;
                desiredChaseSpeed = Math.min(
                  patrolTopSpeed,
                  Math.max(24, Math.abs(alongGapM) * 1.2 + Math.max(0, playerEntity.speedMs) * 0.45)
                );
              } else if (alongGapM > -4.6) {
                targetPosSampleIdx = Math.min(totalSamples - 1, st.carSampleIdx + 7);
                targetLane = THREE.MathUtils.clamp(playerLatOffset, -roadHalfW + 1.2, roadHalfW - 1.2);
                desiredChaseSpeed = Math.max(0, playerEntity.speedMs - (alongGapM + 5.2) * 2.4);
              } else {
                targetPosSampleIdx = Math.min(totalSamples - 1, st.carSampleIdx + 7);
                targetLane = THREE.MathUtils.clamp(playerLatOffset, -roadHalfW + 1.2, roadHalfW - 1.2);
                const behindDist = -alongGapM;
                const catchBoost = behindDist > 20 ? 8.5 : behindDist > 8 ? 3.2 : 1.0;
                desiredChaseSpeed = Math.min(
                  patrolTopSpeed,
                  Math.max(22, playerEntity.speedMs + catchBoost)
                );
              }

              const targetSample = builtTrack.samples[targetPosSampleIdx];
              const tx = targetSample.position.x + targetSample.normal.x * targetLane;
              const tz = targetSample.position.z + targetSample.normal.z * targetLane;
              const desiredYaw = Math.atan2(-(tx - st.carX), -(tz - st.carZ));
              let yawDiff = desiredYaw - st.carYaw;
              while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
              while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
              const maxTurnRate = st.returningBehind ? 6.0 : 3.4;
              st.carYaw += THREE.MathUtils.clamp(yawDiff, -maxTurnRate * dt, maxTurnRate * dt);

              st.carSpeedMs = THREE.MathUtils.damp(st.carSpeedMs, desiredChaseSpeed, 3.8, dt);
              st.carX += -Math.sin(st.carYaw) * st.carSpeedMs * dt;
              st.carZ += -Math.cos(st.carYaw) * st.carSpeedMs * dt;

              const spCar = builtTrack.samples[st.carSampleIdx];
              const cdx = st.carX - spCar.position.x;
              const cdz = st.carZ - spCar.position.z;
              const cLat = cdx * spCar.normal.x + cdz * spCar.normal.z;
              if (Math.abs(cLat) > roadHalfW) {
                const clamped = Math.sign(cLat) * roadHalfW;
                st.carX = spCar.position.x + spCar.normal.x * clamped;
                st.carZ = spCar.position.z + spCar.normal.z * clamped;
              }
              st.carY = THREE.MathUtils.damp(st.carY, spCar.position.y + 0.06, 18, dt);
              st.cp.patrolCarGroup.position.set(st.carX, st.carY, st.carZ);
              st.cp.patrolCarGroup.rotation.y = st.carYaw;

              const pWheelSpin = (st.carSpeedMs / 0.35) * dt;
              for (const pw of st.cp.patrolWheels) {
                pw.rotation.x -= pWheelSpin;
              }

              const updatedDist = Math.hypot(playerEntity.x - st.carX, playerEntity.z - st.carZ);
              const updatedGap =
                (st.carX - playerEntity.x) * pSample.tangent.x +
                (st.carZ - playerEntity.z) * pSample.tangent.z;

              // Boxed-in / pinned meter while fleeing slowly with patrol right behind
              if (playerEntity.crashTimer <= 0 && updatedGap <= 0 && updatedDist < 5.5 && currentKmh < 78) {
                st.pinTimer += dt;
              } else {
                st.pinTimer = Math.max(0, st.pinTimer - dt * 0.65);
              }

              // Caught by GAI patrol car if player stops/slows OR patrol pins player for 2.1s
              if (
                playerEntity.crashTimer <= 0 &&
                (st.pinTimer >= 2.1 ||
                  (st.chaseElapsed > 1.2 && currentKmh <= 10 && updatedDist < 18))
              ) {
                st.status = 'resolved';
                st.carSpeedMs = 0;
                playerEntity.vx = 0;
                playerEntity.vz = 0;
                playerEntity.speedMs = 0;
                playerEntity.isNitro = false;
                racingAudio.update(0.18, false, 0);
                racingAudio.playSiren();
                const fine = config.fineAmount ?? 500000;
                onPayFineRef.current?.(fine);
                setFinesCount((c) => c + 1);
                gaiStoppedRef.current = true;
                setGaiStop({
                  caughtSpeed: Math.max(Math.round(currentKmh), config.speedLimitKmh),
                  fineAmount: fine,
                  wasChased: true,
                });
              } else if (
                st.chaseElapsed > 2.5 &&
                playerEntity.sampleIdx - st.carSampleIdx > 40 &&
                updatedDist > 135
              ) {
                st.status = 'resolved';
                st.carSpeedMs = 0;
                gaiEscapedTimer = 2.8;
              }
            } else {
              if (st.carSpeedMs > 0.5) {
                st.carSpeedMs = Math.max(0, st.carSpeedMs - 20 * dt);
                st.carX += -Math.sin(st.carYaw) * st.carSpeedMs * dt;
                st.carZ += -Math.cos(st.carYaw) * st.carSpeedMs * dt;
                st.cp.patrolCarGroup.position.set(st.carX, st.carY, st.carZ);
              }
              st.cp.armPivot.rotation.z = THREE.MathUtils.damp(st.cp.armPivot.rotation.z, -0.22, 8, dt);
              st.cp.armPivot.rotation.x = THREE.MathUtils.damp(st.cp.armPivot.rotation.x, 0, 8, dt);
            }

            // Physical Collision with ANY GAI Patrol Car OR Standing GAI Officer -> Player Car Flies & Flips!
            const distCar = Math.hypot(playerEntity.x - st.carX, playerEntity.z - st.carZ);
            if (distCar > 0.05 && distCar < 3.45 && Math.abs(playerEntity.y - st.carY) < 3.2) {
              const nx = (playerEntity.x - st.carX) / distCar;
              const nz = (playerEntity.z - st.carZ) / distCar;
              const overlap = 3.45 - distCar;
              playerEntity.x += nx * overlap;
              playerEntity.z += nz * overlap;

              if (playerEntity.crashTimer <= 0 && playerEntity.crashCooldown <= 0) {
                const impactStrength = THREE.MathUtils.clamp(
                  (playerEntity.speedMs + st.carSpeedMs + 14) / 20,
                  1.25,
                  2.2
                );
                triggerCrash(playerEntity, nx, nz, impactStrength);
                cameraShake = Math.max(cameraShake, 0.92);
                racingAudio.playCrash(impactStrength);
                if (st.status === 'chasing') {
                  st.carSpeedMs = Math.max(0, st.carSpeedMs * 0.45);
                }
              }
            }

            if (st.cp.officerGroup.visible) {
              const ox = st.cp.officerGroup.position.x;
              const oy = st.cp.officerGroup.position.y;
              const oz = st.cp.officerGroup.position.z;
              const distOff = Math.hypot(playerEntity.x - ox, playerEntity.z - oz);
              if (distOff > 0.05 && distOff < 1.95 && Math.abs(playerEntity.y - oy) < 2.6) {
                const nx = (playerEntity.x - ox) / distOff;
                const nz = (playerEntity.z - oz) / distOff;
                const overlap = 1.95 - distOff;
                playerEntity.x += nx * overlap;
                playerEntity.z += nz * overlap;

                if (playerEntity.crashTimer <= 0 && playerEntity.crashCooldown <= 0) {
                  const impactStrength = THREE.MathUtils.clamp(
                    (playerEntity.speedMs + 14) / 18,
                    1.25,
                    2.1
                  );
                  triggerCrash(playerEntity, nx, nz, impactStrength);
                  cameraShake = Math.max(cameraShake, 0.85);
                  racingAudio.playCrash(impactStrength);
                }
              }
            }
          }
        }

        // Update AI & Remote Human Racers
        const remoteMap = remoteTelemetryRef.current;

        for (const r of racers) {
          if (!r.isPlayer && r.isHuman) {
            // Multiplayer remote human car interpolation
            const pkt = remoteMap[r.id];
            if (pkt) {
              r.x = THREE.MathUtils.damp(r.x, pkt.x, 12, dt);
              r.y = THREE.MathUtils.damp(r.y, pkt.y, 12, dt);
              r.z = THREE.MathUtils.damp(r.z, pkt.z, 12, dt);
              // Smooth angular wrap
              let diff = pkt.rotY - r.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              r.yaw += diff * Math.min(1, 12 * dt);
              r.speedMs = pkt.speedKmh / 3.6;
              r.steerAngle = pkt.steer;
              r.braking = pkt.braking;
              r.isNitro = pkt.nitro;
              r.lap = pkt.lap;
              r.totalProgress = (pkt.lap - 1) + pkt.progress;
              r.finished = pkt.finished;
              r.finishTimeMs = pkt.finishTimeMs;
            }
          } else if (!r.isPlayer && !r.isHuman && isRacingNow) {
            if (r.crashTimer > 0) {
              // AI car is tumbling/rolling after collision
              r.vx *= Math.exp(-1.05 * dt);
              r.vz *= Math.exp(-1.05 * dt);
              r.x += r.vx * dt;
              r.z += r.vz * dt;
              r.speedMs = Math.hypot(r.vx, r.vz);
              r.isNitro = false;
            } else {
              // Smart AI Spline Driver
            const lookAheadSteps = Math.max(8, Math.round(r.speedMs * 0.48));
            const targetIdx = (r.sampleIdx + lookAheadSteps) % totalSamples;
            const farIdx = (r.sampleIdx + lookAheadSteps * 2) % totalSamples;
            const targetSample = builtTrack.samples[targetIdx];
            const farSample = builtTrack.samples[farIdx];

            // Curve sharpness check to brake smoothly on hairpins
            const cornerDot = targetSample.tangent.dot(farSample.tangent);
            const cornerSpeedCap = cornerDot < 0.88 ? r.maxSpeedMs * 0.62 : cornerDot < 0.96 ? r.maxSpeedMs * 0.82 : r.maxSpeedMs;

            // Rubber-banding subtly keeps mega-races competitive
            const gapToPlayer = playerEntity.totalProgress - r.totalProgress;
            const rubberMult = THREE.MathUtils.clamp(1 + gapToPlayer * 0.14, 0.9, 1.15);
            const desiredSpeed = Math.min(r.maxSpeedMs * 1.12, cornerSpeedCap * rubberMult);

            if (r.speedMs < desiredSpeed) {
              r.speedMs = Math.min(desiredSpeed, r.speedMs + r.accelForce * dt);
              r.braking = false;
            } else {
              r.speedMs = Math.max(desiredSpeed, r.speedMs - 24 * dt);
              r.braking = r.speedMs - desiredSpeed > 6;
            }

            r.isNitro = cornerDot > 0.985 && r.speedMs > r.maxSpeedMs * 0.72 && r.nitroAmount > 15;
            if (r.isNitro) {
              r.speedMs = Math.min(r.maxSpeedMs * 1.16, r.speedMs + 8 * dt);
              r.nitroAmount = Math.max(0, r.nitroAmount - dt * 18);
            } else {
              r.nitroAmount = Math.min(100, r.nitroAmount + dt * 6);
            }

            // During first 4 seconds keep AI straight in its start lane before lane-changing
            if (raceElapsedMs < 4000) {
              r.aiTargetLane = r.aiLaneOffset;
            }
            r.aiLaneOffset = THREE.MathUtils.damp(r.aiLaneOffset, r.aiTargetLane, 1.8, dt);

            const tx = targetSample.position.x + targetSample.normal.x * r.aiLaneOffset;
            const tz = targetSample.position.z + targetSample.normal.z * r.aiLaneOffset;
            const desiredYaw = Math.atan2(-(tx - r.x), -(tz - r.z));
            let yawDiff = desiredYaw - r.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            r.yaw += THREE.MathUtils.clamp(yawDiff, -2.6 * dt, 2.6 * dt);
            r.steerAngle = THREE.MathUtils.clamp(yawDiff * 0.8, -0.45, 0.45);

            r.vx = -Math.sin(r.yaw) * r.speedMs;
            r.vz = -Math.cos(r.yaw) * r.speedMs;
            r.x += r.vx * dt;
            r.z += r.vz * dt;
            }
          }

          // Track Surface & Guardrail Anti-Stuck Bounce + Lap Progress
          if (r.isPlayer || !r.isHuman) {
            updateProgressAndLaps(r, raceElapsedMs);
            const sp = builtTrack.samples[r.sampleIdx];
            const dx = r.x - sp.position.x;
            const dz = r.z - sp.position.z;
            const latOffset = dx * sp.normal.x + dz * sp.normal.z;
            const safeEdge = roadHalfW - 0.75;

            if (Math.abs(latOffset) > safeEdge) {
              const sideSign = Math.sign(latOffset);
              const clampedLat = sideSign * safeEdge;
              r.x = sp.position.x + sp.normal.x * clampedLat;
              r.z = sp.position.z + sp.normal.z * clampedLat;

              // Decompose velocity so outward rail velocity bounces cleanly back onto asphalt
              const vAlongT = r.vx * sp.tangent.x + r.vz * sp.tangent.z;
              const vAlongN = r.vx * sp.normal.x + r.vz * sp.normal.z;
              const outwardImpact = vAlongN * sideSign;

              if (outwardImpact > 0) {
                const bouncedN = -sideSign * Math.max(2.6, outwardImpact * 0.42);
                const keptT = vAlongT * 0.93;
                r.vx = sp.tangent.x * keptT + sp.normal.x * bouncedN;
                r.vz = sp.tangent.z * keptT + sp.normal.z * bouncedN;
                r.speedMs = Math.hypot(r.vx, r.vz);
              }

              // Steer nose gently back onto road so car never remains trapped against guardrail
              const trackYaw = Math.atan2(-sp.tangent.x, -sp.tangent.z);
              let diff = trackYaw - r.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              r.yaw += diff * 0.42;

              // Only a violent high-speed perpendicular slam into the guardrail damages / stalls engine
              if (r.isPlayer && outwardImpact > 21 && r.crashCooldown <= 0 && !r.brokenDown) {
                r.crashCooldown = 1.0;
                r.health = Math.max(0, r.health - 28);
                cameraShake = Math.max(cameraShake, 0.55);
                racingAudio.playCrash(0.9);
                if (r.health <= 0) {
                  r.brokenDown = true;
                  triggerCrash(r, -sp.normal.x * sideSign, -sp.normal.z * sideSign, 1.4);
                } else if (r.stallTimer <= 0) {
                  r.stallTimer = 0.85;
                }
              }
            }
            r.y = THREE.MathUtils.damp(r.y, sp.position.y + 0.06, 18, dt);
          }
        }

        // Elastic Car-to-Car Nudges, Stall/Restart & Severe Crash Breakdown
        for (let i = 0; i < racers.length; i++) {
          for (let j = i + 1; j < racers.length; j++) {
            const a = racers[i];
            const b = racers[j];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const distSq = dx * dx + dz * dz;
            const minDist = 2.45;
            if (distSq > 0.001 && distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const overlap = (minDist - dist) * 0.58;
              const nx = dx / dist;
              const nz = dz / dist;

              if (!a.isHuman || a.isPlayer) {
                a.x -= nx * overlap;
                a.z -= nz * overlap;
              }
              if (!b.isHuman || b.isPlayer) {
                b.x += nx * overlap;
                b.z += nz * overlap;
              }

              // Relative closing velocity along collision normal
              const rvx = b.vx - a.vx;
              const rvz = b.vz - a.vz;
              const relAlongNormal = rvx * nx + rvz * nz;
              const closingSpeed = Math.max(0, -relAlongNormal);

              if (relAlongNormal < 0) {
                const jImpulse = -0.62 * relAlongNormal;
                if (!a.isHuman || a.isPlayer) {
                  a.vx -= jImpulse * nx;
                  a.vz -= jImpulse * nz;
                }
                if (!b.isHuman || b.isPlayer) {
                  b.vx += jImpulse * nx;
                  b.vz += jImpulse * nz;
                }
              }

              const playerInvolved = a.isPlayer || b.isPlayer;
              if (playerInvolved) {
                const pCar = a.isPlayer ? a : b;
                const oCar = a.isPlayer ? b : a;
                const pDirX = a.isPlayer ? -nx : nx;
                const pDirZ = a.isPlayer ? -nz : nz;

                if (closingSpeed < 17) {
                  // Light / normal rub or bump -> just nudge/slide apart smoothly ("pichi surilib ketsin")
                  if (closingSpeed > 3.5 && pCar.crashCooldown <= 0) {
                    cameraShake = Math.max(cameraShake, 0.16);
                    racingAudio.playCrash(0.22);
                  }
                } else if (closingSpeed < 30 && pCar.crashCooldown <= 0 && !pCar.brokenDown) {
                  // Medium-hard impact -> slide, brief engine stall then re-start ("keyin yana zavod olsin")
                  pCar.crashCooldown = 1.0;
                  pCar.health = Math.max(0, pCar.health - Math.round(14 + (closingSpeed - 17) * 1.4));
                  cameraShake = Math.max(cameraShake, 0.55);
                  racingAudio.playCrash(0.85);
                  if (closingSpeed >= 23 && oCar.crashTimer <= 0 && oCar.crashCooldown <= 0) {
                    triggerCrash(oCar, -pDirX, -pDirZ, 1.05);
                  }
                  if (pCar.health <= 0) {
                    pCar.brokenDown = true;
                    triggerCrash(pCar, pDirX, pDirZ, 1.55);
                  } else {
                    pCar.stallTimer = 0.95;
                  }
                } else if (closingSpeed >= 30 && pCar.crashTimer <= 0 && pCar.crashCooldown <= 0) {
                  // Severe slam -> car breaks down ("qattiq urulganda moshinasi buzilib qolsin")
                  pCar.health = 0;
                  pCar.brokenDown = true;
                  triggerCrash(pCar, pDirX, pDirZ, 1.85);
                  if (oCar.crashTimer <= 0 && oCar.crashCooldown <= 0) {
                    triggerCrash(oCar, -pDirX, -pDirZ, 1.35);
                  }
                  cameraShake = Math.max(cameraShake, 1.0);
                  racingAudio.playCrash(2.0);
                }
              } else if (closingSpeed > 22) {
                // AI vs AI heavy crash only
                const aHitB = (a.vx * nx + a.vz * nz) > (b.vx * -nx + b.vz * -nz);
                const victim = aHitB ? b : a;
                const dirX = aHitB ? nx : -nx;
                const dirZ = aHitB ? nz : -nz;
                triggerCrash(victim, dirX, dirZ, THREE.MathUtils.clamp(closingSpeed / 22, 0.85, 1.8));
              }

              // AI lane dodge when blocked
              if (!a.isHuman) a.aiTargetLane = ((a.aiTargetLane + 4.5) % 12) - 6;
              if (!b.isHuman) b.aiTargetLane = ((b.aiTargetLane - 4.5) % 12) - 6;
            }
          }
        }

        // Update Crash Airborne Flip/Tumble & Apply Visual Transforms to all 3D Car Rigs
        for (const r of racers) {
          if (r.crashCooldown > 0) {
            r.crashCooldown = Math.max(0, r.crashCooldown - dt);
          }

          if (r.crashTimer > 0) {
            r.crashTimer -= dt;
            r.crashVy -= 22 * dt; // Gravity
            r.crashHeight += r.crashVy * dt;

            if (r.crashHeight <= 0) {
              r.crashHeight = 0;
              if (r.crashVy < -3.5) {
                // Bounce off asphalt!
                r.crashVy = -r.crashVy * 0.44;
                r.crashRollVel *= 0.78;
                r.crashPitchVel *= 0.78;
                if (!isSoftwareGl) {
                  spawnSmoke(r.x, r.y + 0.2, r.z, 1.4);
                }
              } else {
                r.crashVy = 0;
                r.crashRollVel *= Math.exp(-3.5 * dt);
                r.crashPitchVel *= Math.exp(-3.5 * dt);
              }
            }

            r.crashRoll += r.crashRollVel * dt;
            r.crashPitch += r.crashPitchVel * dt;
            r.yaw += r.crashYawVel * dt;

            if (r.crashTimer <= 0) {
              // Recover upright cleanly inside drivable road width
              r.crashTimer = 0;
              r.crashCooldown = 1.4;
              const sp = builtTrack.samples[r.sampleIdx];
              const dx = r.x - sp.position.x;
              const dz = r.z - sp.position.z;
              const lat = dx * sp.normal.x + dz * sp.normal.z;
              const safeLat = THREE.MathUtils.clamp(lat, -(roadHalfW - 1.6), roadHalfW - 1.6);
              r.x = sp.position.x + sp.normal.x * safeLat;
              r.z = sp.position.z + sp.normal.z * safeLat;
              r.yaw = Math.atan2(-sp.tangent.x, -sp.tangent.z);
              if (r.brokenDown) {
                r.vx = 0;
                r.vz = 0;
                r.speedMs = 0;
              } else {
                r.vx = -Math.sin(r.yaw) * Math.max(12, r.speedMs * 0.55);
                r.vz = -Math.cos(r.yaw) * Math.max(12, r.speedMs * 0.55);
                r.speedMs = Math.hypot(r.vx, r.vz);
                if (r.isPlayer && r.stallTimer <= 0) {
                  r.stallTimer = 0.75; // brief re-ignition ("zavod olish") on landing
                }
              }
            }
          } else {
            // Smoothly settle upright after crash finishes
            r.crashHeight = THREE.MathUtils.damp(r.crashHeight, 0, 14, dt);
            r.crashRoll = THREE.MathUtils.damp(r.crashRoll, 0, 12, dt);
            r.crashPitch = THREE.MathUtils.damp(r.crashPitch, 0, 12, dt);
          }

          // Lift pivot slightly when flipped upside down so roof/wheels sit naturally above tarmac
          const flipLift = Math.abs(Math.sin(r.crashRoll)) * 0.45 + Math.abs(Math.sin(r.crashPitch)) * 0.45;
          r.rig.root.position.set(r.x, r.y + r.crashHeight + flipLift, r.z);
          r.rig.root.rotation.set(r.crashPitch, r.yaw, r.crashRoll);

          // Subtle suspension roll & pitch on bodyGroup
          const targetRoll = r.crashTimer > 0 ? 0 : THREE.MathUtils.clamp(-r.steerAngle * (r.speedMs / 65) * 0.09, -0.07, 0.07);
          const targetPitch = r.crashTimer > 0 ? 0 : r.isNitro ? 0.025 : r.braking ? -0.03 : 0;
          r.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(r.rig.bodyGroup.rotation.z, targetRoll, 10, dt);
          r.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(r.rig.bodyGroup.rotation.x, targetPitch, 10, dt);

          // Front steering + wheel spin
          r.rig.wheels.flPivot.rotation.y = r.steerAngle;
          r.rig.wheels.frPivot.rotation.y = r.steerAngle;
          const wheelRotDelta = (r.speedMs / 0.34) * dt;
          r.rig.wheels.flSpin.rotation.x -= wheelRotDelta;
          r.rig.wheels.frSpin.rotation.x -= wheelRotDelta;
          r.rig.wheels.rlSpin.rotation.x -= wheelRotDelta;
          r.rig.wheels.rrSpin.rotation.x -= wheelRotDelta;

          // Taillights & Nitro flames
          r.rig.tailLightMaterial.emissiveIntensity = r.braking ? 4.2 : 1.3;
          for (const flame of r.rig.nitroFlames) {
            flame.visible = r.isNitro;
            if (r.isNitro) {
              flame.scale.set(1, 1, 0.8 + Math.random() * 0.55);
            }
          }
        }

        // Update Smoke Particles only while active (avoids idle GPU buffer upload)
        if (smokeDirty) {
          let anySmokeActive = false;
          for (let i = 0; i < particleCount; i++) {
            const p = particles[i];
            if (p.life > 0) {
              p.life -= dt;
              p.y += dt * 1.4;
              const s = p.scale * (1 + (1 - p.life / p.maxLife) * 1.8);
              dummy.position.set(p.x, p.y, p.z);
              dummy.scale.setScalar(s);
              anySmokeActive = true;
            } else {
              dummy.position.set(0, -100, 0);
              dummy.scale.setScalar(0.01);
            }
            dummy.updateMatrix();
            smokeInst.setMatrixAt(i, dummy.matrix);
          }
          smokeInst.instanceMatrix.needsUpdate = true;
          smokeDirty = anySmokeActive;
        }

        // Animate Cheering Spectators across all 8 Grandstands
        crowdAnimTime += dt;
        if (cheerSoundCooldown > 0) {
          cheerSoundCooldown = Math.max(0, cheerSoundCooldown - dt);
        }
        crowdFrameSkip = (crowdFrameSkip + 1) % (isSoftwareGl ? 4 : isMobileGpu ? 2 : 1);
        if (crowdFrameSkip === 0) {
          activeCheeringZone = builtTrack.updateCrowd(crowdAnimTime, playerEntity.x, playerEntity.z);
          if (activeCheeringZone && activeCheeringZone !== lastCheeredZone && cheerSoundCooldown <= 0 && playerEntity.speedMs > 10) {
            racingAudio.playCrowdCheer();
            cheerSoundCooldown = 5.5;
          }
          lastCheeredZone = activeCheeringZone;
        }

        // Move Directional Shadow Camera with Player Car
        if (sun.castShadow) {
          sun.position.set(playerEntity.x + 110, playerEntity.y + 180, playerEntity.z + 80);
          sun.target.position.set(playerEntity.x, playerEntity.y, playerEntity.z);
          sun.target.updateMatrixWorld();
        }

        // Camera Choreography (Rear-View [V] / Chase / Far / Hood)
        const pFwdX = -Math.sin(playerEntity.yaw);
        const pFwdZ = -Math.cos(playerEntity.yaw);
        const mode = cameraModeRef.current;

        if (rearViewRef.current) {
          // Look backward over the car's roof directly at the pursuing GAI patrol car behind you!
          _camTarget.set(
            playerEntity.x + pFwdX * 6.8,
            playerEntity.y + 3.0,
            playerEntity.z + pFwdZ * 6.8
          );
          camera.position.copy(_camTarget);
          _camLook.set(
            playerEntity.x - pFwdX * 14,
            playerEntity.y + 1.0,
            playerEntity.z - pFwdZ * 14
          );
          camera.lookAt(_camLook);
        } else if (mode === 'hood') {
          _camTarget.set(
            playerEntity.x + pFwdX * 0.55,
            playerEntity.y + 1.32,
            playerEntity.z + pFwdZ * 0.55
          );
          _camLook.set(
            playerEntity.x + pFwdX * 28,
            playerEntity.y + 1.05,
            playerEntity.z + pFwdZ * 28
          );
          camera.position.copy(_camTarget);
          camera.lookAt(_camLook);
        } else {
          const isChasedClose = gaiStates.some(
            (st) =>
              st.status === 'chasing' &&
              Math.hypot(playerEntity.x - st.carX, playerEntity.z - st.carZ) < 28
          );
          const distBack = (mode === 'far' ? 10.6 : 7.2) + (isChasedClose ? 2.1 : 0);
          const heightUp = (mode === 'far' ? 4.2 : 2.75) + (isChasedClose ? 0.75 : 0);
          _camTarget.set(
            playerEntity.x - pFwdX * distBack,
            playerEntity.y + heightUp,
            playerEntity.z - pFwdZ * distBack
          );
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 9.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 7.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 9.5, dt);
          if (cameraShake > 0.01) {
            camera.position.x += (Math.random() - 0.5) * cameraShake * 0.9;
            camera.position.y += (Math.random() - 0.5) * cameraShake * 0.7;
          }
          _camLook.set(
            playerEntity.x + pFwdX * 8,
            playerEntity.y + 1.15,
            playerEntity.z + pFwdZ * 8
          );
          camera.lookAt(_camLook);
        }

        // Dynamic speed FOV widening
        const speedKmh = playerEntity.speedMs * 3.6;
        const targetFov = 62 + Math.min(20, (speedKmh / 360) * 18) + (playerEntity.isNitro ? 5 : 0);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
          camera.updateProjectionMatrix();
        }

        // Multiplayer telemetry emit at 20Hz
        telemetryAccumulator += dt;
        if (onSendTelRef.current && telemetryAccumulator >= 0.05) {
          telemetryAccumulator = 0;
          onSendTelRef.current({
            x: Number(playerEntity.x.toFixed(2)),
            y: Number(playerEntity.y.toFixed(2)),
            z: Number(playerEntity.z.toFixed(2)),
            rotY: Number(playerEntity.yaw.toFixed(3)),
            speedKmh: Math.round(speedKmh),
            steer: Number(playerEntity.steerAngle.toFixed(2)),
            braking: playerEntity.braking,
            nitro: playerEntity.isNitro,
            lap: playerEntity.lap,
            progress: Number(playerEntity.lastProgress.toFixed(4)),
            finished: playerEntity.finished,
            finishTimeMs: Math.round(playerEntity.finishTimeMs),
          });
        }

        // Finish Check
        if (playerEntity.finished && !finishedTriggeredRef.current) {
          finishedTriggeredRef.current = true;
          const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
          const results: RacerResult[] = sorted.map((r, idx) => {
            const estRemainingSec = r.finished
              ? 0
              : Math.max(0.5, ((config.laps - r.totalProgress) * builtTrack.totalLength) / Math.max(25, r.speedMs));
            const totalMs = r.finished ? r.finishTimeMs : Math.round(raceElapsedMs + estRemainingSec * 1000);
            return {
              id: r.id,
              name: r.name,
              carName: r.carName,
              isPlayer: r.isPlayer,
              isHuman: r.isHuman,
              position: idx + 1,
              totalTimeMs: Math.round(totalMs),
              bestLapMs: Math.round(r.bestLapMs || totalMs / config.laps),
              finished: r.finished,
            };
          });
          setTimeout(() => onFinishRef.current(results), 750);
        }

        // Throttled HUD update (~12Hz so React UI stays ultra light)
        hudAccumulator += dt;
        if (hudAccumulator >= 0.085) {
          hudAccumulator = 0;
          const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
          const pos = sorted.findIndex((r) => r.isPlayer) + 1;

          // Wrong way check
          const sp = builtTrack.samples[playerEntity.sampleIdx];
          _v1.set(-Math.sin(playerEntity.yaw), 0, -Math.cos(playerEntity.yaw));
          _v2.copy(sp.tangent).setY(0).normalize();
          const wrongWay = playerEntity.speedMs > 5 && _v1.dot(_v2) < -0.35;

          const gear = Math.min(6, Math.max(1, Math.floor(speedKmh / 62) + 1));
          const rpmRatio = Math.min(1, 0.22 + ((speedKmh % 62) / 62) * 0.76);

          const activeChaser = gaiStates.find((st) => st.status === 'chasing');
          const activeBoarding = gaiStates.find((st) => st.status === 'boarding');
          const activeOrdering = gaiStates.find((st) => st.status === 'ordering');
          const gaiAlert: HudState['gaiAlert'] = activeChaser
            ? 'chasing'
            : activeBoarding
              ? 'boarding'
              : activeOrdering
                ? 'ordering'
                : gaiEscapedTimer > 0
                  ? 'escaped'
                  : 'none';
          const gaiChaseDistM = activeChaser
            ? Math.round(Math.hypot(playerEntity.x - activeChaser.carX, playerEntity.z - activeChaser.carZ))
            : 0;

          setHud({
            speedKmh: Math.round(speedKmh),
            rpmRatio,
            gear,
            nitro: Math.round(playerEntity.nitroAmount),
            carHealth: Math.round(playerEntity.health),
            stalling: playerEntity.stallTimer > 0,
            brokenDown: playerEntity.brokenDown,
            lap: Math.min(config.laps, playerEntity.lap),
            totalLaps: config.laps,
            position: pos,
            totalRacers: racers.length,
            raceTimeMs: Math.round(raceElapsedMs),
            countdown: countdownTimer > 0 ? Math.ceil(countdownTimer) : goBannerTimer > 0 ? 0 : -1,
            cameraMode: cameraModeRef.current,
            wrongWay,
            crashed: playerEntity.crashTimer > 0,
            elevationM: Math.max(0, Math.round(playerEntity.y)),
            climbPercent: Math.min(100, Math.round((playerEntity.sampleIdx / Math.max(1, totalSamples - 6)) * 100)),
            gaiAlert,
            gaiChaseDistM,
            cheeringZone: activeCheeringZone,
            rearView: rearViewRef.current,
            minimapRacers: [
              ...racers.map((r) => ({
                x: r.x,
                z: r.z,
                isPlayer: r.isPlayer,
                isHuman: r.isHuman,
                isPolice: false,
              })),
              ...gaiStates
                .filter((st) => st.status === 'chasing' || st.status === 'boarding' || st.status === 'ordering')
                .map((st) => ({
                  x: st.carX,
                  z: st.carZ,
                  isPlayer: false,
                  isHuman: false,
                  isPolice: true,
                })),
            ],
            standingsTop: sorted.slice(0, 5).map((r, i) => ({
              id: r.id,
              name: r.name,
              position: i + 1,
              isPlayer: r.isPlayer,
            })),
          });
        }
      } else if (gaiStoppedRef.current) {
        racingAudio.update(0.18, false, 0);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      racingAudio.stop();
      racers.forEach((r) => r.rig.dispose());
      builtTrack.dispose();
      pGeo.dispose();
      pMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [config, playerCar, playerTuning, playerNickname, fanCount, trackSpec, remoteTelemetryRef]);

  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  // Precompute SVG track polyline
  const minimapPath = trackSpec.controlPoints
    .map(([x, , z]) => {
      const px = ((x - minimapBounds.minX) / minimapBounds.span) * 110 + 10;
      const py = ((z - minimapBounds.minZ) / minimapBounds.span) * 110 + 10;
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');

  const bindPedalPointer = (key: 'up' | 'down' | 'nitro', activeKey: 'gas' | 'brake' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      keysRef.current[key] = true;
      setPedalActive((prev) => ({ ...prev, [activeKey]: true }));
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      keysRef.current[key] = false;
      setPedalActive((prev) => ({ ...prev, [activeKey]: false }));
    },
    onPointerCancel: () => {
      keysRef.current[key] = false;
      setPedalActive((prev) => ({ ...prev, [activeKey]: false }));
    },
  });

  return (
    <div className="race-touch-surface fixed inset-0 z-50 bg-[#07090E] select-none overflow-hidden">
      {/* Isolated WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090B10]/95 text-center p-6">
          <div>
            <h2 className="text-2xl font-display font-bold text-white mb-2">WebGL konteksti tiklanmoqda...</h2>
            <p className="text-slate-400 text-sm">Iltimos kuting yoki poygani qayta boshlang.</p>
          </div>
        </div>
      )}

      {/* Top HUD Bar (Responsive Compact for Mobile Landscape) */}
      <div className="pointer-events-none absolute top-2 left-2 right-2 sm:top-4 sm:left-4 sm:right-4 flex items-start justify-between gap-2 sm:gap-4">
        {/* Left: Position/Lap or Mountain Elevation/GAI */}
        {config.mode === 'mountain' ? (
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-4 bg-[#0B0E14]/90 border border-white/10 rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5">
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">Balandlik</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-amber-400 tabular-nums leading-tight">
                {hud.elevationM}m
                <span className="text-xs sm:text-sm text-slate-400 font-normal">/115m</span>
              </div>
            </div>
            <div className="h-6 sm:h-8 w-px bg-white/10" />
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">Cho'qqi</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-emerald-400 tabular-nums leading-tight">
                {hud.climbPercent}%
              </div>
            </div>
            <div className="h-6 sm:h-8 w-px bg-white/10" />
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">GAI Limit</div>
              <div
                className={`font-mono-tech text-sm sm:text-lg font-bold tabular-nums ${
                  hud.speedKmh > (config.speedLimitKmh || 100)
                    ? 'text-rose-400'
                    : hud.speedKmh > 88
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {config.speedLimitKmh || 100} <span className="hidden sm:inline">km/h</span>
              </div>
            </div>
            <div className="hidden md:block h-8 w-px bg-white/10" />
            <div className="hidden md:block">
              <div className="text-[11px] text-slate-400">Yuk / Jarima</div>
              <div className="text-xs font-semibold text-white">
                {config.withCargo ? 'Yuk bor (+$700,000)' : 'Yuksiz (+$500,000)'}
                {finesCount > 0 ? ` · ${finesCount}x jarima` : ''}
              </div>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-4 bg-[#0B0E14]/88 border border-white/10 rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5">
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">O'rin</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-amber-400 tabular-nums leading-tight">
                {hud.position}
                <span className="text-xs sm:text-sm text-slate-400 font-normal">/{hud.totalRacers}</span>
              </div>
            </div>
            <div className="h-6 sm:h-8 w-px bg-white/10" />
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">Aylanish</div>
              <div className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums leading-tight">
                {hud.lap}
                <span className="text-xs sm:text-sm text-slate-400 font-normal">/{hud.totalLaps}</span>
              </div>
            </div>
            <div className="h-6 sm:h-8 w-px bg-white/10" />
            <div>
              <div className="text-[10px] sm:text-[11px] text-slate-400">Vaqt</div>
              <div className="font-mono-tech text-sm sm:text-lg font-semibold text-slate-100 tabular-nums">
                {formatTime(hud.raceTimeMs)}
              </div>
            </div>
          </div>
        )}

        {/* Center Title */}
        <div className="hidden lg:flex flex-col items-center bg-[#0B0E14]/85 border border-white/10 rounded-xl px-4 py-2">
          <span className="text-xs font-medium text-amber-400">{config.title}</span>
          <span className="text-xs text-slate-400">{trackSpec.name}</span>
        </div>

        {/* Right: Quick Action Controls */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 flex-wrap justify-end">
          <button
            onClick={() => {
              const next = !showTouchControls;
              setShowTouchControls(next);
              if (!next) {
                steerAnalogRef.current = 0;
              }
            }}
            className={`flex items-center gap-1 px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showTouchControls
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-[#0B0E14]/90 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
            title="Mobil Rul va Pedallarni yoqish/o'chirish"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Rul</span>
          </button>
          <button
            onClick={() => {
              autoGasRef.current = !autoGasRef.current;
              setAutoGas(autoGasRef.current);
            }}
            className={`px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              autoGas
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-[#0B0E14]/90 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
            title="Avtomatik gazni yoqish/o'chirish (G)"
          >
            <span className="sm:hidden">{autoGas ? 'Avto-Gaz: ON' : 'Avto-Gaz'}</span>
            <span className="hidden sm:inline">Avto-Gaz: {autoGas ? 'Yoqilgan' : "O'chirilgan"}</span>
          </button>
          <button
            onPointerDown={() => {
              rearViewRef.current = true;
              setRearView(true);
            }}
            onPointerUp={() => {
              rearViewRef.current = false;
              setRearView(false);
            }}
            onPointerLeave={() => {
              rearViewRef.current = false;
              setRearView(false);
            }}
            onPointerCancel={() => {
              rearViewRef.current = false;
              setRearView(false);
            }}
            className={`px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              rearView
                ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                : 'bg-[#0B0E14]/90 border-white/10 text-slate-200 hover:bg-white/10'
            }`}
            title="Orqaga qarash (V ni bosib turing)"
          >
            <span className="sm:hidden">Orqa</span>
            <span className="hidden sm:inline">Orqaga Qarash (V)</span>
          </button>
          <button
            onClick={() => {
              const order: Array<'chase' | 'far' | 'hood'> = ['chase', 'far', 'hood'];
              const next = order[(order.indexOf(cameraModeRef.current) + 1) % order.length];
              cameraModeRef.current = next;
              setCameraMode(next);
            }}
            className="flex items-center gap-1 px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-[11px] sm:text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            title="Kamerani almashtirish (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{cameraMode === 'chase' ? 'Chase' : cameraMode === 'far' ? 'Uzoq' : 'Kapot'}</span>
          </button>
          <button
            onClick={requestLandscapeMode}
            className="sm:hidden p-1.5 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            title="To'liq ekran va gorizontal rejim"
          >
            <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
          </button>
          <button
            onClick={() => {
              resetTriggerRef.current = true;
            }}
            className="p-1.5 sm:p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            title="Yo'lga qaytarish (R)"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              racingAudio.setMuted(next);
            }}
            className="p-1.5 sm:p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            title="Ovoz"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            onClick={() => {
              pausedRef.current = !pausedRef.current;
              setPaused(pausedRef.current);
            }}
            className="p-1.5 sm:p-2 rounded-lg bg-[#0B0E14]/90 border border-white/10 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            title="Pauza (Esc)"
          >
            {paused ? <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            onClick={onExitRace}
            className="flex items-center gap-1 px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-[11px] sm:text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Chiqish</span>
          </button>
        </div>
      </div>

      {/* Top-Left Compact Live Standings + Minimap (Desktop / Large Screens) */}
      <div className="pointer-events-none absolute top-24 left-4 hidden lg:flex flex-col gap-3">
        <div className="w-36 h-36 bg-[#0B0E14]/88 border border-white/10 rounded-xl p-1.5">
          <svg viewBox="0 0 130 130" className="w-full h-full">
            {trackSpec.isPointToPoint ? (
              <polyline
                points={minimapPath}
                fill="none"
                stroke="#334155"
                strokeWidth="5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : (
              <polygon
                points={minimapPath}
                fill="none"
                stroke="#334155"
                strokeWidth="5"
                strokeLinejoin="round"
              />
            )}
            {trackSpec.isPointToPoint && (() => {
              const lastPt = trackSpec.controlPoints[trackSpec.controlPoints.length - 1];
              const fx = ((lastPt[0] - minimapBounds.minX) / minimapBounds.span) * 110 + 10;
              const fy = ((lastPt[2] - minimapBounds.minZ) / minimapBounds.span) * 110 + 10;
              return <circle cx={fx} cy={fy} r={4.5} fill="#10B981" />;
            })()}
            {hud.minimapRacers.map((mr, i) => {
              const cx = ((mr.x - minimapBounds.minX) / minimapBounds.span) * 110 + 10;
              const cy = ((mr.z - minimapBounds.minZ) / minimapBounds.span) * 110 + 10;
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={mr.isPlayer ? 4.2 : mr.isPolice ? 3.8 : 2.6}
                  fill={
                    mr.isPlayer
                      ? '#F59E0B'
                      : mr.isPolice
                        ? '#EF4444'
                        : mr.isHuman
                          ? '#38BDF8'
                          : '#CBD5E1'
                  }
                />
              );
            })}
          </svg>
        </div>

        {config.mode !== 'mountain' && (
          <div className="w-44 bg-[#0B0E14]/88 border border-white/10 rounded-xl p-2.5 space-y-1">
            {hud.standingsTop.map((st) => (
              <div
                key={st.id}
                className={`flex items-center justify-between text-xs px-1.5 py-0.5 rounded ${
                  st.isPlayer ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-slate-300'
                }`}
              >
                <span className="truncate">
                  {st.position}. {st.name}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3-2-1-KETDIK Countdown Banner */}
      <div
        className={`pointer-events-none absolute top-16 sm:top-24 left-1/2 -translate-x-1/2 transition-all duration-300 ease-out ${
          hud.countdown >= 0
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-8 scale-90'
        }`}
      >
        <div className="bg-[#0B0E14]/90 border border-amber-500/50 rounded-2xl px-6 py-2.5 sm:px-8 sm:py-4 text-center">
          <div className="font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-amber-400 tabular-nums">
            {hud.countdown > 0 ? hud.countdown : 'KETDIK!'}
          </div>
          {hud.countdown > 0 && (
            <div className="text-[11px] sm:text-xs text-slate-300 mt-0.5 sm:mt-1 whitespace-nowrap">
              {showTouchControls ? 'Tayyorlaning · GAZ tugmasini bosing' : 'Tayyorlaning · W / ↑ bilan gaz bering'}
            </div>
          )}
        </div>
      </div>

      {/* GAI Officer Baton Stop Order Banner */}
      {hud.gaiAlert === 'ordering' && !gaiStop && (
        <div className="pointer-events-none absolute top-16 sm:top-24 left-1/2 -translate-x-1/2 bg-amber-500/95 border-2 border-slate-950 text-slate-950 px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-center max-w-md w-[90%] sm:w-auto">
          <div className="font-display font-bold text-sm sm:text-base">
            GAI TAYOQCHA KO'TARDI — TO'XTANG!
          </div>
          <div className="text-[11px] sm:text-xs font-semibold mt-0.5">
            Tormoz bosing — To'xtasangiz $500,000 to'laysiz · Qochsangiz GAI quvalaydi!
          </div>
        </div>
      )}

      {/* GAI Officer Sprinting to Patrol Car Banner */}
      {hud.gaiAlert === 'boarding' && !gaiStop && (
        <div className="pointer-events-none absolute top-16 sm:top-24 left-1/2 -translate-x-1/2 bg-orange-600/95 border-2 border-amber-300 text-white px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-center max-w-md w-[90%] sm:w-auto">
          <div className="font-display font-bold text-sm sm:text-base">
            GAI PATRUL MASHINASIGA MINMOQDA!
          </div>
          <div className="text-[11px] sm:text-xs text-orange-100 mt-0.5">
            Tezroq qoching! Hozir orqangizdan quvalab chiqadi!
          </div>
        </div>
      )}

      {/* GAI Patrol Car Pursuit Banner */}
      {hud.gaiAlert === 'chasing' && !gaiStop && (
        <div className="pointer-events-none absolute top-16 sm:top-24 left-1/2 -translate-x-1/2 bg-rose-600/95 border-2 border-blue-400 text-white px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-center max-w-md w-[90%] sm:w-auto">
          <div className="font-display font-bold text-sm sm:text-base">
            GAI ORQANGIZDAN QUVALAYAPTI! ({hud.gaiChaseDistM}m)
          </div>
          <div className="text-[11px] sm:text-xs text-rose-100 mt-0.5">
            Gaz + Nitro bilan qoching · Orqani ko'rish uchun Orqa tugmasini bosing!
          </div>
        </div>
      )}

      {/* Escaped GAI Patrol Banner */}
      {hud.gaiAlert === 'escaped' && !gaiStop && (
        <div className="pointer-events-none absolute top-16 sm:top-24 left-1/2 -translate-x-1/2 bg-emerald-600/95 border-2 border-emerald-300 text-white px-4 py-2 sm:px-6 sm:py-3 rounded-2xl text-center max-w-md w-[90%] sm:w-auto">
          <div className="font-display font-bold text-sm sm:text-base">
            GAI DAN QOCHIB QUTULDINGIZ!
          </div>
          <div className="text-[11px] sm:text-xs text-emerald-100 mt-0.5">
            Patrul mashinasi orqada qoldi — cho'qqi sari olg'a!
          </div>
        </div>
      )}

      {/* Wrong Way Alert */}
      {hud.wrongWay && !hud.crashed && hud.gaiAlert === 'none' && (
        <div className="pointer-events-none absolute top-16 sm:top-28 left-1/2 -translate-x-1/2 bg-rose-600/95 text-white px-4 py-1.5 sm:px-5 sm:py-2 rounded-xl font-display font-bold text-xs sm:text-sm whitespace-nowrap">
          Noto'g'ri yo'nalish! Orqaga qayting (R)
        </div>
      )}

      {/* Live Grandstand Cheering Zone Banner */}
      {hud.cheeringZone &&
        hud.countdown < 0 &&
        !hud.wrongWay &&
        !hud.crashed &&
        !hud.stalling &&
        hud.gaiAlert === 'none' && (
          <div className="pointer-events-none absolute top-14 sm:top-20 left-1/2 -translate-x-1/2 bg-[#0B0E14]/90 border border-amber-500/50 text-amber-200 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-xl text-center whitespace-nowrap">
            <div className="font-display font-bold text-[11px] sm:text-xs text-amber-400">
              {hud.cheeringZone} · MUXLISLAR OLQISHLAYAPTI!
            </div>
            <div className="text-[10px] sm:text-[11px] text-emerald-300 font-mono-tech">
              {fanCount.toLocaleString()} ta odam (+${(fanCount * 1000).toLocaleString()} bonus)
            </div>
          </div>
        )}

      {/* Engine Stall & Re-ignition Alert */}
      {hud.stalling && !hud.crashed && !hud.brokenDown && (
        <div className="pointer-events-none absolute top-16 sm:top-28 left-1/2 -translate-x-1/2 bg-amber-500/95 text-slate-950 px-4 py-1.5 sm:px-5 sm:py-2 rounded-xl font-display font-bold text-xs sm:text-sm whitespace-nowrap">
          URILDI! Dvigatel qayta zavod olmoqda...
        </div>
      )}

      {/* Crash / Rollover Alert */}
      {hud.crashed && (
        <div className="pointer-events-none absolute top-16 sm:top-28 left-1/2 -translate-x-1/2 bg-amber-500/95 text-slate-950 px-5 py-1.5 sm:px-6 sm:py-2 rounded-xl font-display font-bold text-sm sm:text-base whitespace-nowrap">
          TO'QNASHUV! Mashina ag'darildi
        </div>
      )}

      {/* Desktop Speedometer & Keyboard Hint (when Touch Wheel is OFF) */}
      {!showTouchControls && (
        <>
          <div className="pointer-events-none absolute bottom-5 right-5 bg-[#0B0E14]/90 border border-white/10 rounded-2xl p-4 w-64">
            <div className="flex items-end justify-between mb-2">
              <div>
                <div className="font-display text-5xl font-bold text-white tabular-nums leading-none">
                  {hud.speedKmh}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">KM / SOAT</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-400">Uzatma</div>
                <div className="font-display text-3xl font-bold text-amber-400 tabular-nums leading-none">
                  {hud.gear}
                </div>
              </div>
            </div>

            <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-2.5">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-sky-300 mb-1">
              <span>Nitro (Space)</span>
              <span className="font-mono-tech">{hud.nitro}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-2.5">
              <div
                className="h-full bg-sky-400 transition-all duration-75"
                style={{ width: `${hud.nitro}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
              <span>Mashina Holati</span>
              <span
                className={`font-mono-tech font-bold ${
                  hud.carHealth > 60
                    ? 'text-emerald-400'
                    : hud.carHealth > 30
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {hud.carHealth}%
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.carHealth > 60
                    ? 'bg-emerald-400'
                    : hud.carHealth > 30
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${hud.carHealth}%` }}
              />
            </div>
          </div>

          <div className="pointer-events-none hidden md:flex items-center gap-3 absolute bottom-5 left-5 bg-[#0B0E14]/85 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-slate-300">
            <span>W / ↑ Gaz</span>
            <span aria-hidden="true">·</span>
            <span>S / ↓ Tormoz</span>
            <span aria-hidden="true">·</span>
            <span>A D Rul</span>
            <span aria-hidden="true">·</span>
            <span>Space Nitro</span>
            <span aria-hidden="true">·</span>
            <span>C Kamera</span>
            <span aria-hidden="true">·</span>
            <span>V Orqa</span>
          </div>
        </>
      )}

      {/* Pro Mobile Landscape Touch Cockpit (Steering Wheel + Center Telemetry + Ergonomic Pedals) */}
      {showTouchControls && (
        <>
          {/* Bottom-Left: Interactive Motorsport Steering Wheel */}
          <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 z-10">
            <ProSteeringWheel
              ledCount={Math.round(hud.rpmRatio * 8)}
              gear={hud.gear}
              onSteerChange={(val) => {
                steerAnalogRef.current = val;
              }}
            />
          </div>

          {/* Bottom-Center: Compact Telemetry Cluster (Never Collides with Wheel or Pedals) */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#0B0E14]/88 border border-white/15 rounded-2xl px-3 py-2 w-44 sm:w-56">
            <div className="flex items-baseline justify-between mb-1.5">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] text-slate-400">KM/H</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-400">G</span>
                <span className="font-display text-lg font-bold text-amber-400 tabular-nums leading-none">
                  {hud.gear}
                </span>
              </div>
            </div>

            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-1.5">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex items-center justify-between text-[9px] text-sky-300 mb-0.5">
                  <span>NITRO</span>
                  <span className="font-mono-tech">{hud.nitro}%</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-sky-400" style={{ width: `${hud.nitro}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[9px] text-slate-300 mb-0.5">
                  <span>HOLAT</span>
                  <span
                    className={`font-mono-tech font-bold ${
                      hud.carHealth > 60
                        ? 'text-emerald-400'
                        : hud.carHealth > 30
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {hud.carHealth}%
                  </span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      hud.carHealth > 60
                        ? 'bg-emerald-400'
                        : hud.carHealth > 30
                          ? 'bg-amber-400'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${hud.carHealth}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-Right: Pro Ergonomic Motorsport Pedals (Nitro + Brake + Gas) */}
          <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 z-10 flex items-end gap-2 sm:gap-2.5">
            {/* Nitro Trigger Button */}
            <button
              {...bindPedalPointer('nitro', 'nitro')}
              className={`race-touch-surface w-14 h-16 sm:w-16 sm:h-18 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform ${
                pedalActive.nitro
                  ? 'scale-95 bg-sky-500 border-sky-200 text-slate-950'
                  : 'bg-[#0E1826]/90 border-sky-400/50 text-sky-300'
              }`}
              aria-label="Nitro"
            >
              <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="font-display text-[10px] sm:text-xs font-bold tracking-wide">NITRO</span>
              <span className="font-mono-tech text-[9px] opacity-85">{hud.nitro}%</span>
            </button>

            {/* Brake / Reverse Metallic Pedal */}
            <button
              {...bindPedalPointer('down', 'brake')}
              className={`race-touch-surface relative w-16 h-20 sm:w-20 sm:h-24 rounded-xl border-2 flex flex-col items-center justify-between py-2 px-1.5 transition-transform ${
                pedalActive.brake
                  ? 'scale-95 translate-y-0.5 bg-rose-600 border-rose-200 text-white'
                  : 'bg-gradient-to-b from-[#1F2533]/92 to-[#10141D]/95 border-rose-400/50 text-rose-200'
              }`}
              aria-label="Tormoz"
            >
              <div className="w-full space-y-1 opacity-45">
                <div className="h-1 rounded-full bg-current" />
                <div className="h-1 rounded-full bg-current" />
                <div className="h-1 rounded-full bg-current" />
              </div>
              <span className="font-display text-[11px] sm:text-xs font-bold tracking-wider">TORMOZ</span>
            </button>

            {/* Accelerator / Gas Tall Metallic Pedal */}
            <button
              {...bindPedalPointer('up', 'gas')}
              className={`race-touch-surface relative w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 flex flex-col items-center justify-between py-2.5 px-1.5 transition-transform ${
                pedalActive.gas
                  ? 'scale-95 translate-y-0.5 bg-emerald-500 border-emerald-200 text-slate-950'
                  : 'bg-gradient-to-b from-[#1A2923]/92 to-[#0E1614]/95 border-emerald-400/60 text-emerald-200'
              }`}
              aria-label="Gaz"
            >
              <div className="w-full space-y-1.5 opacity-45">
                <div className="h-1 rounded-full bg-current" />
                <div className="h-1 rounded-full bg-current" />
                <div className="h-1 rounded-full bg-current" />
                <div className="h-1 rounded-full bg-current" />
              </div>
              <span className="font-display text-xs sm:text-sm font-bold tracking-wider">GAZ</span>
            </button>
          </div>
        </>
      )}

      {/* Mobile Portrait -> Horizontal / Landscape Prompt Overlay */}
      {isPortraitMobile && !portraitDismissed && (
        <div className="absolute inset-0 z-30 bg-[#07090E]/96 flex items-center justify-center p-6 text-center">
          <div className="bg-[#121620] border border-amber-500/40 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <RotateCw className="w-7 h-7 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Telefonni Gorizontal Aylantiring
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Pro rul va pedallar bilan qulay haydash uchun ekraningizni gorizontal (yonbosh) holatda oching.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                onClick={requestLandscapeMode}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
              >
                Gorizontal (Landshaft) Qilish
              </button>
              <button
                onClick={() => setPortraitDismissed(true)}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                Baribir Davom Etish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAI Speed Trap / Patrol Stop Modal */}
      {gaiStop && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20">
          <div className="bg-[#121620] border-2 border-rose-500/70 rounded-2xl p-6 w-full max-w-md text-center space-y-4">
            <div className="inline-flex items-center justify-center px-3 py-1 rounded bg-rose-600/25 border border-rose-500/50 text-rose-300 text-xs font-bold tracking-wide">
              {gaiStop.wasChased ? 'GAI PATRULI · QUVIB TO\'XTATDI' : 'GAI INSPEKTORI · MASHINA TO\'XTADI'}
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              {gaiStop.wasChased
                ? "GAI moshinada quvib yetib to'xtatdi!"
                : "GAI tayoqchasi buyrug'i bilan to'xtadingiz"}
            </h3>
            <p className="text-sm text-slate-300">
              {gaiStop.wasChased
                ? "GAI buyrug'iga bo'ysunmasdan qochganingiz uchun patrul mashinasi sizni quvib to'xtatdi."
                : "Yo'l chetidagi GAI inspektori uzun tayoqchasi bilan to'xtatdi va tekshiruvdan so'ng to'lov qilindi."}
            </p>
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/30">
              <div className="text-xs text-slate-400">To'langan Pul (Jarima)</div>
              <div className="font-mono-tech text-2xl font-bold text-rose-400 tabular-nums mt-0.5">
                -${gaiStop.fineAmount.toLocaleString()} (500 ming so'm)
              </div>
            </div>
            <button
              onClick={resumeFromGaiStop}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
            >
              500 ming To'landi — Yo'lni Davom Ettirish (Space)
            </button>
          </div>
        </div>
      )}

      {/* Hard Crash Breakdown Modal */}
      {carBrokenModal && !gaiStop && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20">
          <div className="bg-[#121620] border-2 border-rose-500/70 rounded-2xl p-6 w-full max-w-md text-center space-y-4">
            <div className="inline-flex items-center justify-center px-3 py-1 rounded bg-rose-600/25 border border-rose-500/50 text-rose-300 text-xs font-bold tracking-wide">
              QATTIQ AVARIYA · MASHINA BUZILDI
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              Mashinangiz buzilib qoldi!
            </h3>
            <p className="text-sm text-slate-300">
              Qattiq urilish natijasida dvigatel ishdan chiqdi. Mashinani ta&apos;mirlab qayta zavod oldirishingiz mumkin.
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                onClick={() => {
                  repairTriggerRef.current = true;
                  setCarBrokenModal(false);
                }}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
              >
                Ta&apos;mirlab Zavod Oldirish
              </button>
              <button
                onClick={onExitRace}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors cursor-pointer"
              >
                Garajga qaytish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && !gaiStop && !carBrokenModal && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#121620] border border-white/15 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">Poyga Pauzada</h3>
            <p className="text-sm text-slate-400">{config.title}</p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                onClick={() => {
                  pausedRef.current = false;
                  setPaused(false);
                }}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors cursor-pointer"
              >
                Davom etish
              </button>
              <button
                onClick={onExitRace}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors cursor-pointer"
              >
                Garajga qaytish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
