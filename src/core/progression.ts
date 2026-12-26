import { SECTORS } from './sectors';

export type UpgradeKey = 'hull' | 'oxygen' | 'sonar' | 'drive' | 'flares';

export interface Upgrades {
  hull: number;
  oxygen: number;
  sonar: number;
  drive: number;
  flares: number;
}

export interface SaveStateV1 {
  schemaVersion: 1;
  unlockedSector: number;
  completedSectors: number[];
  lastSector: number;
  credits: number;
  logsRecovered: number[];
  endingsSeen: string[];
  totalSamples: number;
  totalBlackBoxes: number;
  upgrades: Upgrades;
}

export const SAVE_STORAGE_KEY = 'deep_current_save_v1';
export const MAX_UPGRADE_LEVEL = 5;

export function createDefaultSave(): SaveStateV1 {
  return {
    schemaVersion: 1,
    unlockedSector: 1,
    completedSectors: [],
    lastSector: 1,
    credits: 0,
    logsRecovered: [],
    endingsSeen: [],
    totalSamples: 0,
    totalBlackBoxes: 0,
    upgrades: { hull: 0, oxygen: 0, sonar: 0, drive: 0, flares: 0 },
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

/** Safely validates & migrates corrupted or partial save blobs without throwing. */
export function parseSave(raw: string | null): SaveStateV1 {
  const base = createDefaultSave();
  if (!raw) return base;
  try {
    const obj = JSON.parse(raw) as Partial<SaveStateV1>;
    if (!obj || typeof obj !== 'object') return base;

    const completedRaw = Array.isArray(obj.completedSectors) ? obj.completedSectors : [];
    const completed = Array.from(
      new Set(completedRaw.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= SECTORS.length)),
    ).sort((a, b) => a - b);

    // Strictly derive max legitimately unlocked sector from actually completed sectors!
    let strictUnlocked = 1;
    for (let s = 1; s < SECTORS.length; s++) {
      if (completed.includes(s)) strictUnlocked = s + 1;
      else break;
    }

    const up = obj.upgrades && typeof obj.upgrades === 'object' ? obj.upgrades : ({} as Partial<Upgrades>);
    const logsRaw = Array.isArray(obj.logsRecovered) ? obj.logsRecovered : [];
    const endingsRaw = Array.isArray(obj.endingsSeen) ? obj.endingsSeen : [];

    return {
      schemaVersion: 1,
      unlockedSector: strictUnlocked,
      completedSectors: completed,
      lastSector: clampInt(obj.lastSector, 1, strictUnlocked, 1),
      credits: clampInt(obj.credits, 0, 999999, 0),
      logsRecovered: Array.from(new Set(logsRaw.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= SECTORS.length))),
      endingsSeen: Array.from(new Set(endingsRaw.filter((e): e is string => typeof e === 'string'))),
      totalSamples: clampInt(obj.totalSamples, 0, 99999, 0),
      totalBlackBoxes: clampInt(obj.totalBlackBoxes, 0, 99999, 0),
      upgrades: {
        hull: clampInt(up.hull, 0, MAX_UPGRADE_LEVEL, 0),
        oxygen: clampInt(up.oxygen, 0, MAX_UPGRADE_LEVEL, 0),
        sonar: clampInt(up.sonar, 0, MAX_UPGRADE_LEVEL, 0),
        drive: clampInt(up.drive, 0, MAX_UPGRADE_LEVEL, 0),
        flares: clampInt(up.flares, 0, MAX_UPGRADE_LEVEL, 0),
      },
    };
  } catch {
    return base;
  }
}

export function loadSave(): SaveStateV1 {
  try {
    return parseSave(localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(state: SaveStateV1): SaveStateV1 {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return state;
}

/** Strict sequential lock: Sector N only opens if Sector N-1 is actually completed. */
export function isSectorUnlocked(save: SaveStateV1, sectorId: number): boolean {
  if (sectorId <= 1) return true;
  if (sectorId > SECTORS.length) return false;
  return save.completedSectors.includes(sectorId - 1);
}

/** Marks a sector completed ONLY if it was already legally unlocked. */
export function completeSector(
  save: SaveStateV1,
  sectorId: number,
  bonusCredits: number,
  samples: number,
  blackBoxes: number,
): SaveStateV1 {
  if (!isSectorUnlocked(save, sectorId)) return save;
  const completedSet = new Set(save.completedSectors);
  const firstClear = !completedSet.has(sectorId);
  completedSet.add(sectorId);
  const completed = Array.from(completedSet).sort((a, b) => a - b);

  let strictUnlocked = 1;
  for (let s = 1; s < SECTORS.length; s++) {
    if (completed.includes(s)) strictUnlocked = s + 1;
    else break;
  }

  const logs = new Set(save.logsRecovered);
  logs.add(sectorId);

  return {
    ...save,
    completedSectors: completed,
    unlockedSector: strictUnlocked,
    lastSector: Math.min(SECTORS.length, sectorId + 1 <= strictUnlocked ? sectorId + 1 : sectorId),
    credits: save.credits + Math.round(firstClear ? bonusCredits : bonusCredits * 0.45),
    logsRecovered: Array.from(logs).sort((a, b) => a - b),
    totalSamples: save.totalSamples + Math.max(0, samples),
    totalBlackBoxes: save.totalBlackBoxes + Math.max(0, blackBoxes),
  };
}

export function getUpgradeCost(currentLevel: number): number {
  return Math.round(90 * Math.pow(1.65, currentLevel));
}

export function buyUpgrade(save: SaveStateV1, key: UpgradeKey): SaveStateV1 {
  const cur = save.upgrades[key];
  if (cur >= MAX_UPGRADE_LEVEL) return save;
  const cost = getUpgradeCost(cur);
  if (save.credits < cost) return save;
  return {
    ...save,
    credits: save.credits - cost,
    upgrades: { ...save.upgrades, [key]: cur + 1 },
  };
}

export function computeSubStats(upgrades: Upgrades) {
  return {
    maxHull: 100 + upgrades.hull * 28,
    maxOxygen: 100 + upgrades.oxygen * 26,
    sonarRange: 44 + upgrades.sonar * 11,
    sonarCooldown: Math.max(2.0, 4.4 - upgrades.sonar * 0.42),
    thrustSpeed: 13.5 + upgrades.drive * 1.9,
    noiseReduction: upgrades.drive * 0.12,
    maxFlares: 3 + upgrades.flares * 1,
  };
}
