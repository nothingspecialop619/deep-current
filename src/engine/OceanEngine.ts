import * as THREE from 'three';
import { getSector, type SectorSpec } from '../core/sectors';
import { computeSubStats, type Upgrades } from '../core/progression';
import { computeNoiseLevel, computeOxygenDrain, evaluatePredatorState, type PredatorState } from '../core/acousticSim';
import { oceanAudio } from './audio';

export type EngineMode = 'showcase' | 'dive';

export interface RadarBlip {
  /** Normalized position relative to sub (-1..1), forward = -y */
  rx: number;
  ry: number;
  kind: 'box' | 'sample' | 'relay' | 'beacon' | 'predator' | 'flare';
  intensity: number;
}

export interface HudSnapshot {
  sectorId: number;
  sectorCode: string;
  sectorName: string;
  depth: number;
  headingDeg: number;
  hull: number;
  maxHull: number;
  oxygen: number;
  maxOxygen: number;
  noise: number;
  flares: number;
  maxFlares: number;
  silentRunning: boolean;
  lightsHigh: boolean;
  sonarCooldownRatio: number; // 0 = ready, 1 = just fired
  boxesDone: number;
  boxesTotal: number;
  samplesDone: number;
  samplesTotal: number;
  relaysDone: number;
  relaysTotal: number;
  extractionReady: boolean;
  nearPrompt: string | null;
  predatorAlert: PredatorState;
  predatorNearestDist: number;
  predatorName: string;
  statusBanner: string | null;
  blips: RadarBlip[];
  sonarWaveRatio: number; // 0..1 active sweep
  paused: boolean;
}

export interface DiveResult {
  outcome: 'extracted' | 'hull_breach' | 'no_oxygen';
  sectorId: number;
  samples: number;
  blackBoxes: number;
  creditsEarned: number;
}

interface ObjectiveEntity {
  id: string;
  kind: 'box' | 'sample' | 'relay';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  done: boolean;
  label: string;
  pingReveal: number; // 0..1 visibility on radar
}

interface VentEntity {
  pos: THREE.Vector3;
  plume: THREE.Mesh;
  phase: number;
}

interface MineEntity {
  mesh: THREE.Group;
  basePos: THREE.Vector3;
  phase: number;
}

interface PredatorEntity {
  mesh: THREE.Group;
  parts: THREE.Object3D[];
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homeAngle: number;
  orbitRadius: number;
  baseY: number;
  state: PredatorState;
  attackCd: number;
  pingReveal: number;
}

interface FlareEntity {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  pos: THREE.Vector3;
  life: number;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function terrainHeight(x: number, z: number, seed: number): number {
  const s = seed * 0.73;
  return (
    Math.sin(x * 0.06 + s) * 2.2 +
    Math.cos(z * 0.055 - s * 0.6) * 2.1 +
    Math.sin((x + z) * 0.032 + s) * 1.4
  );
}

function createPredatorMesh(sector: SectorSpec): { group: THREE.Group; parts: THREE.Object3D[] } {
  const group = new THREE.Group();
  const parts: THREE.Object3D[] = [];
  const accent = new THREE.Color(sector.predatorColor);
  const darkBody = new THREE.MeshStandardMaterial({
    color: 0x163844,
    emissive: 0x0a222b,
    emissiveIntensity: 0.55,
    roughness: 0.58,
    metalness: 0.25,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });

  if (sector.predatorArchetype === 'angler') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 12), darkBody);
    body.scale.set(1, 0.85, 1.35);
    group.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.0, 8), darkBody);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -3.0;
    group.add(tail);
    parts.push(tail);
    const lure = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), glowMat);
    lure.position.set(0, 1.3, 3.3);
    group.add(lure);
    const lureLight = new THREE.PointLight(accent, 5, 18);
    lureLight.position.copy(lure.position);
    group.add(lureLight);
    parts.push(lure);
    [-0.75, 0.75].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), glowMat);
      eye.position.set(ex, 0.4, 2.3);
      group.add(eye);
    });
  } else if (sector.predatorArchetype === 'stalker') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(1.25, 6.2, 6), darkBody);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const finGeo = new THREE.BoxGeometry(4.8, 0.14, 1.4);
    const wings = new THREE.Mesh(finGeo, darkBody);
    wings.position.set(0, 0.15, 0.6);
    group.add(wings);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 2.6), glowMat);
    crest.position.set(0, 1.1, 0.2);
    group.add(crest);
    parts.push(crest);
    const light = new THREE.PointLight(accent, 3.2, 14);
    light.position.set(0, 0.5, 2.2);
    group.add(light);
  } else if (sector.predatorArchetype === 'medusa') {
    const bellMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.68,
      roughness: 0.15,
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(2.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), bellMat);
    group.add(bell);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.04, 5.2, 6), glowMat);
      t.position.set(Math.cos(ang) * 1.4, -2.5, Math.sin(ang) * 1.4);
      group.add(t);
      parts.push(t);
    }
    const shockRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.1, 8, 32),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.6 }),
    );
    shockRing.rotation.x = Math.PI / 2;
    group.add(shockRing);
    parts.push(shockRing);
  } else if (sector.predatorArchetype === 'wyrm') {
    for (let i = 0; i < 7; i++) {
      const r = 1.65 - i * 0.18;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), i === 0 ? glowMat : darkBody);
      seg.position.set(0, 0, -i * 2.2);
      group.add(seg);
      parts.push(seg);
    }
    const light = new THREE.PointLight(accent, 4.5, 22);
    light.position.set(0, 0, 1.5);
    group.add(light);
  } else {
    // Sector 10: The Resonance Choir (multi-ring geometric leviathan)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 1), glowMat);
    group.add(core);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.24, 12, 48), glowMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.18, 12, 48), new THREE.MeshStandardMaterial({ color: 0xf2a65a, emissive: 0xf2a65a, emissiveIntensity: 1.8 }));
    r2.rotation.x = Math.PI / 3;
    const r3 = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.14, 10, 48), darkBody);
    r3.rotation.y = Math.PI / 2.5;
    group.add(r1, r2, r3);
    parts.push(core, r1, r2, r3);
    const light = new THREE.PointLight(accent, 10, 38);
    group.add(light);
  }

  return { group, parts };
}

