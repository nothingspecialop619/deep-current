import { describe, it, expect } from 'vitest';
import {
  createDefaultSave,
  parseSave,
  isSectorUnlocked,
  completeSector,
  buyUpgrade,
  getUpgradeCost,
  computeSubStats,
} from '../src/core/progression';
import { computeNoiseLevel, evaluatePredatorState, computeOxygenDrain } from '../src/core/acousticSim';
import { SECTORS } from '../src/core/sectors';

describe('Deep Current — Strict Sequential Progression', () => {
  it('only unlocks Sector 1 initially', () => {
    const save = createDefaultSave();
    expect(isSectorUnlocked(save, 1)).toBe(true);
    expect(isSectorUnlocked(save, 2)).toBe(false);
    expect(isSectorUnlocked(save, 10)).toBe(false);
  });

  it('refuses to skip and complete a locked sector', () => {
    const save = createDefaultSave();
    const hacked = completeSector(save, 5, 500, 3, 2);
    expect(hacked.completedSectors).toEqual([]);
    expect(hacked.unlockedSector).toBe(1);
    expect(hacked.credits).toBe(0);
  });

  it('unlocks sectors strictly one by one as cleared', () => {
    let save = createDefaultSave();
    save = completeSector(save, 1, 120, 2, 1);
    expect(isSectorUnlocked(save, 2)).toBe(true);
    expect(isSectorUnlocked(save, 3)).toBe(false);
    expect(save.logsRecovered).toContain(1);
    expect(save.credits).toBe(120);

    save = completeSector(save, 2, 155, 2, 2);
    expect(isSectorUnlocked(save, 3)).toBe(true);
    expect(save.unlockedSector).toBe(3);
  });

  it('recovers cleanly from corrupted save JSON and recomputes legal unlock', () => {
    expect(parseSave('{{{not-json').unlockedSector).toBe(1);
    // Attempting to tamper unlockedSector: 10 without clearing 1..9 is rejected!
    const tampered = parseSave(JSON.stringify({ unlockedSector: 10, completedSectors: [1, 2, 5] }));
    expect(tampered.unlockedSector).toBe(3);
    expect(isSectorUnlocked(tampered, 5)).toBe(false);
  });

  it('handles upgrade purchases accurately', () => {
    let save = { ...createDefaultSave(), credits: 200 };
    const cost0 = getUpgradeCost(0);
    save = buyUpgrade(save, 'hull');
    expect(save.upgrades.hull).toBe(1);
    expect(save.credits).toBe(200 - cost0);
    expect(computeSubStats(save.upgrades).maxHull).toBeGreaterThan(100);
  });
});

describe('Deep Current — Acoustic Stealth & Predator AI', () => {
  it('silent running dramatically reduces acoustic noise', () => {
    const loud = computeNoiseLevel({ moving: true, speedRatio: 1, silentRunning: false, lightsHigh: true, sonarSpike: 0, noiseReduction: 0 });
    const quiet = computeNoiseLevel({ moving: true, speedRatio: 1, silentRunning: true, lightsHigh: false, sonarSpike: 0, noiseReduction: 0 });
    expect(quiet).toBeLessThan(loud * 0.45);
  });

  it('blind stalker chases sonar spikes while ignoring dark quiet drifting', () => {
    expect(
      evaluatePredatorState({ archetype: 'stalker', distToSub: 45, subNoise: 12, lightsHigh: true, sonarSpike: 0, distToFlare: null }),
    ).toBe('patrol');
    expect(
      evaluatePredatorState({ archetype: 'stalker', distToSub: 45, subNoise: 80, lightsHigh: false, sonarSpike: 0.9, distToFlare: null }),
    ).toBe('chase');
  });

  it('flares reliably lure predators away', () => {
    expect(
      evaluatePredatorState({ archetype: 'choir', distToSub: 20, subNoise: 95, lightsHigh: true, sonarSpike: 1, distToFlare: 18 }),
    ).toBe('lured');
  });

  it('oxygen drain increases with ocean depth', () => {
    expect(computeOxygenDrain(3500, false)).toBeGreaterThan(computeOxygenDrain(100, false));
    expect(computeOxygenDrain(1000, true)).toBeGreaterThan(computeOxygenDrain(1000, false));
  });

  it('defines all 10 distinct ocean sectors', () => {
    expect(SECTORS.length).toBe(10);
    expect(new Set(SECTORS.map((s) => s.predatorName)).size).toBe(10);
  });
});
