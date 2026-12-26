import * as THREE from 'three';
import { CarSpec, CarTuning, RimStyle } from '../types/game.ts';

export interface BuiltCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // tilts/rolls on suspension independently of wheels
  wheels: {
    flPivot: THREE.Group;
    frPivot: THREE.Group;
    flSpin: THREE.Group;
    frSpin: THREE.Group;
    rlSpin: THREE.Group;
    rrSpin: THREE.Group;
  };
  tailLightMaterial: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  dispose: () => void;
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 256, 30, 128, 256, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  sharedContactShadowTex = new THREE.CanvasTexture(canvas);
  sharedContactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedContactShadowTex;
}

function buildRimSpokes(
  rimStyle: RimStyle,
  radius: number,
  rimMat: THREE.Material,
  isLowCost: boolean
): THREE.Group {
  const g = new THREE.Group();
  if (isLowCost) {
    // Ultra-lightweight 2-cross spoke + hub for AI/remote cars (3 meshes instead of 9-11)
    const crossGeo = new THREE.BoxGeometry(0.055, radius * 1.5, 0.03);
    const s1 = new THREE.Mesh(crossGeo, rimMat);
    const s2 = new THREE.Mesh(crossGeo, rimMat);
    s2.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.055, 8), rimMat);
    hub.rotation.z = Math.PI / 2;
    g.add(s1, s2, hub);
    return g;
  }

  const spokeCount =
    rimStyle === 'mesh_gold' ? 10 : rimStyle === 'split_y' ? 8 : rimStyle === 'turbine' ? 7 : 5;

  const spokeGeo =
    rimStyle === 'aero_carbon'
      ? new THREE.BoxGeometry(0.06, radius * 1.4, 0.035)
      : rimStyle === 'turbine'
        ? new THREE.BoxGeometry(0.055, radius * 1.5, 0.025)
        : new THREE.BoxGeometry(0.032, radius * 1.55, 0.03);

  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.z = angle;
    if (rimStyle === 'turbine') {
      spoke.rotation.y = 0.24;
    }
    g.add(spoke);
  }

  // Center lock hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12), rimMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

function createBodyProfileGeometry(car: CarSpec, isLowCost: boolean): THREE.ExtrudeGeometry {
  const L = car.dimensions.length;
  const H = car.dimensions.height;
  const W = car.dimensions.width;
  const halfL = L / 2;

  const shape = new THREE.Shape();
  // Side profile in X (length: -halfL back to +halfL front) and Y (height)
  const floorY = 0.21;
  const hoodH = car.bodyStyle === 'formula' ? H * 0.48 : H * 0.54;
  const roofH = H;

  shape.moveTo(-halfL + 0.08, floorY);
  shape.lineTo(halfL - 0.12, floorY);
  // Front bumper nose
  shape.lineTo(halfL, floorY + 0.14);
  shape.lineTo(halfL - 0.08, hoodH * 0.85);
  // Sloped hood
  shape.lineTo(halfL * 0.28, hoodH);
  // Windshield & Roofline
  if (car.bodyStyle === 'formula') {
    shape.lineTo(halfL * 0.05, roofH * 0.85);
    shape.lineTo(-halfL * 0.35, roofH * 0.92);
    shape.lineTo(-halfL * 0.72, hoodH * 0.96);
  } else if (car.bodyStyle === 'muscle') {
    shape.lineTo(halfL * 0.05, roofH);
    shape.lineTo(-halfL * 0.45, roofH);
    shape.lineTo(-halfL * 0.86, hoodH * 1.05);
  } else {
    shape.lineTo(halfL * 0.0, roofH);
    shape.lineTo(-halfL * 0.40, roofH * 0.98);
    shape.lineTo(-halfL * 0.88, hoodH * 1.02);
  }
  // Rear fascia
  shape.lineTo(-halfL, floorY + 0.24);
  shape.closePath();

  const bodyWidth = W * 0.86;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: isLowCost ? 1 : 2,
    curveSegments: isLowCost ? 3 : 6,
  });
  // Center Z depth, then rotate so -Z is forward!
  geom.translate(0, 0, -bodyWidth / 2);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

