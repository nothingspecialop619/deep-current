import React from 'react';
import {
  Radio,
  VolumeX,
  Volume2,
  Sun,
  Flame,
  Hand,
  Pause,
  Play,
  ArrowUp,
  ArrowDown,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import type { HudSnapshot } from '../engine/OceanEngine';
import { SonarDial } from './SonarDial';

interface Props {
  hud: HudSnapshot;
  soundOn: boolean;
  onToggleSound: () => void;
  onSonar: () => void;
  onSilent: () => void;
  onLights: () => void;
  onFlare: () => void;
  onInteract: () => void;
  onPause: () => void;
  onAbort: () => void;
  onTouchMove: (x: number, y: number, vert: number) => void;
}

export const CockpitHud: React.FC<Props> = ({
  hud,
  soundOn,
  onToggleSound,
  onSonar,
  onSilent,
  onLights,
  onFlare,
  onInteract,
  onPause,
  onAbort,
  onTouchMove,
}) => {
  const hullPct = Math.round((hud.hull / Math.max(1, hud.maxHull)) * 100);
  const oxyPct = Math.round((hud.oxygen / Math.max(1, hud.maxOxygen)) * 100);
  const alertClass =
    hud.predatorAlert === 'chase'
      ? 'border-breach/80 bg-breach/20 text-breach'
      : hud.predatorAlert === 'investigate'
        ? 'border-brass/70 bg-brass/15 text-brass'
        : hud.predatorAlert === 'lured'
          ? 'border-sonar/70 bg-sonar/15 text-sonar'
          : 'border-sonar/30 text-ivory/70';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Subtle curved viewport shadow */}
      <div className="absolute inset-0 dc-viewport-vignette" />

      {/* Top Strip: Compass + Objectives + Utility Buttons */}
      <div className="relative z-10 flex items-start justify-between gap-2 p-3 sm:p-5">
        <div className="dc-glass rounded-xl px-3.5 py-2 text-[11px] space-y-1 max-w-[260px]">
          <div className="flex items-center gap-2 text-brass font-bold tracking-wider">
            <span>{hud.sectorCode}</span>
            <span className="text-ivory/80 font-normal truncate">{hud.sectorName}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-ivory/80">
            <span>BOX {hud.boxesDone}/{hud.boxesTotal}</span>
            <span>BIO {hud.samplesDone}/{hud.samplesTotal}</span>
            <span>RLY {hud.relaysDone}/{hud.relaysTotal}</span>
          </div>
          {hud.extractionReady && (
            <div className="text-[10px] text-sonar font-bold tracking-wider animate-pulse">
              ▲ EXTRACTION BEACON ACTIVE
            </div>
          )}
        </div>

        {/* Center Heading + Threat Badge */}
        <div className="hidden sm:flex flex-col items-center gap-1.5">
          <div className="dc-glass rounded-full px-4 py-1 text-[11px] font-semibold tracking-[0.22em] text-ivory">
            HDG {String(hud.headingDeg).padStart(3, '0')}° • {hud.depth}M
          </div>
          <div className={`rounded-full border px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest backdrop-blur ${alertClass}`}>
            {hud.predatorAlert === 'chase' && <AlertTriangle className="w-3 h-3 inline mr-1" />}
            {hud.predatorAlert === 'patrol'
              ? `CONTACT CLEAR • ${hud.predatorNearestDist}M`
              : `${hud.predatorAlert.toUpperCase()} • ${hud.predatorName}`}
          </div>
        </div>

        {/* Top-Right Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button type="button" onClick={onToggleSound} className="dc-ghost-btn rounded-full p-2" aria-label="Toggle Sound">
            {soundOn ? <Volume2 className="w-4 h-4 text-sonar" /> : <VolumeX className="w-4 h-4 opacity-60" />}
          </button>
          <button type="button" onClick={onPause} className="dc-ghost-btn rounded-full p-2" aria-label="Pause Dive">
            {hud.paused ? <Play className="w-4 h-4 text-brass" /> : <Pause className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onAbort} className="dc-ghost-btn rounded-full p-2" aria-label="Abort Dive">
            <LogOut className="w-4 h-4 text-breach" />
          </button>
        </div>
      </div>

      {/* Center Status Banner & Interact Prompt */}
      <div className="relative z-10 flex flex-col items-center gap-2 px-4">
        {hud.statusBanner && (
          <div className="dc-glass rounded-full px-5 py-1.5 text-[11px] font-bold tracking-[0.18em] text-brass uppercase">
            {hud.statusBanner}
          </div>
        )}
        {hud.nearPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto dc-brass-btn rounded-full px-6 py-2 text-xs tracking-wider uppercase flex items-center gap-2"
          >
            <Hand className="w-4 h-4" />
            {hud.nearPrompt}
          </button>
        )}
      </div>

      {/* Bottom Strip: Telemetry Gauges + Touch Nav + Radar */}
      <div className="relative z-10 flex items-end justify-between gap-2 p-3 sm:p-5">
        {/* Left Gauges */}
        <div className="flex flex-col gap-2">
          <div className="dc-glass rounded-xl p-3 w-48 sm:w-56 space-y-2 text-[10px]">
            <div>
              <div className="flex justify-between mb-0.5">
                <span className="text-ivory/70">HULL</span>
                <span className={hullPct < 35 ? 'text-breach font-bold' : 'text-ivory'}>{hullPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-abyss/80 overflow-hidden">
                <div className={`h-full transition-all ${hullPct < 35 ? 'bg-breach' : 'bg-brass'}`} style={{ width: `${hullPct}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-0.5">
                <span className="text-ivory/70">O₂ RESERVE</span>
                <span className={oxyPct < 25 ? 'text-breach font-bold' : 'text-sonar'}>{oxyPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-abyss/80 overflow-hidden">
                <div className={`h-full transition-all ${oxyPct < 25 ? 'bg-breach' : 'bg-sonar'}`} style={{ width: `${oxyPct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-0.5 border-t border-ivory/10">
              <span className="text-ivory/70">NOISE {hud.noise}dB</span>
              <span className="text-brass font-bold">DEPTH {hud.depth}M</span>
            </div>
            <div className="text-[9px] text-ivory/50 pt-0.5">
              ↑↓←→ Move/Steer • Space/Shift Up/Dn
            </div>
          </div>

          {/* Mobile Touch Thrust Cluster */}
          <div className="pointer-events-auto flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, 1, 0)}
              onTouchEnd={() => onTouchMove(0, 0, 0)}
              className="dc-ghost-btn rounded-lg px-3 py-2 text-xs font-bold"
              aria-label="Thrust Forward"
            >
              FWD
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, 0, 1)}
              onTouchEnd={() => onTouchMove(0, 0, 0)}
              className="dc-ghost-btn rounded-lg p-2"
              aria-label="Ascend"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, 0, -1)}
              onTouchEnd={() => onTouchMove(0, 0, 0)}
              className="dc-ghost-btn rounded-lg p-2"
              aria-label="Descend"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Tactical [W/A/S/D] Instruments + 360° Sonar Dial */}
        <div className="flex items-end gap-3">
          <div className="pointer-events-auto grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onSonar}
              disabled={hud.sonarCooldownRatio > 0}
              className="dc-ghost-btn rounded-xl px-3 py-2 text-[10px] font-bold flex items-center gap-1.5 disabled:opacity-45"
              aria-label="Active Sonar Ping"
            >
              <Radio className="w-3.5 h-3.5 text-sonar" /> PING [W]
            </button>
            <button
              type="button"
              onClick={onSilent}
              className={`rounded-xl px-3 py-2 text-[10px] font-bold border flex items-center gap-1.5 transition ${
                hud.silentRunning ? 'bg-sonar/20 border-sonar text-sonar' : 'dc-ghost-btn'
              }`}
              aria-label="Toggle Silent Running"
            >
              <VolumeX className="w-3.5 h-3.5" /> SILENT [A]
            </button>
            <button
              type="button"
              onClick={onLights}
              className={`rounded-xl px-3 py-2 text-[10px] font-bold border flex items-center gap-1.5 transition ${
                hud.lightsHigh ? 'bg-brass/20 border-brass text-brass' : 'dc-ghost-btn'
              }`}
              aria-label="Toggle Floodlight Beam"
            >
              <Sun className="w-3.5 h-3.5" /> BEAM [S]
            </button>
            <button
              type="button"
              onClick={onFlare}
              disabled={hud.flares <= 0}
              className="dc-ghost-btn rounded-xl px-3 py-2 text-[10px] font-bold flex items-center gap-1.5 disabled:opacity-40"
              aria-label="Deploy Thermal Flare"
            >
              <Flame className="w-3.5 h-3.5 text-brass" /> FLARE {hud.flares} [D]
            </button>
          </div>

          <SonarDial blips={hud.blips} waveRatio={hud.sonarWaveRatio} alert={hud.predatorAlert} />
        </div>
      </div>

      {/* Pause Overlay */}
      {hud.paused && (
        <div className="pointer-events-auto absolute inset-0 z-30 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="dc-glass max-w-sm w-full rounded-2xl p-6 text-center space-y-4">
            <div className="text-[11px] uppercase tracking-[0.26em] text-brass">Dive Suspended</div>
            <h2 className="font-display text-2xl font-bold">{hud.sectorCode} — {hud.sectorName}</h2>
            <p className="text-[11px] text-ivory/75 leading-relaxed">
              Arrows move &amp; steer • Drag mouse to look • Space/Shift ascend &amp; descend • [W] Sonar • [A] Silent • [S] Beam • [D] Flare • [E] Interact
            </p>
            <div className="flex justify-center gap-3 pt-1">
              <button type="button" onClick={onPause} className="dc-brass-btn rounded-full px-6 py-2 text-xs uppercase">Resume</button>
              <button type="button" onClick={onAbort} className="dc-ghost-btn rounded-full px-5 py-2 text-xs uppercase">Surface</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
