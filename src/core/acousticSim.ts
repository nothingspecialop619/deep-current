import type { PredatorArchetype } from './sectors';

export interface AcousticInput {
  moving: boolean;
  speedRatio: number; // 0..1
  silentRunning: boolean;
  lightsHigh: boolean;
  sonarSpike: number; // 0..1 decaying after active ping
  noiseReduction: number; // 0..0.6 from Silent Drive upgrade
}

/** Computes current acoustic visibility (0..100) emitted by the bathyscaphe. */
export function computeNoiseLevel(inp: AcousticInput): number {
  let noise = inp.moving ? 26 + inp.speedRatio * 34 : 8;
  if (inp.lightsHigh) noise += 8;
  if (inp.silentRunning) noise *= 0.36;
  noise *= Math.max(0.4, 1 - inp.noiseReduction);
  noise += inp.sonarSpike * 72;
  return Math.max(2, Math.min(100, Math.round(noise)));
}

export type PredatorState = 'patrol' | 'investigate' | 'chase' | 'lured';

export interface PredatorEvalInput {
  archetype: PredatorArchetype;
  distToSub: number;
  subNoise: number;
  lightsHigh: boolean;
  sonarSpike: number;
  distToFlare: number | null;
}

/** Pure detection evaluation — each archetype reacts differently to sound, light & flares! */
export function evaluatePredatorState(inp: PredatorEvalInput): PredatorState {
  if (inp.distToFlare !== null && inp.distToFlare < 38) {
    return 'lured';
  }

  switch (inp.archetype) {
    case 'stalker':
      // Blind hunter: ignores floodlight, rushes aggressively on sonar spikes & loud thrust.
      if (inp.sonarSpike > 0.35 && inp.distToSub < 58) return 'chase';
      if (inp.subNoise > 52 && inp.distToSub < 34) return 'chase';
      if (inp.subNoise > 28 && inp.distToSub < 42) return 'investigate';
      return 'patrol';

    case 'angler':
      // Drawn strongly to high beams!
      if (inp.lightsHigh && inp.distToSub < 36) return 'chase';
      if (inp.distToSub < 19) return 'chase';
      if (inp.subNoise > 44 && inp.distToSub < 30) return 'investigate';
      return 'patrol';

    case 'wyrm':
      // Wide territorial patrol; reacts to proximity or bright/loud disturbances.
      if (inp.distToSub < 26) return 'chase';
      if (inp.subNoise > 58 && inp.distToSub < 42) return 'investigate';
      return 'patrol';

    case 'medusa':
      // Drifts gently, locks on only when close or startled by loud sonar pulse.
      if (inp.distToSub < 21 || (inp.sonarSpike > 0.5 && inp.distToSub < 30)) return 'chase';
      return 'patrol';

    case 'choir':
      // Final sector multi-sense apex entity.
      if (inp.sonarSpike > 0.25 && inp.distToSub < 64) return 'chase';
      if ((inp.lightsHigh || inp.subNoise > 42) && inp.distToSub < 40) return 'chase';
      if (inp.distToSub < 50) return 'investigate';
      return 'patrol';
  }
}

/** Calculates O₂ drain per second based on depth pressure & Silent Running. */
export function computeOxygenDrain(depthMeters: number, silentRunning: boolean): number {
  const depthFactor = 1 + Math.min(1.6, depthMeters / 2600);
  const base = silentRunning ? 1.55 : 0.92;
  return base * depthFactor;
}