export class OceanEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sector: SectorSpec;
  private mode: EngineMode;
  private upgrades: Upgrades;
  private subStats;

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;

  // Player bathyscaphe state
  private subPos = new THREE.Vector3(0, 12, 0);
  private subVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.05;
  private hull = 100;
  private oxygen = 100;
  private flares = 3;
  private silentRunning = false;
  private lightsHigh = true;
  private paused = false;
  private sonarCooldown = 0;
  private sonarSpike = 0;
  private sonarWave = 0; // 0..1 animation
  private hitCooldown = 0;
  private graceTimer = 0;
  private hudTimer = 0;
  private statusBanner: string | null = null;
  private bannerTimer = 0;
  private fishTime = 0;
  private finished = false;

  // Input
  private keys = new Set<string>();
  private dragging = false;
  private lastMouse = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0, vert: 0 };

  // World collections
  private spotlight!: THREE.SpotLight;
  private spotTarget = new THREE.Object3D();
  private lightCone!: THREE.Mesh;
  private sonarSphere!: THREE.Mesh;
  private sonarMat!: THREE.MeshBasicMaterial;
  private beaconGroup!: THREE.Group;
  private beaconPos = new THREE.Vector3();
  private beaconBeam!: THREE.Mesh;
  private objectives: ObjectiveEntity[] = [];
  private vents: VentEntity[] = [];
  private mines: MineEntity[] = [];
  private predators: PredatorEntity[] = [];
  private activeFlares: FlareEntity[] = [];
  private kelpBlades: { mesh: THREE.Mesh; phase: number }[] = [];
  private fishSchool: { mesh: THREE.Mesh; ang: number; radius: number; y: number; spd: number }[] = [];
  private particles!: THREE.Points;

  private onHud?: (snap: HudSnapshot) => void;
  private onFinish?: (res: DiveResult) => void;

  constructor(opts: {
    container: HTMLElement;
    sectorId: number;
    mode: EngineMode;
    upgrades: Upgrades;
    onHud?: (snap: HudSnapshot) => void;
    onFinish?: (res: DiveResult) => void;
  }) {
    this.container = opts.container;
    this.sector = getSector(opts.sectorId);
    this.mode = opts.mode;
    this.upgrades = opts.upgrades;
    this.subStats = computeSubStats(this.upgrades);
    this.hull = this.subStats.maxHull;
    this.oxygen = this.subStats.maxOxygen;
    this.flares = this.subStats.maxFlares;
    this.onHud = opts.onHud;
    this.onFinish = opts.onFinish;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.sector.fogColor);
    this.scene.fog = new THREE.FogExp2(this.sector.fogColor, this.sector.fogDensity);

    const w = Math.max(1, opts.container.clientWidth);
    const h = Math.max(1, opts.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.2, 220);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    opts.container.appendChild(this.renderer.domElement);

    this.buildWorld();
    this.bindEvents();

    if (this.mode === 'dive') {
      this.subPos.set(0, terrainHeight(0, 0, this.sector.id) + 10, this.sector.arenaRadius * 0.62);
      this.yaw = 0; // Face -Z (into the arena)
      this.graceTimer = 4.5;
      this.showBanner(`SECTOR ${this.sector.code} — ${this.sector.name.toUpperCase()}`, 3.6);
      oceanAudio.startAmbience(this.sector.depthStart);
    }

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private showBanner(text: string, sec = 2.6): void {
    this.statusBanner = text;
    this.bannerTimer = sec;
  }

  private buildWorld(): void {
    const sec = this.sector;
    const rng = seededRandom(sec.id * 9187);

    // Ambient hemisphere lighting matching ocean depth
    const hemi = new THREE.HemisphereLight(new THREE.Color(sec.waterTop), new THREE.Color(sec.waterBottom), 0.72 + sec.causticStrength * 0.55);
    this.scene.add(hemi);

    if (sec.causticStrength > 0.05) {
      const sun = new THREE.DirectionalLight(0x9be7ec, sec.causticStrength * 1.15);
      sun.position.set(22, 60, -18);
      this.scene.add(sun);

      // God-ray caustic shafts descending from the surface
      const rayGeo = new THREE.ConeGeometry(8, 56, 12, 1, true);
      const rayMat = new THREE.MeshBasicMaterial({
        color: 0x6ce8e0,
        transparent: true,
        opacity: 0.055 * sec.causticStrength,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let i = 0; i < 6; i++) {
        const ray = new THREE.Mesh(rayGeo, rayMat);
        ray.position.set((rng() - 0.5) * sec.arenaRadius * 1.2, 24, (rng() - 0.5) * sec.arenaRadius * 1.2);
        ray.rotation.z = 0.16;
        this.scene.add(ray);
      }
    }

    // Bathyscaphe Nose Floodlight + soft volumetric cone
    this.spotlight = new THREE.SpotLight(0xfff1d6, 42, 76, Math.PI * 0.24, 0.55, 1.15);
    this.scene.add(this.spotlight);
    this.scene.add(this.spotTarget);
    this.spotlight.target = this.spotTarget;

    const coneGeo = new THREE.ConeGeometry(6.2, 24, 16, 1, true);
    coneGeo.rotateX(Math.PI / 2);
    coneGeo.translate(0, 0, -12);
    this.lightCone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: 0xbff6f0, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.scene.add(this.lightCone);

    // Expanding 3D Active Sonar Pulse Sphere
    this.sonarMat = new THREE.MeshBasicMaterial({
      color: 0x26d9c6,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.sonarSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), this.sonarMat);
    this.scene.add(this.sonarSphere);

    // Procedural Seabed Terrain
    const size = sec.arenaRadius * 2.7;
    const planeGeo = new THREE.PlaneGeometry(size, size, 52, 52);
    planeGeo.rotateX(-Math.PI / 2);
    const posAttr = planeGeo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const lowCol = new THREE.Color(sec.waterBottom).lerp(new THREE.Color('#132930'), 0.65);
    const highCol = new THREE.Color('#27474c').lerp(new THREE.Color(sec.fogColor), 0.35);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.hypot(x, z);
      const bowl = Math.max(0, (dist - sec.arenaRadius * 0.85) * 0.42);
      const y = terrainHeight(x, z, sec.id) + bowl;
      posAttr.setY(i, y);
      tmpCol.copy(lowCol).lerp(highCol, Math.min(1, Math.max(0, (y + 5) / 14)));
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
    planeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    planeGeo.computeVertexNormals();
    const seabed = new THREE.Mesh(
      planeGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.06 }),
    );
    this.scene.add(seabed);

    // Derelict Hull Wreckage Pillars (atmospheric storytelling!)
    const wreckMat = new THREE.MeshStandardMaterial({ color: 0x3b484e, roughness: 0.8, metalness: 0.45 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + rng() * 0.5;
      const dist = 16 + rng() * (sec.arenaRadius * 0.52);
      const wx = Math.cos(ang) * dist;
      const wz = Math.sin(ang) * dist;
      const wy = terrainHeight(wx, wz, sec.id);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5 + rng() * 4, 3 + rng() * 5, 9 + rng() * 6), wreckMat);
      hull.position.set(wx, wy + 1.2, wz);
      hull.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.4);
      this.scene.add(hull);
    }

    // Swaying Kelp Forest
    const kelpMat = new THREE.MeshStandardMaterial({ color: 0x1b6659, roughness: 0.85, emissive: 0x0b3630, emissiveIntensity: 0.35 });
    for (let i = 0; i < sec.kelpCount; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 8 + rng() * (sec.arenaRadius * 0.82);
      const kx = Math.cos(ang) * r;
      const kz = Math.sin(ang) * r;
      const h = 7 + rng() * 12;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, h, 5), kelpMat);
      stalk.position.set(kx, terrainHeight(kx, kz, sec.id) + h * 0.46, kz);
      this.scene.add(stalk);
      this.kelpBlades.push({ mesh: stalk, phase: rng() * Math.PI * 2 });
    }

    // Hydrothermal Vents (damage hazard if flown directly above plume!)
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x221b18, roughness: 0.95 });
    const plumeMat = new THREE.MeshBasicMaterial({ color: 0xf2a65a, transparent: true, opacity: 0.24, depthWrite: false });
    for (let i = 0; i < sec.hazardVents; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 12 + rng() * (sec.arenaRadius * 0.65);
      const vx = Math.cos(ang) * r;
      const vz = Math.sin(ang) * r;
      const vy = terrainHeight(vx, vz, sec.id);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.7, 5.5, 8), ventMat);
      chimney.position.set(vx, vy + 2.2, vz);
      this.scene.add(chimney);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(2.8, 12, 8, 1, true), plumeMat);
      plume.rotation.x = Math.PI;
      plume.position.set(vx, vy + 10.5, vz);
      this.scene.add(plume);
      this.vents.push({ pos: new THREE.Vector3(vx, vy + 8, vz), plume, phase: rng() * Math.PI * 2 });
    }

    // Bioluminescent Jellyfish Mines
    const mineMat = new THREE.MeshStandardMaterial({ color: 0xff5a5f, emissive: 0xff5a5f, emissiveIntensity: 1.5, transparent: true, opacity: 0.78 });
    for (let i = 0; i < sec.hazardMines; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 12 + rng() * (sec.arenaRadius * 0.66);
      const mx = Math.cos(ang) * r;
      const mz = Math.sin(ang) * r;
      const my = terrainHeight(mx, mz, sec.id) + 6 + rng() * 14;
      const g = new THREE.Group();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), mineMat);
      g.add(dome);
      g.position.set(mx, my, mz);
      this.scene.add(g);
      this.mines.push({ mesh: g, basePos: g.position.clone(), phase: rng() * Math.PI * 2 });
    }

    // Ambient Marine Snow & Bioluminescent Motes
    const pCount = 420;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (rng() - 0.5) * sec.arenaRadius * 2.1;
      pPos[i * 3 + 1] = rng() * 34 - 2;
      pPos[i * 3 + 2] = (rng() - 0.5) * sec.arenaRadius * 2.1;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x99f6e4, size: 0.42, transparent: true, opacity: 0.58 }),
    );
    this.scene.add(this.particles);

    // Schooling Bioluminescent Fish Boids
    const fishGeo = new THREE.ConeGeometry(0.24, 1.1, 4);
    fishGeo.rotateX(Math.PI / 2);
    const fishMat = new THREE.MeshBasicMaterial({ color: 0x7ef2e2 });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(fishGeo, fishMat);
      this.scene.add(m);
      this.fishSchool.push({
        mesh: m,
        ang: (i / 24) * Math.PI * 2,
        radius: 14 + (i % 5) * 4.5,
        y: 12 + (i % 4) * 3.2,
        spd: 0.25 + (i % 3) * 0.08,
      });
    }

    // Objectives (spread evenly so player explores the whole sector!)
    const placeObj = (idx: number, total: number, kind: 'box' | 'sample' | 'relay', label: string) => {
      const ang = (idx / Math.max(1, total)) * Math.PI * 2 + (kind === 'box' ? 0.3 : kind === 'sample' ? 1.1 : 2.1);
      const r = sec.arenaRadius * (kind === 'relay' ? 0.56 : 0.34 + rng() * 0.36);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = terrainHeight(x, z, sec.id) + (kind === 'sample' ? 2.6 : kind === 'relay' ? 0 : 1.5);
      const g = new THREE.Group();

      if (kind === 'box') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xf2a65a, emissive: 0xc97b32, emissiveIntensity: 0.9, roughness: 0.3 }));
        g.add(body);
        const beacon = new THREE.PointLight(0xf2a65a, 4.5, 16);
        beacon.position.y = 1.4;
        g.add(beacon);
      } else if (kind === 'sample') {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshStandardMaterial({ color: 0x26d9c6, emissive: 0x26d9c6, emissiveIntensity: 1.8, roughness: 0.15 }));
        g.add(crystal);
        const glow = new THREE.PointLight(0x26d9c6, 4.2, 15);
        g.add(glow);
      } else {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 1.1, 7.2, 8), new THREE.MeshStandardMaterial({ color: 0x4b5c63, metalness: 0.6, roughness: 0.4 }));
        tower.position.y = 3.6;
        g.add(tower);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 12), new THREE.MeshStandardMaterial({ color: 0xff5a5f, emissive: 0xff5a5f, emissiveIntensity: 2.0 }));
        bulb.position.y = 7.4;
        bulb.name = 'bulb';
        g.add(bulb);
        const l = new THREE.PointLight(0xff5a5f, 5, 18);
        l.position.y = 7.6;
        l.name = 'light';
        g.add(l);
      }

      g.position.set(x, y, z);
      this.scene.add(g);
      this.objectives.push({ id: `${kind}-${idx}`, kind, mesh: g, pos: g.position.clone(), done: false, label, pingReveal: 0.35 });
    };

    for (let i = 0; i < sec.targetBlackBoxes; i++) placeObj(i, sec.targetBlackBoxes, 'box', 'Black Box');
    for (let i = 0; i < sec.targetSamples; i++) placeObj(i, sec.targetSamples, 'sample', 'Bio-Sample');
    for (let i = 0; i < sec.targetRelays; i++) placeObj(i, sec.targetRelays, 'relay', 'Thermal Relay');

    // Extraction Buoy (north rim of trench)
    const bx = 0;
    const bz = -sec.arenaRadius * 0.64;
    const by = terrainHeight(bx, bz, sec.id);
    this.beaconPos.set(bx, by + 7, bz);
    this.beaconGroup = new THREE.Group();
    const buoy = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 2.2, 3.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xf2a65a, emissive: 0xf2a65a, emissiveIntensity: 0.8 }),
    );
    this.beaconGroup.add(buoy);
    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 2.6, 56, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x26d9c6, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.beaconBeam.position.y = 26;
    this.beaconGroup.add(this.beaconBeam);
    this.beaconGroup.position.copy(this.beaconPos);
    this.scene.add(this.beaconGroup);

    // Apex Predators (5 distinct 3D archetypes!) — spawn strictly away from player south start!
    for (let i = 0; i < sec.predatorCount; i++) {
      const { group, parts } = createPredatorMesh(sec);
      const ang = -Math.PI * 0.5 + (i - (sec.predatorCount - 1) / 2) * 0.95;
      const rad = sec.arenaRadius * 0.45;
      const py = 10 + (i % 2) * 5;
      group.position.set(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
      this.scene.add(group);
      this.predators.push({
        mesh: group,
        parts,
        pos: group.position.clone(),
        vel: new THREE.Vector3(),
        homeAngle: ang,
        orbitRadius: rad,
        baseY: py,
        state: 'patrol',
        attackCd: 0,
        pingReveal: 0,
      });
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    if (this.mode !== 'dive') return;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyW' || e.code === 'KeyR') this.triggerSonar();
    else if (e.code === 'KeyA' || e.code === 'KeyC') this.toggleSilent();
    else if (e.code === 'KeyS' || e.code === 'KeyF') this.toggleLights();
    else if (e.code === 'KeyD' || e.code === 'KeyT') this.launchFlare();
    else if (e.code === 'KeyE') this.tryInteract();
    else if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.dragging = true;
    this.lastMouse = { x: e.clientX, y: e.clientY };
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.dragging || this.paused) return;
    const dx = e.clientX - this.lastMouse.x;
    const dy = e.clientY - this.lastMouse.y;
    this.lastMouse = { x: e.clientX, y: e.clientY };
    this.yaw -= dx * 0.0046;
    this.pitch = Math.max(-0.85, Math.min(0.85, this.pitch - dy * 0.0038));
  };

  private handleMouseUp = (): void => {
    this.dragging = false;
  };

  // Public cockpit actions (callable by keyboard OR touch HUD!)
  public setTouchMove(x: number, y: number, vert: number): void {
    this.touchMove = { x, y, vert };
  }

  public togglePause(): void {
    this.paused = !this.paused;
    this.pushHud();
  }

  public triggerSonar(): void {
    if (this.paused || this.finished || this.sonarCooldown > 0) return;
    this.sonarCooldown = this.subStats.sonarCooldown;
    this.sonarSpike = 1.0;
    this.sonarWave = 0.01;
    this.sonarSphere.position.copy(this.subPos);
    oceanAudio.playSonarPing();
    for (const o of this.objectives) {
      if (!o.done && o.pos.distanceTo(this.subPos) < this.subStats.sonarRange * 1.4) {
        o.pingReveal = 1;
      }
    }
    for (const p of this.predators) {
      if (p.pos.distanceTo(this.subPos) < this.subStats.sonarRange * 1.35) {
        p.pingReveal = 1;
      }
    }
    this.showBanner('SONAR PING SENT — ACOUSTIC SPIKE!', 1.5);
  }

  public toggleLights(): void {
    if (this.paused || this.finished) return;
    this.lightsHigh = !this.lightsHigh;
    this.showBanner(this.lightsHigh ? 'Floodlight: HIGH BEAM' : 'Floodlight: LOW STEALTH', 1.4);
  }

  public toggleSilent(): void {
    if (this.paused || this.finished) return;
    this.silentRunning = !this.silentRunning;
    if (this.silentRunning) this.lightsHigh = false;
    this.showBanner(this.silentRunning ? 'SILENT RUNNING ENGAGED' : 'STANDARD DRIVE', 1.6);
  }

  public launchFlare(): void {
    if (this.paused || this.finished || this.flares <= 0) return;
    this.flares -= 1;
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const spawn = this.subPos.clone().addScaledVector(fwd, 4.5);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd27d }),
    );
    mesh.position.copy(spawn);
    const light = new THREE.PointLight(0xf2a65a, 14, 34);
    light.position.copy(spawn);
    this.scene.add(mesh, light);
    this.activeFlares.push({ mesh, light, pos: spawn, life: 11.0 });
    oceanAudio.playFlare();
    this.showBanner(`FLARE DECOY DEPLOYED (${this.flares} left)`, 1.6);
  }

  private getObjectivesCounts() {
    let boxesDone = 0, samplesDone = 0, relaysDone = 0;
    for (const o of this.objectives) {
      if (!o.done) continue;
      if (o.kind === 'box') boxesDone++;
      else if (o.kind === 'sample') samplesDone++;
      else relaysDone++;
    }
    const ready =
      boxesDone >= this.sector.targetBlackBoxes &&
      samplesDone >= this.sector.targetSamples &&
      relaysDone >= this.sector.targetRelays;
    return { boxesDone, samplesDone, relaysDone, ready };
  }

  public tryInteract(): void {
    if (this.paused || this.finished) return;
    for (const o of this.objectives) {
      if (o.done) continue;
      if (o.pos.distanceTo(this.subPos) < 9.5) {
        o.done = true;
        oceanAudio.playCollect();
        if (o.kind === 'relay') {
          const bulb = o.mesh.getObjectByName('bulb') as THREE.Mesh | undefined;
          const lt = o.mesh.getObjectByName('light') as THREE.PointLight | undefined;
          if (bulb) {
            (bulb.material as THREE.MeshStandardMaterial).color.setHex(0x26d9c6);
            (bulb.material as THREE.MeshStandardMaterial).emissive.setHex(0x26d9c6);
          }
          if (lt) lt.color.setHex(0x26d9c6);
          this.showBanner('THERMAL RELAY ONLINE', 1.9);
        } else {
          o.mesh.visible = false;
          this.oxygen = Math.min(this.subStats.maxOxygen, this.oxygen + 16);
          this.showBanner(`${o.label.toUpperCase()} SECURED (+O₂)`, 1.9);
        }
        return;
      }
    }

    const counts = this.getObjectivesCounts();
    if (counts.ready && this.beaconPos.distanceTo(this.subPos) < 13.5) {
      this.finishDive('extracted');
    }
  }

  private finishDive(outcome: DiveResult['outcome']): void {
    if (this.finished) return;
    this.finished = true;
    const { boxesDone, samplesDone } = this.getObjectivesCounts();
    if (outcome === 'extracted') oceanAudio.playExtract();
    else oceanAudio.playHullHit();
    this.onFinish?.({
      outcome,
      sectorId: this.sector.id,
      samples: samplesDone,
      blackBoxes: boxesDone,
      creditsEarned: outcome === 'extracted' ? this.sector.salvageBonus + samplesDone * 25 + boxesDone * 45 : 0,
    });
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (!this.paused) {
      this.elapsed += dt;
      this.update(dt);
    }
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    // Animate world elements in both showcase & dive mode
    for (const k of this.kelpBlades) {
      k.mesh.rotation.z = Math.sin(this.elapsed * 0.9 + k.phase) * 0.14;
      k.mesh.rotation.x = Math.cos(this.elapsed * 0.7 + k.phase) * 0.08;
    }
    for (const m of this.mines) {
      m.mesh.position.y = m.basePos.y + Math.sin(this.elapsed * 1.3 + m.phase) * 1.6;
    }
    for (const v of this.vents) {
      const s = 0.85 + Math.sin(this.elapsed * 3.2 + v.phase) * 0.25;
      v.plume.scale.set(s, 1 + Math.sin(this.elapsed * 2.5 + v.phase) * 0.18, s);
    }
    this.fishTime += dt;
    for (const f of this.fishSchool) {
      f.ang += f.spd * dt;
      const nx = Math.cos(f.ang) * f.radius;
      const nz = Math.sin(f.ang) * f.radius;
      f.mesh.position.set(nx, f.y + Math.sin(this.fishTime * 2 + f.ang) * 0.9, nz);
      f.mesh.lookAt(Math.cos(f.ang + 0.1) * f.radius, f.y, Math.sin(f.ang + 0.1) * f.radius);
    }
    for (const o of this.objectives) {
      if (!o.done && o.kind !== 'relay') {
        o.mesh.rotation.y += dt * 1.1;
        o.mesh.position.y += Math.sin(this.elapsed * 2 + o.pos.x) * 0.008;
      }
      if (o.pingReveal > 0.35) o.pingReveal = Math.max(0.35, o.pingReveal - dt * 0.09);
    }

    if (this.mode === 'showcase') {
      const ang = this.elapsed * 0.085;
      const r = 34;
      this.camera.position.set(Math.cos(ang) * r, 13 + Math.sin(this.elapsed * 0.35) * 2.2, Math.sin(ang) * r);
      this.camera.lookAt(0, 6, 0);
      this.spotlight.position.copy(this.camera.position);
      this.spotTarget.position.set(0, 5, 0);
      this.lightCone.position.copy(this.camera.position);
      this.lightCone.lookAt(0, 5, 0);
      // Periodic living sonar sweep behind title screen
      const wCycle = (this.elapsed * 0.18) % 1;
      this.sonarSphere.position.set(0, 6, 0);
      this.sonarSphere.scale.setScalar(1 + wCycle * 44);
      this.sonarMat.opacity = (1 - wCycle) * 0.22;
      return;
    }

    if (this.finished) return;

    // Cooldowns & banners
    if (this.sonarCooldown > 0) this.sonarCooldown = Math.max(0, this.sonarCooldown - dt);
    if (this.sonarSpike > 0) this.sonarSpike = Math.max(0, this.sonarSpike - dt * 0.22);
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.graceTimer > 0) this.graceTimer = Math.max(0, this.graceTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.statusBanner = null;
    }

    if (this.sonarWave > 0) {
      this.sonarWave += dt * 0.65;
      if (this.sonarWave >= 1) {
        this.sonarWave = 0;
        this.sonarMat.opacity = 0;
      } else {
        this.sonarSphere.scale.setScalar(1 + this.sonarWave * this.subStats.sonarRange);
        this.sonarMat.opacity = (1 - this.sonarWave) * 0.42;
      }
    }

    // Movement strictly on Arrow Keys (WASD reserved for action tools!)
    if (this.keys.has('ArrowLeft')) this.yaw += 1.85 * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= 1.85 * dt;

    const fwdInput = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0) + this.touchMove.y;
    const strafeInput = this.touchMove.x;
    const vertInput =
      (this.keys.has('Space') || this.keys.has('KeyQ') ? 1 : 0) -
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyZ') ? 1 : 0) +
      this.touchMove.vert;

    const speedCap = this.subStats.thrustSpeed * (this.silentRunning ? 0.56 : 1.0);
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const desired = new THREE.Vector3()
      .addScaledVector(forward, fwdInput)
      .addScaledVector(right, strafeInput);
    if (desired.lengthSq() > 1) desired.normalize();
    desired.multiplyScalar(speedCap);
    desired.y = vertInput * speedCap * 0.65;

    this.subVel.lerp(desired, Math.min(1, dt * 3.4));
    this.subPos.addScaledVector(this.subVel, dt);

    // Arena & seabed collision clamping
    const radial = Math.hypot(this.subPos.x, this.subPos.z);
    const maxR = this.sector.arenaRadius - 3;
    if (radial > maxR) {
      const s = maxR / radial;
      this.subPos.x *= s;
      this.subPos.z *= s;
    }
    const floor = terrainHeight(this.subPos.x, this.subPos.z, this.sector.id) + 2.6;
    if (this.subPos.y < floor) {
      this.subPos.y = floor;
      if (this.subVel.y < 0) this.subVel.y = 0;
    }
    this.subPos.y = Math.min(28, this.subPos.y);

    // Sync camera, floodlight & volumetric cone
    this.camera.position.copy(this.subPos);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(euler);

    this.spotlight.position.copy(this.subPos);
    this.spotTarget.position.copy(this.subPos).addScaledVector(lookDir, 26);
    this.spotlight.intensity = this.lightsHigh ? 48 : this.silentRunning ? 10 : 20;
    this.lightCone.position.copy(this.subPos);
    this.lightCone.quaternion.copy(this.camera.quaternion);
    (this.lightCone.material as THREE.MeshBasicMaterial).opacity = this.lightsHigh ? 0.055 : 0.015;

    // Acoustic noise & O₂ pressure drain
    const speedRatio = Math.min(1, this.subVel.length() / Math.max(1, this.subStats.thrustSpeed));
    const noise = computeNoiseLevel({
      moving: speedRatio > 0.08,
      speedRatio,
      silentRunning: this.silentRunning,
      lightsHigh: this.lightsHigh,
      sonarSpike: this.sonarSpike,
      noiseReduction: this.subStats.noiseReduction,
    });

    const depthRatio = Math.max(0, Math.min(1, 1 - this.subPos.y / 28));
    const currentDepth = Math.round(this.sector.depthStart + depthRatio * (this.sector.depthFloor - this.sector.depthStart));
    this.oxygen = Math.max(0, this.oxygen - computeOxygenDrain(currentDepth, this.silentRunning) * dt);
    if (this.oxygen <= 0) {
      this.finishDive('no_oxygen');
      return;
    }

    // Update Flares
    for (const fl of this.activeFlares) {
      fl.life -= dt;
      fl.pos.y = Math.max(terrainHeight(fl.pos.x, fl.pos.z, this.sector.id) + 1.2, fl.pos.y - dt * 0.7);
      fl.mesh.position.copy(fl.pos);
      fl.light.position.copy(fl.pos);
      fl.light.intensity = Math.max(0, (fl.life / 11) * 16 * (0.8 + Math.sin(this.elapsed * 22) * 0.2));
      if (fl.life <= 0) {
        this.scene.remove(fl.mesh, fl.light);
      }
    }
    this.activeFlares = this.activeFlares.filter((f) => f.life > 0);

    // Environmental Hazards
    if (this.hitCooldown <= 0) {
      for (const v of this.vents) {
        if (v.pos.distanceTo(this.subPos) < 4.5) {
          this.applyHullDamage(16, 'THERMAL VENT SCORCH!');
          break;
        }
      }
      for (const m of this.mines) {
        if (m.mesh.position.distanceTo(this.subPos) < 3.6) {
          this.applyHullDamage(20, 'VOLTAIC MINE SHOCK!');
          break;
        }
      }
    }

    // Update Apex Predators
    let nearestDist = 999;
    let worstState: PredatorState = 'patrol';
    for (const p of this.predators) {
      if (p.attackCd > 0) p.attackCd -= dt;
      if (p.pingReveal > 0) p.pingReveal = Math.max(0, p.pingReveal - dt * 0.08);
      const distSub = p.pos.distanceTo(this.subPos);
      if (distSub < nearestDist) nearestDist = distSub;

      let flarePos: THREE.Vector3 | null = null;
      let flareDist: number | null = null;
      for (const fl of this.activeFlares) {
        const d = p.pos.distanceTo(fl.pos);
        if (flareDist === null || d < flareDist) {
          flareDist = d;
          flarePos = fl.pos;
        }
      }

      const prevState = p.state;
      p.state =
        this.graceTimer > 0
          ? 'patrol'
          : evaluatePredatorState({
              archetype: this.sector.predatorArchetype,
              distToSub: distSub,
              subNoise: noise,
              lightsHigh: this.lightsHigh,
              sonarSpike: this.sonarSpike,
              distToFlare: flareDist,
            });

      if (p.state === 'chase' && prevState !== 'chase') {
        oceanAudio.playPredatorGroan();
        this.showBanner(`${this.sector.predatorName.toUpperCase()} LOCKED ON!`, 1.8);
      }

      if (p.state === 'chase') worstState = 'chase';
      else if (p.state === 'investigate' && worstState !== 'chase') worstState = 'investigate';
      else if (p.state === 'lured' && worstState === 'patrol') worstState = 'lured';

      const targetPos = new THREE.Vector3();
      let speed = this.sector.predatorSpeed;
      if (p.state === 'lured' && flarePos) {
        targetPos.copy(flarePos);
        speed *= 1.15;
      } else if (p.state === 'chase') {
        targetPos.copy(this.subPos);
        speed *= 1.28;
      } else {
        p.homeAngle += dt * (this.sector.predatorArchetype === 'wyrm' ? 0.34 : 0.22);
        targetPos.set(
          Math.cos(p.homeAngle) * p.orbitRadius,
          p.baseY + Math.sin(this.elapsed * 0.9 + p.homeAngle) * 3.5,
          Math.sin(p.homeAngle) * p.orbitRadius,
        );
        speed *= 0.85;
      }

      const toT = targetPos.clone().sub(p.pos);
      if (toT.length() > 0.5) {
        toT.normalize().multiplyScalar(speed);
        p.vel.lerp(toT, Math.min(1, dt * 2.5));
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        p.mesh.lookAt(p.pos.clone().add(p.vel));
      }

      // Unique per-archetype animations
      if (this.sector.predatorArchetype === 'choir') {
        p.parts[1].rotation.x += dt * 0.8;
        p.parts[2].rotation.y += dt * 1.1;
        p.parts[3].rotation.z -= dt * 0.65;
      } else if (this.sector.predatorArchetype === 'wyrm') {
        p.parts.forEach((seg, idx) => {
          seg.position.x = Math.sin(this.elapsed * 3.4 - idx * 0.7) * (idx * 0.36);
        });
      } else if (this.sector.predatorArchetype === 'medusa') {
        const ring = p.parts[p.parts.length - 1];
        const pulse = 1 + Math.sin(this.elapsed * 2.4) * 0.35;
        ring.scale.set(pulse, pulse, pulse);
      }

      if (distSub < 5.2 && this.hitCooldown <= 0 && p.attackCd <= 0) {
        p.attackCd = 2.0;
        this.applyHullDamage(22 + Math.floor(this.sector.id * 1.2), 'HULL BREACH — DEPLOY FLARE [D]!');
      }
    }

    // Extraction Beacon Visuals
    const counts = this.getObjectivesCounts();
    (this.beaconBeam.material as THREE.MeshBasicMaterial).opacity = counts.ready
      ? 0.22 + Math.sin(this.elapsed * 5) * 0.08
      : 0.04;
    this.beaconGroup.rotation.y += dt * (counts.ready ? 1.8 : 0.4);

    // Periodic HUD broadcast (~12 Hz)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud(noise, currentDepth, worstState, nearestDist);
    }
  }

  private applyHullDamage(amount: number, msg: string): void {
    this.hull = Math.max(0, this.hull - amount);
    this.hitCooldown = 1.1;
    oceanAudio.playHullHit();
    this.showBanner(msg, 1.8);
    if (this.hull <= 0) this.finishDive('hull_breach');
  }

  private pushHud(noise = 10, depth = this.sector.depthStart, worstState: PredatorState = 'patrol', nearestDist = 999): void {
    if (!this.onHud) return;
    const counts = this.getObjectivesCounts();

    let nearPrompt: string | null = null;
    for (const o of this.objectives) {
      if (!o.done && o.pos.distanceTo(this.subPos) < 9.5) {
        nearPrompt = `[E] ${o.kind === 'relay' ? 'ACTIVATE' : 'RECOVER'} ${o.label.toUpperCase()}`;
        break;
      }
    }
    if (!nearPrompt && counts.ready && this.beaconPos.distanceTo(this.subPos) < 13.5) {
      nearPrompt = '[E] DOCK & EXTRACT';
    }

    // Compute rotated radar blips relative to player heading
    const range = this.subStats.sonarRange;
    const cosY = Math.cos(-this.yaw);
    const sinY = Math.sin(-this.yaw);
    const blips: RadarBlip[] = [];
    const addBlip = (pos: THREE.Vector3, kind: RadarBlip['kind'], intensity: number) => {
      const dx = pos.x - this.subPos.x;
      const dz = pos.z - this.subPos.z;
      const d = Math.hypot(dx, dz);
      if (d > range) return;
      const rx = (dx * cosY - dz * sinY) / range;
      const ry = (dx * sinY + dz * cosY) / range;
      blips.push({ rx, ry, kind, intensity });
    };

    for (const o of this.objectives) {
      if (!o.done) addBlip(o.pos, o.kind, o.pingReveal);
    }
    addBlip(this.beaconPos, 'beacon', counts.ready ? 1 : 0.45);
    for (const p of this.predators) {
      const d = p.pos.distanceTo(this.subPos);
      const vis = Math.max(p.pingReveal, d < 24 ? 0.9 : 0);
      if (vis > 0.1) addBlip(p.pos, 'predator', vis);
    }
    for (const fl of this.activeFlares) addBlip(fl.pos, 'flare', 1);

    const headingDeg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;

    this.onHud({
      sectorId: this.sector.id,
      sectorCode: this.sector.code,
      sectorName: this.sector.name,
      depth,
      headingDeg: Math.round(headingDeg),
      hull: Math.round(this.hull),
      maxHull: this.subStats.maxHull,
      oxygen: Math.round(this.oxygen),
      maxOxygen: this.subStats.maxOxygen,
      noise,
      flares: this.flares,
      maxFlares: this.subStats.maxFlares,
      silentRunning: this.silentRunning,
      lightsHigh: this.lightsHigh,
      sonarCooldownRatio: this.sonarCooldown / this.subStats.sonarCooldown,
      boxesDone: counts.boxesDone,
      boxesTotal: this.sector.targetBlackBoxes,
      samplesDone: counts.samplesDone,
      samplesTotal: this.sector.targetSamples,
      relaysDone: counts.relaysDone,
      relaysTotal: this.sector.targetRelays,
      extractionReady: counts.ready,
      nearPrompt,
      predatorAlert: worstState,
      predatorNearestDist: Math.round(nearestDist),
      predatorName: this.sector.predatorName,
      statusBanner: this.statusBanner,
      blips,
      sonarWaveRatio: this.sonarWave,
      paused: this.paused,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    if (this.mode === 'dive') oceanAudio.stopAmbience();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