export function buildRealisticCar(
  car: CarSpec,
  tuning: CarTuning,
  options: { castShadows?: boolean; isLowCost?: boolean; withCargo?: boolean } = {}
): BuiltCarRig {
  const castShadows = options.castShadows ?? true;
  const isLowCost = options.isLowCost ?? false;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const L = car.dimensions.length;
  const W = car.dimensions.width;
  const H = car.dimensions.height;

  // 1. Contact shadow grounded at y=0.015
  const shadowPlane = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(W * 1.28, L * 1.16)),
    trackRes(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // 2. Materials (Use fast MeshStandardMaterial on AI/low-cost cars to boost FPS)
  const paintMat = trackRes(
    isLowCost
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(tuning.paintColor),
          metalness: 0.65,
          roughness: 0.22,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tuning.paintColor),
          metalness: 0.65,
          roughness: 0.24,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          reflectivity: 0.95,
        })
  );

  const carbonMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x16181f,
      metalness: 0.35,
      roughness: 0.42,
    })
  );

  const glassMat = trackRes(
    isLowCost
      ? new THREE.MeshStandardMaterial({
          color: 0x0b1220,
          metalness: 0.4,
          roughness: 0.12,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x0b1220,
          metalness: 0.15,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          opacity: 0.92,
          transparent: true,
        })
  );

  const chromeMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xd4d8e2,
      metalness: 0.92,
      roughness: 0.14,
    })
  );

  const rimColor =
    tuning.rimStyle === 'mesh_gold'
      ? 0xd4af37
      : tuning.rimStyle === 'aero_carbon'
        ? 0x22252d
        : 0xcbd5e1;
  const rimMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: rimColor,
      metalness: tuning.rimStyle === 'aero_carbon' ? 0.5 : 0.9,
      roughness: tuning.rimStyle === 'aero_carbon' ? 0.35 : 0.18,
    })
  );

  const tireMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x141518,
      metalness: 0.05,
      roughness: 0.85,
    })
  );

  const caliperMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(tuning.accentColor || '#EF4444'),
      metalness: 0.5,
      roughness: 0.35,
    })
  );

  const headLightMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    })
  );

  const tailLightMaterial = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );

  // 3. Sculpted Primary Body Silhouette (ExtrudeGeometry)
  const mainBodyGeo = trackRes(createBodyProfileGeometry(car, isLowCost));
  const mainBodyMesh = new THREE.Mesh(mainBodyGeo, paintMat);
  mainBodyMesh.castShadow = castShadows;
  mainBodyMesh.receiveShadow = !isLowCost;
  bodyGroup.add(mainBodyMesh);

  // 4. Lower Carbon Aero Chassis Skirt + Front Splitter + Rear Diffuser
  const skirtGeo = trackRes(new THREE.BoxGeometry(W * 0.98, 0.11, L * 0.94));
  const skirtMesh = new THREE.Mesh(skirtGeo, carbonMat);
  skirtMesh.position.set(0, 0.21, 0);
  skirtMesh.castShadow = castShadows;
  bodyGroup.add(skirtMesh);

  const splitterGeo = trackRes(new THREE.BoxGeometry(W * 1.02, 0.05, 0.38));
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.16, -L / 2 + 0.06);
  bodyGroup.add(splitter);

  const diffuser = new THREE.Mesh(trackRes(new THREE.BoxGeometry(W * 0.88, 0.14, 0.28)), carbonMat);
  diffuser.position.set(0, 0.23, L / 2 - 0.06);
  bodyGroup.add(diffuser);

  // 5. Cockpit Glass Canopy & Side Windows
  const cabinLen = L * 0.44;
  const cabinW = W * 0.74;
  const canopyGeo = trackRes(new THREE.BoxGeometry(cabinW, H * 0.36, cabinLen));
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, H * 0.78, L * 0.06);
  bodyGroup.add(canopy);

  // Windshield slanted plane
  const windshield = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(cabinW * 0.96, 0.04, L * 0.25)),
    glassMat
  );
  windshield.position.set(0, H * 0.77, -L * 0.17);
  windshield.rotation.x = 0.42;
  bodyGroup.add(windshield);

  // 6. Optional Racing Livery Stripe
  if (tuning.liveryStripe && !isLowCost) {
    const stripeMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(tuning.accentColor || '#F59E0B'),
        metalness: 0.45,
        roughness: 0.25,
      })
    );
    const stripe = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(W * 0.18, 0.025, L * 0.94)),
      stripeMat
    );
    stripe.position.set(0, H * 0.62, 0);
    bodyGroup.add(stripe);

    const roofStripe = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(W * 0.18, 0.025, cabinLen * 1.02)),
      stripeMat
    );
    roofStripe.position.set(0, H * 0.99, L * 0.06);
    bodyGroup.add(roofStripe);
  }

  // 7. Side Mirrors (player/hero detail only)
  if (!isLowCost) {
    const mirrorGeo = trackRes(new THREE.BoxGeometry(0.18, 0.08, 0.14));
    const leftMirror = new THREE.Mesh(mirrorGeo, carbonMat);
    leftMirror.position.set(-W * 0.51, H * 0.66, -L * 0.14);
    const rightMirror = new THREE.Mesh(mirrorGeo, carbonMat);
    rightMirror.position.set(W * 0.51, H * 0.66, -L * 0.14);
    bodyGroup.add(leftMirror, rightMirror);
  }

  // 8. LED Headlights & Taillights
  const hlGeo = trackRes(new THREE.BoxGeometry(0.32, 0.09, 0.08));
  const hlL = new THREE.Mesh(hlGeo, headLightMat);
  hlL.position.set(-W * 0.31, H * 0.44, -L / 2 + 0.02);
  const hlR = new THREE.Mesh(hlGeo, headLightMat);
  hlR.position.set(W * 0.31, H * 0.44, -L / 2 + 0.02);
  bodyGroup.add(hlL, hlR);

  const tlBar = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(W * 0.78, 0.08, 0.07)),
    tailLightMaterial
  );
  tlBar.position.set(0, H * 0.52, L / 2 - 0.01);
  bodyGroup.add(tlBar);

  // 9. Twin/Quad Titanium Exhaust Pipes + Nitro Flame Cones
  const nitroFlames: THREE.Mesh[] = [];
  const nitroMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(tuning.nitroColor || '#38BDF8'),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const pipeGeo = trackRes(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 14));
  const flameGeo = trackRes(new THREE.ConeGeometry(0.085, 0.85, 12));
  flameGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * W * 0.24, 0.24, L / 2 + 0.03);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, nitroMat);
    flame.position.set(side * W * 0.24, 0.24, L / 2 + 0.48);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 10. Spoiler / Rear Aero Wing
  if (tuning.spoilerStyle !== 'none') {
    const spoilerGroup = new THREE.Group();
    if (tuning.spoilerStyle === 'lip') {
      const lip = new THREE.Mesh(trackRes(new THREE.BoxGeometry(W * 0.84, 0.08, 0.16)), carbonMat);
      lip.position.set(0, H * 0.65, L / 2 - 0.16);
      spoilerGroup.add(lip);
    } else if (tuning.spoilerStyle === 'street') {
      const strutGeo = trackRes(new THREE.BoxGeometry(0.05, 0.22, 0.14));
      for (const sx of [-0.42, 0.42]) {
        const s = new THREE.Mesh(strutGeo, carbonMat);
        s.position.set(sx, H * 0.68, L / 2 - 0.2);
        spoilerGroup.add(s);
      }
      const blade = new THREE.Mesh(trackRes(new THREE.BoxGeometry(W * 0.92, 0.045, 0.24)), paintMat);
      blade.position.set(0, H * 0.81, L / 2 - 0.18);
      blade.rotation.x = 0.08;
      spoilerGroup.add(blade);
    } else if (tuning.spoilerStyle === 'gt_carbon') {
      const strutGeo = trackRes(new THREE.BoxGeometry(0.045, 0.34, 0.18));
      for (const sx of [-0.48, 0.48]) {
        const s = new THREE.Mesh(strutGeo, carbonMat);
        s.position.set(sx, H * 0.74, L / 2 - 0.18);
        spoilerGroup.add(s);
      }
      const blade = new THREE.Mesh(trackRes(new THREE.BoxGeometry(W * 1.06, 0.04, 0.30)), carbonMat);
      blade.position.set(0, H * 0.93, L / 2 - 0.16);
      blade.rotation.x = 0.12;
      spoilerGroup.add(blade);

      const endplateGeo = trackRes(new THREE.BoxGeometry(0.03, 0.18, 0.34));
      for (const ex of [-W * 0.53, W * 0.53]) {
        const ep = new THREE.Mesh(endplateGeo, carbonMat);
        ep.position.set(ex, H * 0.92, L / 2 - 0.16);
        spoilerGroup.add(ep);
      }
    }
    bodyGroup.add(spoilerGroup);
  }

  // 10b. Mountain Freight Cargo Rack & Strapped Crates
  if (options.withCargo) {
    const cargoGroup = new THREE.Group();
    const rackMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 })
    );
    const woodCrateMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.08, roughness: 0.78 })
    );
    const cargoTarpMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.12, roughness: 0.68 })
    );
    const strapMat = trackRes(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.2, roughness: 0.85 })
    );

    const rackY = H * 1.01;
    const rackZ = L * 0.08;
    const rackW = W * 0.62;
    const rackL = L * 0.34;

    const rackBase = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(rackW, 0.04, rackL)),
      rackMat
    );
    rackBase.position.set(0, rackY, rackZ);
    cargoGroup.add(rackBase);

    const crateA = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(rackW * 0.5, 0.36, rackL * 0.78)),
      woodCrateMat
    );
    crateA.position.set(-rackW * 0.22, rackY + 0.2, rackZ);
    crateA.castShadow = castShadows;
    cargoGroup.add(crateA);

    const crateB = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(rackW * 0.4, 0.28, rackL * 0.72)),
      cargoTarpMat
    );
    crateB.position.set(rackW * 0.26, rackY + 0.16, rackZ + 0.03);
    crateB.castShadow = castShadows;
    cargoGroup.add(crateB);

    const strapGeo = trackRes(new THREE.BoxGeometry(rackW * 0.96, 0.025, 0.06));
    for (const sz of [-rackL * 0.22, rackL * 0.22]) {
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.position.set(0, rackY + 0.39, rackZ + sz);
      cargoGroup.add(strap);
    }

    bodyGroup.add(cargoGroup);
  }

  // 11. 4 Independently Steering & Rotating Wheel Assemblies
  const wheelRadius = 0.34;
  const wheelWidth = 0.26;
  const tireGeo = trackRes(
    new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, isLowCost ? 12 : 20)
  );
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = trackRes(
    new THREE.CylinderGeometry(
      wheelRadius * 0.68,
      wheelRadius * 0.68,
      wheelWidth * 0.94,
      isLowCost ? 10 : 16
    )
  );
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackRes(new THREE.BoxGeometry(0.08, 0.16, 0.12));

  const frontZ = -L * 0.31;
  const rearZ = L * 0.31;
  const trackHalfW = W * 0.47;

  const createWheel = (isLeft: boolean) => {
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    pivot.add(spin);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = castShadows;
    spin.add(tire);

    const barrel = new THREE.Mesh(rimBarrelGeo, rimMat);
    spin.add(barrel);

    const spokes = buildRimSpokes(tuning.rimStyle, wheelRadius * 0.65, rimMat, isLowCost);
    spokes.position.x = isLeft ? -wheelWidth * 0.45 : wheelWidth * 0.45;
    spin.add(spokes);

    // Non-spinning brake caliper attached to pivot (hero/player car only)
    if (!isLowCost) {
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(isLeft ? -wheelWidth * 0.18 : wheelWidth * 0.18, 0.08, 0.1);
      pivot.add(caliper);
    }

    return { pivot, spin };
  };

  const fl = createWheel(true);
  fl.pivot.position.set(-trackHalfW, wheelRadius, frontZ);
  const fr = createWheel(false);
  fr.pivot.position.set(trackHalfW, wheelRadius, frontZ);
  const rl = createWheel(true);
  rl.pivot.position.set(-trackHalfW, wheelRadius, rearZ);
  const rr = createWheel(false);
  rr.pivot.position.set(trackHalfW, wheelRadius, rearZ);

  root.add(fl.pivot, fr.pivot, rl.pivot, rr.pivot);

  return {
    root,
    bodyGroup,
    wheels: {
      flPivot: fl.pivot,
      frPivot: fr.pivot,
      flSpin: fl.spin,
      frSpin: fr.spin,
      rlSpin: rl.spin,
      rrSpin: rr.spin,
    },
    tailLightMaterial,
    nitroFlames,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
