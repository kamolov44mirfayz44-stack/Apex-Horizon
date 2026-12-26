import * as THREE from 'three';
import { TrackSpec } from '../types/game.ts';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3; // horizontal right-hand vector
  t: number; // 0..1
}

export interface GaiCheckpoint {
  sampleIdx: number;
  officerGroup: THREE.Group;
  armPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  patrolCarGroup: THREE.Group;
  driverInCarGroup: THREE.Group;
  patrolWheels: THREE.Mesh[];
  officerStartPos: THREE.Vector3;
  officerDoorPos: THREE.Vector3;
  homePos: THREE.Vector3;
  homeYaw: number;
}

export interface StandZoneInfo {
  x: number;
  y: number;
  z: number;
  name: string;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
  roadWidth: number;
  gaiRedLightMat?: THREE.MeshStandardMaterial;
  gaiBlueLightMat?: THREE.MeshStandardMaterial;
  gaiCheckpoints: GaiCheckpoint[];
  standZones: StandZoneInfo[];
  updateCrowd: (timeSec: number, playerX: number, playerZ: number) => string | null;
  dispose: () => void;
}

function createAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base dark asphalt
  ctx.fillStyle = '#262930';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Rubber racing groove (slightly darker dual bands)
  ctx.fillStyle = 'rgba(12,13,16,0.28)';
  ctx.fillRect(95, 0, 110, 512);
  ctx.fillRect(307, 0, 110, 512);

  // Crisp white edge lines
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(18, 0, 10, 512);
  ctx.fillRect(484, 0, 10, 512);

  // Dashed center line
  ctx.fillStyle = '#F59E0B';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(252, y, 8, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createKerbTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripes = 4;
  const h = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#F8FAFC';
    ctx.fillRect(0, i * h, 128, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCheckeredTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = 256 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTerrainTexture(env: TrackSpec['environment'], maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseColor =
    env === 'desert'
      ? '#C28E52'
      : env === 'canyon'
        ? '#8D5236'
        : env === 'alpine'
          ? '#64748B'
          : env === 'night_city'
            ? '#131722'
            : '#3A5A28';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 10000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildTrackScene(
  spec: TrackSpec,
  maxAniso: number,
  isSoftwareGl: boolean,
  fanCount = 100
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const isOpenTrack = Boolean(spec.isPointToPoint);
  const points = spec.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(points, !isOpenTrack, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const SAMPLE_COUNT = 600;
  const samples: TrackSample[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = isOpenTrack ? i / (SAMPLE_COUNT - 1) : i / SAMPLE_COUNT;
    const position = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();
    samples.push({ position, tangent, normal, t });
  }

  // Build Road Ribbon + Kerbs + Guardrails BufferGeometries
  const halfW = spec.roadWidth / 2;
  const kerbW = 1.45;
  const railOffset = halfW + kerbW + 0.65;

  const roadPos: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const kerbPos: number[] = [];
  const kerbUv: number[] = [];
  const kerbIdx: number[] = [];

  const railPos: number[] = [];
  const railIdx: number[] = [];

  const maxSeg = isOpenTrack ? SAMPLE_COUNT - 1 : SAMPLE_COUNT;
  const segLen = totalLength / maxSeg;

  for (let i = 0; i <= maxSeg; i++) {
    const s = samples[i % SAMPLE_COUNT];
    const vCoord = (i * segLen) / 14;

    // Road left & right vertices (slightly raised y + 0.04 over terrain)
    const lx = s.position.x - s.normal.x * halfW;
    const ly = s.position.y + 0.06;
    const lz = s.position.z - s.normal.z * halfW;

    const rx = s.position.x + s.normal.x * halfW;
    const ry = s.position.y + 0.06;
    const rz = s.position.z + s.normal.z * halfW;

    roadPos.push(lx, ly, lz, rx, ry, rz);
    roadUv.push(0, vCoord, 1, vCoord);

    // Left Kerb (2 verts) + Right Kerb (2 verts)
    const klOutX = s.position.x - s.normal.x * (halfW + kerbW);
    const klOutZ = s.position.z - s.normal.z * (halfW + kerbW);
    const krOutX = s.position.x + s.normal.x * (halfW + kerbW);
    const krOutZ = s.position.z + s.normal.z * (halfW + kerbW);

    kerbPos.push(
      klOutX, ly + 0.02, klOutZ,
      lx, ly + 0.01, lz,
      rx, ry + 0.01, rz,
      krOutX, ry + 0.02, krOutZ
    );
    const kv = (i * segLen) / 4;
    kerbUv.push(0, kv, 1, kv, 0, kv, 1, kv);

    // Guardrail walls (left bottom/top, right bottom/top)
    const rlX = s.position.x - s.normal.x * railOffset;
    const rlZ = s.position.z - s.normal.z * railOffset;
    const rrX = s.position.x + s.normal.x * railOffset;
    const rrZ = s.position.z + s.normal.z * railOffset;
    railPos.push(
      rlX, ly - 0.1, rlZ,
      rlX, ly + 0.85, rlZ,
      rrX, ry - 0.1, rrZ,
      rrX, ry + 0.85, rrZ
    );

    if (i < maxSeg) {
      const rBase = i * 2;
      roadIdx.push(rBase, rBase + 1, rBase + 2, rBase + 1, rBase + 3, rBase + 2);

      const kBase = i * 4;
      // Left kerb quad
      kerbIdx.push(kBase, kBase + 1, kBase + 4, kBase + 1, kBase + 5, kBase + 4);
      // Right kerb quad
      kerbIdx.push(kBase + 2, kBase + 3, kBase + 6, kBase + 3, kBase + 7, kBase + 6);

      const wBase = i * 4;
      // Left barrier (facing inward)
      railIdx.push(wBase, wBase + 4, wBase + 1, wBase + 1, wBase + 4, wBase + 5);
      // Right barrier (facing inward)
      railIdx.push(wBase + 2, wBase + 3, wBase + 6, wBase + 3, wBase + 7, wBase + 6);
    }
  }

  // Road Mesh
  const roadGeo = trackRes(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const asphaltTex = trackRes(createAsphaltTexture(maxAniso));
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Kerbs Mesh
  const kerbGeo = trackRes(new THREE.BufferGeometry());
  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
  kerbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbUv, 2));
  kerbGeo.setIndex(kerbIdx);
  kerbGeo.computeVertexNormals();
  const kerbTex = trackRes(createKerbTexture(maxAniso));
  const kerbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.receiveShadow = true;
  group.add(kerbMesh);

  // Guardrail Barriers Mesh
  const railGeo = trackRes(new THREE.BufferGeometry());
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: spec.isNight ? 0x334155 : 0x94a3b8,
      metalness: 0.68,
      roughness: 0.36,
      side: THREE.DoubleSide,
    })
  );
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.castShadow = false;
  railMesh.receiveShadow = !isSoftwareGl;
  group.add(railMesh);

  // Expansive Ground Terrain Plane
  const groundTex = trackRes(createTerrainTexture(spec.environment, maxAniso));
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  const ground = new THREE.Mesh(trackRes(new THREE.PlaneGeometry(2400, 2400)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(160, -0.35, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // Start/Finish Gantry & Checkered Line
  const startSample = samples[0];
  const gantry = new THREE.Group();
  gantry.position.copy(startSample.position);
  gantry.lookAt(startSample.position.clone().add(startSample.tangent));

  const checkMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: trackRes(createCheckeredTexture(maxAniso)),
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const startStrip = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(spec.roadWidth, 4.2)),
    checkMat
  );
  startStrip.rotation.x = -Math.PI / 2;
  startStrip.position.y = 0.09;
  gantry.add(startStrip);

  const pillarMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
  );
  const bannerMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    })
  );
  const pGeo = trackRes(new THREE.BoxGeometry(0.9, 8.2, 0.9));
  const leftPillar = new THREE.Mesh(pGeo, pillarMat);
  leftPillar.position.set(-halfW - 1.2, 4.1, 0);
  const rightPillar = new THREE.Mesh(pGeo, pillarMat);
  rightPillar.position.set(halfW + 1.2, 4.1, 0);
  const crossBar = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(spec.roadWidth + 3.4, 1.8, 1.1)),
    bannerMat
  );
  crossBar.position.set(0, 7.8, 0);
  gantry.add(leftPillar, rightPillar, crossBar);

  // F1-style 5 Starting Light Pods on Start/Finish Gantry
  const podHousing = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(6.8, 0.9, 1.35)),
    pillarMat
  );
  podHousing.position.set(0, 6.45, 0);
  gantry.add(podHousing);
  const startBulbMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
  );
  const startBulbGeo = trackRes(new THREE.SphereGeometry(0.26, 10, 10));
  for (let l = -2; l <= 2; l++) {
    const bulb = new THREE.Mesh(startBulbGeo, startBulbMat);
    bulb.position.set(l * 1.3, 6.45, 0.65);
    gantry.add(bulb);
  }
  group.add(gantry);

  // Mid-track Grand Prix Sector Arches (for authentic race-day feel across zones)
  const sectorArchMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: spec.isNight ? 0x38bdf8 : 0xef4444,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    })
  );
  for (const frac of [0.25, 0.5, 0.75]) {
    const idx = Math.floor(frac * (SAMPLE_COUNT - 1));
    const s = samples[idx];
    const arch = new THREE.Group();
    arch.position.copy(s.position);
    arch.lookAt(s.position.clone().add(s.tangent));
    const pL = new THREE.Mesh(pGeo, pillarMat);
    pL.position.set(-halfW - 1.2, 4.1, 0);
    const pR = new THREE.Mesh(pGeo, pillarMat);
    pR.position.set(halfW + 1.2, 4.1, 0);
    const bar = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(spec.roadWidth + 3.2, 1.25, 0.9)),
      sectorArchMat
    );
    bar.position.set(0, 7.6, 0);
    arch.add(pL, pR, bar);
    group.add(arch);
  }

  // Helper: Check if a world XZ footprint stays safely clear of ALL track segments
  const isFootprintClearOfRoad = (cx: number, cz: number, minDist: number): boolean => {
    const minDistSq = minDist * minDist;
    for (let k = 0; k < SAMPLE_COUNT; k += 4) {
      const sp = samples[k].position;
      const dx = cx - sp.x;
      const dz = cz - sp.z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    return true;
  };

  // Multi-Zone Big Grandstands ("katta joylar") with Cheering 3D Spectators in ALL Track Zones
  const ZONE_NAMES = [
    'Start-Finish Bosh Tribunasi',
    '1-Sektor Katta Tribuna',
    'Tezkor Burilish VIP Zonasi',
    'Shimoliy Stadion Sektori',
    'Markaziy Arena Tribunasi',
    'Janubiy Fan-Klub Zonasi',
    'Oxirgi Burilish Tribunasi',
    'Marra Oldi Mega-Tribuna',
  ];
  const ZONE_FRACTIONS = [0.03, 0.14, 0.27, 0.40, 0.53, 0.66, 0.79, 0.91];
  const standZones: StandZoneInfo[] = [];

  const standConcreteMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.15 })
  );
  const standDeckMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.3 })
  );
  const standRoofMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
  );
  const standFasciaMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: spec.isNight ? 0.9 : 0.35,
      roughness: 0.3,
    })
  );
  const standRailMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
  );
  const tierGeo = trackRes(new THREE.BoxGeometry(46, 1.5, 2.5));
  const backWallGeo = trackRes(new THREE.BoxGeometry(47, 7.6, 1.1));
  const roofGeo = trackRes(new THREE.BoxGeometry(48, 0.55, 13.5));
  const fasciaGeo = trackRes(new THREE.BoxGeometry(47.2, 1.15, 0.4));
  const frontRailGeo = trackRes(new THREE.BoxGeometry(46.2, 0.95, 0.3));
  const roofPillarGeo = trackRes(new THREE.BoxGeometry(0.65, 9.6, 0.65));

  interface PlacedStand {
    group: THREE.Group;
    worldPos: THREE.Vector3;
    yaw: number;
    zoneIdx: number;
  }
  const placedStands: PlacedStand[] = [];

  for (let zi = 0; zi < ZONE_FRACTIONS.length; zi++) {
    const sampleIdx = Math.floor(ZONE_FRACTIONS[zi] * (SAMPLE_COUNT - 1));
    const s = samples[sampleIdx];
    const preferredSide = zi % 2 === 0 ? -1 : 1;
    const offsetDist = halfW + 14.5;

    let chosenSide = preferredSide;
    let sx = s.position.x + s.normal.x * chosenSide * offsetDist;
    let sz = s.position.z + s.normal.z * chosenSide * offsetDist;
    if (!isFootprintClearOfRoad(sx, sz, halfW + 9.2)) {
      chosenSide = -preferredSide;
      sx = s.position.x + s.normal.x * chosenSide * offsetDist;
      sz = s.position.z + s.normal.z * chosenSide * offsetDist;
    }

    const sy = s.position.y;
    const standGroup = new THREE.Group();
    standGroup.position.set(sx, sy, sz);
    // lookAt aims local +Z directly toward the road centerline!
    standGroup.lookAt(s.position.x, sy, s.position.z);

    // 4 Stepped Giant Bleacher Tiers rising away from the road
    for (let t = 0; t < 4; t++) {
      const tierMesh = new THREE.Mesh(tierGeo, t % 2 === 0 ? standConcreteMat : standDeckMat);
      tierMesh.position.set(0, 0.75 + t * 1.45, 3.6 - t * 2.4);
      standGroup.add(tierMesh);
    }

    const backWall = new THREE.Mesh(backWallGeo, standConcreteMat);
    backWall.position.set(0, 3.8, -5.2);
    const frontRail = new THREE.Mesh(frontRailGeo, standRailMat);
    frontRail.position.set(0, 1.75, 4.9);
    const roof = new THREE.Mesh(roofGeo, standRoofMat);
    roof.position.set(0, 9.5, -0.4);
    roof.rotation.x = 0.14;
    const fascia = new THREE.Mesh(fasciaGeo, standFasciaMat);
    fascia.position.set(0, 8.75, 6.2);

    const pLeft = new THREE.Mesh(roofPillarGeo, pillarMat);
    pLeft.position.set(-22.8, 4.8, -4.6);
    const pRight = new THREE.Mesh(roofPillarGeo, pillarMat);
    pRight.position.set(22.8, 4.8, -4.6);

    standGroup.add(backWall, frontRail, roof, fascia, pLeft, pRight);
    group.add(standGroup);
    standGroup.updateMatrixWorld(true);

    const standYaw = Math.atan2(s.position.x - sx, s.position.z - sz);
    placedStands.push({
      group: standGroup,
      worldPos: new THREE.Vector3(sx, sy, sz),
      yaw: standYaw,
      zoneIdx: zi,
    });
    standZones.push({
      x: s.position.x,
      y: s.position.y,
      z: s.position.z,
      name: ZONE_NAMES[zi],
    });
  }

  // Animated 3D Cheering Crowd across ALL Grandstands (scales visually with fanCount)
  const maxCrowdCap = isSoftwareGl ? 240 : 560;
  const visualCrowdCount = placedStands.length > 0
    ? Math.min(maxCrowdCap, Math.max(80, Math.round(72 + Math.sqrt(Math.max(0, fanCount)) * 11)))
    : 0;

  const specBaseX = new Float32Array(visualCrowdCount);
  const specBaseY = new Float32Array(visualCrowdCount);
  const specBaseZ = new Float32Array(visualCrowdCount);
  const specYaw = new Float32Array(visualCrowdCount);
  const specPhase = new Float32Array(visualCrowdCount);
  const specStandIdx = new Uint8Array(visualCrowdCount);
  const specHasFlag = new Uint8Array(visualCrowdCount);

  const specBodyGeo = trackRes(new THREE.BoxGeometry(0.46, 0.62, 0.26));
  const specHeadGeo = trackRes(new THREE.SphereGeometry(0.16, 6, 6));
  const specArmGeo = trackRes(new THREE.BoxGeometry(0.13, 0.46, 0.13));
  const specFlagGeo = trackRes(new THREE.BoxGeometry(0.55, 0.36, 0.04));

  const specBodyMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }));
  const specHeadMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 }));
  const specArmMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }));
  const specFlagMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x334155, emissiveIntensity: 0.35, roughness: 0.4 })
  );

  const specBodies = new THREE.InstancedMesh(specBodyGeo, specBodyMat, Math.max(1, visualCrowdCount));
  const specHeads = new THREE.InstancedMesh(specHeadGeo, specHeadMat, Math.max(1, visualCrowdCount));
  const specLeftArms = new THREE.InstancedMesh(specArmGeo, specArmMat, Math.max(1, visualCrowdCount));
  const specRightArms = new THREE.InstancedMesh(specArmGeo, specArmMat, Math.max(1, visualCrowdCount));
  const specFlags = new THREE.InstancedMesh(specFlagGeo, specFlagMat, Math.max(1, visualCrowdCount));

  const FAN_SHIRT_COLORS = [
    0xf59e0b, 0xef4444, 0x38bdf8, 0x10b981, 0xf8fafc, 0xfacc15, 0xa855f7, 0xf97316,
  ];
  const crowdTempVec = new THREE.Vector3();
  const crowdColor = new THREE.Color();

  for (let i = 0; i < visualCrowdCount; i++) {
    const stand = placedStands[i % placedStands.length];
    const localSlot = Math.floor(i / placedStands.length);
    const tier = localSlot % 4;
    const colIdx = Math.floor(localSlot / 4);
    const colsPerTier = Math.max(1, Math.ceil(visualCrowdCount / (placedStands.length * 4)));
    const u = colsPerTier > 1 ? colIdx / (colsPerTier - 1) : 0.5;
    const jitterX = ((i * 37) % 100) / 100 - 0.5;
    const localX = (u - 0.5) * 41 + jitterX * 0.85;
    const localY = 1.5 + tier * 1.45 + 0.35;
    const localZ = 3.6 - tier * 2.4 + 0.35;

    crowdTempVec.set(localX, localY, localZ).applyMatrix4(stand.group.matrixWorld);
    specBaseX[i] = crowdTempVec.x;
    specBaseY[i] = crowdTempVec.y;
    specBaseZ[i] = crowdTempVec.z;
    specYaw[i] = stand.yaw;
    specPhase[i] = (i * 1.73) % (Math.PI * 2);
    specStandIdx[i] = stand.zoneIdx;
    specHasFlag[i] = i % 3 === 0 ? 1 : 0;

    crowdColor.setHex(FAN_SHIRT_COLORS[i % FAN_SHIRT_COLORS.length]);
    specBodies.setColorAt(i, crowdColor);
    specLeftArms.setColorAt(i, crowdColor);
    specRightArms.setColorAt(i, crowdColor);
    crowdColor.setHex(FAN_SHIRT_COLORS[(i + 2) % FAN_SHIRT_COLORS.length]);
    specFlags.setColorAt(i, crowdColor);
  }
  if (specBodies.instanceColor) specBodies.instanceColor.needsUpdate = true;
  if (specLeftArms.instanceColor) specLeftArms.instanceColor.needsUpdate = true;
  if (specRightArms.instanceColor) specRightArms.instanceColor.needsUpdate = true;
  if (specFlags.instanceColor) specFlags.instanceColor.needsUpdate = true;

  specBodies.frustumCulled = false;
  specHeads.frustumCulled = false;
  specLeftArms.frustumCulled = false;
  specRightArms.frustumCulled = false;
  specFlags.frustumCulled = false;

  if (visualCrowdCount > 0) {
    group.add(specBodies, specHeads, specLeftArms, specRightArms, specFlags);
  }

  const crowdDummy = new THREE.Object3D();
  const standNear = new Uint8Array(placedStands.length);
  const standExcited = new Uint8Array(placedStands.length);
  const standWasNear = new Uint8Array(placedStands.length);
  let crowdInitialized = false;

  const updateCrowd = (timeSec: number, playerX: number, playerZ: number): string | null => {
    if (visualCrowdCount === 0) return null;

    let activeZoneName: string | null = null;
    let bestDistSq = 95 * 95;
    let anyStandDirty = !crowdInitialized;

    for (let sIdx = 0; sIdx < placedStands.length; sIdx++) {
      const sp = placedStands[sIdx].worldPos;
      const dx = playerX - sp.x;
      const dz = playerZ - sp.z;
      const dSq = dx * dx + dz * dz;
      const isNear = dSq < 175 * 175 ? 1 : 0;
      const excited = dSq < 105 * 105 ? 1 : 0;
      standNear[sIdx] = isNear;
      standExcited[sIdx] = excited;
      if (isNear || standWasNear[sIdx]) {
        anyStandDirty = true;
      }
      if (excited && dSq < bestDistSq) {
        bestDistSq = dSq;
        activeZoneName = standZones[sIdx].name;
      }
    }

    if (!anyStandDirty) {
      return activeZoneName;
    }

    for (let i = 0; i < visualCrowdCount; i++) {
      const sIdx = specStandIdx[i];
      if (crowdInitialized && !standNear[sIdx] && !standWasNear[sIdx]) {
        continue;
      }

      const isHot = standExcited[sIdx] === 1;
      const isNear = standNear[sIdx] === 1;
      const phase = specPhase[i];
      const jumpFreq = isHot ? 9.5 : 3.2;
      const jumpAmp = isHot ? 0.52 : isNear ? 0.14 : 0;
      const bounce = jumpAmp > 0 ? Math.abs(Math.sin(timeSec * jumpFreq + phase)) * jumpAmp : 0;
      const wave = isNear ? Math.sin(timeSec * (isHot ? 12.5 : 4.2) + phase) : 0;

      const bx = specBaseX[i];
      const by = specBaseY[i] + bounce;
      const bz = specBaseZ[i];
      const yaw = specYaw[i];

      // Body
      crowdDummy.position.set(bx, by + 0.31, bz);
      crowdDummy.rotation.set(0, yaw, 0);
      crowdDummy.scale.set(1, 1, 1);
      crowdDummy.updateMatrix();
      specBodies.setMatrixAt(i, crowdDummy.matrix);

      // Head
      crowdDummy.position.set(bx, by + 0.8, bz);
      crowdDummy.rotation.set(0, yaw, 0);
      crowdDummy.updateMatrix();
      specHeads.setMatrixAt(i, crowdDummy.matrix);

      // Raised Cheering Left & Right Arms
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const armSpread = 0.28;
      crowdDummy.position.set(
        bx - cosY * armSpread,
        by + 0.72 + Math.max(0, wave * 0.14),
        bz + sinY * armSpread
      );
      crowdDummy.rotation.set(0, yaw, 0.38 + wave * (isHot ? 0.55 : 0.22));
      crowdDummy.updateMatrix();
      specLeftArms.setMatrixAt(i, crowdDummy.matrix);

      crowdDummy.position.set(
        bx + cosY * armSpread,
        by + 0.72 + Math.max(0, -wave * 0.14),
        bz - sinY * armSpread
      );
      crowdDummy.rotation.set(0, yaw, -0.38 - wave * (isHot ? 0.55 : 0.22));
      crowdDummy.updateMatrix();
      specRightArms.setMatrixAt(i, crowdDummy.matrix);

      // Waving Team Flag for cheering supporters
      if (specHasFlag[i]) {
        crowdDummy.position.set(
          bx + cosY * 0.36,
          by + 1.15 + Math.abs(wave) * 0.16,
          bz - sinY * 0.36
        );
        crowdDummy.rotation.set(0, yaw + wave * 0.4, wave * 0.35);
        crowdDummy.scale.set(1, 1, 1);
      } else {
        crowdDummy.position.set(0, -500, 0);
        crowdDummy.scale.set(0.01, 0.01, 0.01);
      }
      crowdDummy.updateMatrix();
      specFlags.setMatrixAt(i, crowdDummy.matrix);
    }

    for (let sIdx = 0; sIdx < placedStands.length; sIdx++) {
      standWasNear[sIdx] = standNear[sIdx];
    }
    crowdInitialized = true;

    specBodies.instanceMatrix.needsUpdate = true;
    specHeads.instanceMatrix.needsUpdate = true;
    specLeftArms.instanceMatrix.needsUpdate = true;
    specRightArms.instanceMatrix.needsUpdate = true;
    specFlags.instanceMatrix.needsUpdate = true;

    return activeZoneName;
  };
  updateCrowd(0, 0, 0);

  // Instanced Scenery & Trackside Floodlights
  const propCount = 120;
  const dummy = new THREE.Object3D();

  if (spec.environment === 'night_city') {
    const bGeo = trackRes(new THREE.BoxGeometry(1, 1, 1));
    const bMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    const buildings = new THREE.InstancedMesh(bGeo, bMat, propCount);
    const col = new THREE.Color();
    for (let i = 0; i < propCount; i++) {
      const s = samples[Math.floor((i / propCount) * SAMPLE_COUNT)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = halfW + 18 + (i % 5) * 14;
      const h = 18 + ((i * 37) % 48);
      dummy.position.set(
        s.position.x + s.normal.x * side * dist,
        h / 2 - 0.5,
        s.position.z + s.normal.z * side * dist
      );
      dummy.scale.set(10 + (i % 7) * 2, h, 10 + (i % 5) * 2);
      dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.58 + (i % 3) * 0.04, 0.35, 0.18 + (i % 4) * 0.04);
      buildings.setColorAt(i, col);
    }
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    buildings.computeBoundingSphere();
    group.add(buildings);
  } else if (spec.environment === 'desert' || spec.environment === 'canyon') {
    const rockGeo = trackRes(new THREE.DodecahedronGeometry(1, 1));
    const rockMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: spec.environment === 'canyon' ? 0x9a3412 : 0xb45309,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, propCount);
    for (let i = 0; i < propCount; i++) {
      const s = samples[Math.floor((i / propCount) * SAMPLE_COUNT)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = halfW + 14 + (i % 7) * 12;
      const sc = 3.5 + (i % 6) * 2.4;
      dummy.position.set(
        s.position.x + s.normal.x * side * dist,
        sc * 0.45,
        s.position.z + s.normal.z * side * dist
      );
      dummy.scale.set(sc * 1.4, sc * (spec.environment === 'canyon' ? 2.1 : 0.9), sc);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    group.add(rocks);
  } else {
    // Trees (Pine / Cypress InstancedMesh)
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6));
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 }));
    const foliageGeo = trackRes(new THREE.ConeGeometry(2.6, 8.2, 7));
    const foliageMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: spec.environment === 'alpine' ? 0x1e463a : 0x166534,
        roughness: 0.85,
      })
    );
    const isPathClear = (px: number, pz: number, minDist: number): boolean => {
      const minDistSq = minDist * minDist;
      for (let k = 0; k < SAMPLE_COUNT; k += 5) {
        const sp = samples[k].position;
        const dx = px - sp.x;
        const dz = pz - sp.z;
        if (dx * dx + dz * dz < minDistSq) return false;
      }
      return true;
    };

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
    const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, propCount);
    const col = new THREE.Color();
    for (let i = 0; i < propCount; i++) {
      const s = samples[Math.floor((i / propCount) * SAMPLE_COUNT)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = halfW + 10 + (i % 8) * 7.5;
      const sc = 0.85 + (i % 5) * 0.22;
      const bx = s.position.x + s.normal.x * side * dist;
      const by = s.position.y;
      const bz = s.position.z + s.normal.z * side * dist;

      if (isOpenTrack && !isPathClear(bx, bz, halfW + 8)) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0.01);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        foliage.setMatrixAt(i, dummy.matrix);
        col.setHSL(0.36, 0.55, 0.25);
        foliage.setColorAt(i, col);
        continue;
      }

      dummy.position.set(bx, by + 1.4 * sc, bz);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, i * 0.5, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, by + 5.4 * sc, bz);
      dummy.updateMatrix();
      foliage.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.36 + (i % 4) * 0.02, 0.55, 0.24 + (i % 3) * 0.05);
      foliage.setColorAt(i, col);
    }
    trunks.instanceMatrix.needsUpdate = true;
    foliage.instanceMatrix.needsUpdate = true;
    if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    foliage.computeBoundingSphere();
    group.add(trunks, foliage);
  }

  let gaiRedLightMat: THREE.MeshStandardMaterial | undefined;
  let gaiBlueLightMat: THREE.MeshStandardMaterial | undefined;
  const gaiCheckpoints: GaiCheckpoint[] = [];

  // Point-to-Point Mountain Climb: Sleek Viaduct Piers, Clear Scenic Peaks, Summit Cargo Depot & GAI Police Posts
  if (isOpenTrack) {
    // 1. Sleek highway viaduct support columns strictly under the elevated asphalt deck
    const pierCount = 75;
    const pierGeo = trackRes(new THREE.CylinderGeometry(1.8, 2.4, 1, 8));
    const pierMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.85,
        metalness: 0.15,
      })
    );
    const piers = new THREE.InstancedMesh(pierGeo, pierMat, pierCount);
    for (let i = 0; i < pierCount; i++) {
      const s = samples[Math.floor((i / (pierCount - 1)) * (SAMPLE_COUNT - 1))];
      const topY = s.position.y - 0.55;
      if (topY <= 0.6) {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.01, 0.01, 0.01);
        dummy.updateMatrix();
        piers.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const h = topY + 0.5;
      dummy.position.set(s.position.x, h / 2 - 0.5, s.position.z);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      piers.setMatrixAt(i, dummy.matrix);
    }
    piers.instanceMatrix.needsUpdate = true;
    piers.computeBoundingSphere();
    group.add(piers);

    // 1b. Towering scenic mountain peaks verified clear of ALL road samples
    const peakCount = 34;
    const peakGeo = trackRes(new THREE.ConeGeometry(34, 150, 7));
    const peakMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    for (let i = 0; i < peakCount; i++) {
      const s = samples[Math.floor(((i + 1) / (peakCount + 2)) * (SAMPLE_COUNT - 1))];
      const side = i % 2 === 0 ? 1 : -1;
      const offsetDist = halfW + 78 + (i % 4) * 24;
      const sc = 0.75 + (i % 4) * 0.2;
      const px = s.position.x + s.normal.x * side * offsetDist;
      const pz = s.position.z + s.normal.z * side * offsetDist;
      const minClearance = halfW + 34 * sc + 16;
      const minClearSq = minClearance * minClearance;
      let clear = true;
      for (let k = 0; k < SAMPLE_COUNT; k += 5) {
        const sp = samples[k].position;
        const dx = px - sp.x;
        const dz = pz - sp.z;
        if (dx * dx + dz * dz < minClearSq) {
          clear = false;
          break;
        }
      }
      if (!clear) {
        dummy.position.set(0, -250, 0);
        dummy.scale.set(0.01, 0.01, 0.01);
        dummy.updateMatrix();
        peaks.setMatrixAt(i, dummy.matrix);
        continue;
      }
      dummy.position.set(px, (150 * sc) / 2 - 8, pz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    peaks.computeBoundingSphere();
    group.add(peaks);

    // 2. Summit Finish Arch & Cargo Delivery Depot
    const finishSample = samples[SAMPLE_COUNT - 4];
    const finishArch = new THREE.Group();
    finishArch.position.copy(finishSample.position);
    finishArch.lookAt(finishSample.position.clone().add(finishSample.tangent));

    const finishStrip = new THREE.Mesh(
      trackRes(new THREE.PlaneGeometry(spec.roadWidth, 4.4)),
      checkMat
    );
    finishStrip.rotation.x = -Math.PI / 2;
    finishStrip.position.y = 0.09;
    finishArch.add(finishStrip);

    const summitBannerMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x064e3b,
        emissive: 0x10b981,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    const finLeft = new THREE.Mesh(pGeo, pillarMat);
    finLeft.position.set(-halfW - 1.2, 4.1, 0);
    const finRight = new THREE.Mesh(pGeo, pillarMat);
    finRight.position.set(halfW + 1.2, 4.1, 0);
    const finBar = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(spec.roadWidth + 3.4, 2.0, 1.2)),
      summitBannerMat
    );
    finBar.position.set(0, 7.9, 0);
    finishArch.add(finLeft, finRight, finBar);

    // Cargo Delivery Warehouse beside Summit Finish
    const depot = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(14, 8, 18)),
      trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 }))
    );
    depot.position.set(halfW + 12, 4, -4);
    const depotRoof = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(15.2, 0.8, 19.2)),
      trackRes(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 }))
    );
    depotRoof.position.set(halfW + 12, 8.3, -4);
    finishArch.add(depot, depotRoof);
    group.add(finishArch);

    // 3. 3D GAI Officers (with long striped batons), Drivable Patrol Cars & Speed Limit 100 Signs
    const patrolWhiteMat = trackRes(
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.25, clearcoat: 0.9 })
    );
    const patrolBlueMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.45, roughness: 0.3 })
    );
    const patrolGlassMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.25,
        roughness: 0.12,
        transparent: true,
        opacity: 0.56,
      })
    );
    const patrolWheelMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
    );
    const patrolHeadMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 2.6 })
    );
    const patrolTailMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.6 })
    );
    gaiRedLightMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xff1e38, emissive: 0xff1e38, emissiveIntensity: 3.5 })
    );
    gaiBlueLightMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.4 })
    );
    const signBoardMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5 })
    );

    // GAI Officer Uniform Materials
    const navyUniformMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.75 })
    );
    const vestMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0xa3e635,
        emissive: 0x65a30d,
        emissiveIntensity: 0.55,
        roughness: 0.5,
      })
    );
    const skinMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 })
    );
    const capWhiteMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    const batonBlackMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.35 })
    );
    const batonWhiteMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 0.35, roughness: 0.25 })
    );

    const chassisGeo = trackRes(new THREE.BoxGeometry(2.05, 0.72, 4.4));
    const cabinGeo = trackRes(new THREE.BoxGeometry(1.75, 0.58, 2.0));
    const stripeGeo = trackRes(new THREE.BoxGeometry(2.08, 0.22, 4.42));
    const bullbarGeo = trackRes(new THREE.BoxGeometry(1.65, 0.38, 0.22));
    const lightGeo = trackRes(new THREE.BoxGeometry(0.66, 0.2, 0.36));
    const headLightGeo = trackRes(new THREE.BoxGeometry(0.42, 0.14, 0.08));
    const wheelGeo = trackRes(new THREE.CylinderGeometry(0.35, 0.35, 0.26, 12));
    wheelGeo.rotateZ(Math.PI / 2);

    const legGeo = trackRes(new THREE.BoxGeometry(0.22, 0.78, 0.24));
    const torsoGeo = trackRes(new THREE.BoxGeometry(0.56, 0.68, 0.32));
    const headGeo = trackRes(new THREE.SphereGeometry(0.18, 12, 12));
    const capGeo = trackRes(new THREE.CylinderGeometry(0.21, 0.19, 0.12, 12));
    const armGeo = trackRes(new THREE.BoxGeometry(0.16, 0.52, 0.16));
    const batonSegGeo = trackRes(new THREE.CylinderGeometry(0.048, 0.048, 0.21, 10));

    const gaiFractions = [0.16, 0.38, 0.62, 0.84];
    for (const frac of gaiFractions) {
      const sampleIdx = Math.floor(frac * (SAMPLE_COUNT - 1));
      const s = samples[sampleIdx];

      // A. Drivable GAI Patrol Car (local -Z is forward, matching RaceCanvas yaw convention)
      const patrolCarGroup = new THREE.Group();
      const homePos = s.position.clone().addScaledVector(s.normal, halfW + 0.95);
      homePos.y += 0.06;
      const homeYaw = Math.atan2(-s.tangent.x, -s.tangent.z);
      patrolCarGroup.position.copy(homePos);
      patrolCarGroup.rotation.y = homeYaw;

      const chassis = new THREE.Mesh(chassisGeo, patrolWhiteMat);
      chassis.position.y = 0.55;
      const stripe = new THREE.Mesh(stripeGeo, patrolBlueMat);
      stripe.position.y = 0.58;
      const bullbar = new THREE.Mesh(bullbarGeo, pillarMat);
      bullbar.position.set(0, 0.48, -2.26);
      const cabin = new THREE.Mesh(cabinGeo, patrolGlassMat);
      cabin.position.set(0, 1.16, 0.15);

      // Seated GAI Officer visible inside cabin once he boards the patrol car
      const driverInCarGroup = new THREE.Group();
      driverInCarGroup.position.set(-0.36, 0.92, -0.05);
      const seatedTorso = new THREE.Mesh(
        trackRes(new THREE.BoxGeometry(0.46, 0.38, 0.28)),
        vestMat
      );
      seatedTorso.position.y = 0.08;
      const seatedHead = new THREE.Mesh(headGeo, skinMat);
      seatedHead.position.y = 0.34;
      const seatedCap = new THREE.Mesh(capGeo, capWhiteMat);
      seatedCap.position.y = 0.48;
      driverInCarGroup.add(seatedTorso, seatedHead, seatedCap);
      driverInCarGroup.visible = false;

      const redBeacon = new THREE.Mesh(lightGeo, gaiRedLightMat);
      redBeacon.position.set(-0.36, 1.54, 0.15);
      const blueBeacon = new THREE.Mesh(lightGeo, gaiBlueLightMat);
      blueBeacon.position.set(0.36, 1.54, 0.15);

      const hlL = new THREE.Mesh(headLightGeo, patrolHeadMat);
      hlL.position.set(-0.66, 0.56, -2.22);
      const hlR = new THREE.Mesh(headLightGeo, patrolHeadMat);
      hlR.position.set(0.66, 0.56, -2.22);
      const tlBar = new THREE.Mesh(
        trackRes(new THREE.BoxGeometry(1.72, 0.12, 0.08)),
        patrolTailMat
      );
      tlBar.position.set(0, 0.62, 2.21);

      const patrolWheels: THREE.Mesh[] = [];
      for (const [wx, wz] of [
        [-0.95, -1.3],
        [0.95, -1.3],
        [-0.95, 1.3],
        [0.95, 1.3],
      ]) {
        const w = new THREE.Mesh(wheelGeo, patrolWheelMat);
        w.position.set(wx, 0.35, wz);
        patrolCarGroup.add(w);
        patrolWheels.push(w);
      }
      patrolCarGroup.add(
        chassis,
        stripe,
        bullbar,
        cabin,
        driverInCarGroup,
        redBeacon,
        blueBeacon,
        hlL,
        hlR,
        tlBar
      );
      group.add(patrolCarGroup);

      // B. Static Roadside 100 km/h Speed Limit Sign Post
      const signGroup = new THREE.Group();
      signGroup.position.copy(s.position).addScaledVector(s.normal, halfW + 2.2);
      signGroup.lookAt(signGroup.position.clone().sub(s.tangent));
      const signPost = new THREE.Mesh(
        trackRes(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8)),
        pillarMat
      );
      signPost.position.set(0, 1.6, 0);
      const signDisc = new THREE.Mesh(
        trackRes(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 20)),
        signBoardMat
      );
      signDisc.rotation.x = Math.PI / 2;
      signDisc.position.set(0, 3.1, 0);
      signGroup.add(signPost, signDisc);
      group.add(signGroup);

      // C. 3D GAI Officer standing on right edge of asphalt holding long striped baton
      const officerGroup = new THREE.Group();
      const officerStartPos = s.position
        .clone()
        .addScaledVector(s.normal, halfW - 0.55)
        .addScaledVector(s.tangent, -3.8);
      officerStartPos.y += 0.06;
      const officerDoorPos = homePos.clone().addScaledVector(s.normal, -1.35);

      officerGroup.position.copy(officerStartPos);
      // Face oncoming driver (-tangent) so local -X points inward onto road lane!
      officerGroup.lookAt(officerStartPos.clone().sub(s.tangent));

      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.14, 0.78, 0);
      const leftLeg = new THREE.Mesh(legGeo, navyUniformMat);
      leftLeg.position.set(0, -0.39, 0);
      leftLegPivot.add(leftLeg);

      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.14, 0.78, 0);
      const rightLeg = new THREE.Mesh(legGeo, navyUniformMat);
      rightLeg.position.set(0, -0.39, 0);
      rightLegPivot.add(rightLeg);

      const torso = new THREE.Mesh(torsoGeo, vestMat);
      torso.position.set(0, 1.12, 0);
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.set(0, 1.64, 0);
      const cap = new THREE.Mesh(capGeo, capWhiteMat);
      cap.position.set(0, 1.8, 0);

      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(0.34, 1.4, 0);
      const leftArm = new THREE.Mesh(armGeo, navyUniformMat);
      leftArm.position.set(0, -0.24, 0);
      leftArmPivot.add(leftArm);

      // Animated baton arm pivot on road-facing shoulder (-X)
      const armPivot = new THREE.Group();
      armPivot.position.set(-0.34, 1.4, 0);
      armPivot.rotation.z = -0.22;

      const rightArm = new THREE.Mesh(armGeo, navyUniformMat);
      rightArm.position.set(0, -0.24, 0);
      armPivot.add(rightArm);

      // Long 1.05m black-and-white striped GAI baton extending from officer's hand
      for (let b = 0; b < 5; b++) {
        const seg = new THREE.Mesh(batonSegGeo, b % 2 === 0 ? batonWhiteMat : batonBlackMat);
        seg.position.set(0, -0.58 - b * 0.21, 0);
        armPivot.add(seg);
      }

      officerGroup.add(leftLegPivot, rightLegPivot, torso, head, cap, leftArmPivot, armPivot);
      group.add(officerGroup);

      gaiCheckpoints.push({
        sampleIdx,
        officerGroup,
        armPivot,
        leftArmPivot,
        leftLegPivot,
        rightLegPivot,
        patrolCarGroup,
        driverInCarGroup,
        patrolWheels,
        officerStartPos,
        officerDoorPos,
        homePos,
        homeYaw,
      });
    }
  }

  // Trackside Light Poles (especially atmospheric at night)
  const poleCount = 48;
  const poleGeo = trackRes(new THREE.CylinderGeometry(0.14, 0.18, 7.5, 6));
  const poleMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 }));
  const bulbGeo = trackRes(new THREE.BoxGeometry(0.9, 0.25, 0.45));
  const bulbMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: spec.isNight ? 0x38bdf8 : 0xfef3c7,
      emissiveIntensity: spec.isNight ? 3.0 : 0.8,
    })
  );
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, poleCount);

  for (let i = 0; i < poleCount; i++) {
    const s = samples[Math.floor((i / poleCount) * SAMPLE_COUNT)];
    const side = i % 2 === 0 ? 1 : -1;
    const px = s.position.x + s.normal.x * side * (railOffset + 0.8);
    const pz = s.position.z + s.normal.z * side * (railOffset + 0.8);
    const py = s.position.y;

    dummy.position.set(px, py + 3.7, pz);
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      px - s.normal.x * side * 0.6,
      py + 7.4,
      pz - s.normal.z * side * 0.6
    );
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  group.add(poles, bulbs);

  return {
    group,
    curve,
    samples,
    totalLength,
    roadWidth: spec.roadWidth,
    gaiRedLightMat,
    gaiBlueLightMat,
    gaiCheckpoints,
    standZones,
    updateCrowd,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
