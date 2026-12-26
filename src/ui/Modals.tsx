import React from 'react';
import { Lock, CheckCircle2, X, Radio, Shield, Wind, Compass, Flame, Zap } from 'lucide-react';
import { SECTORS, ENDINGS } from '../core/sectors';
import {
  isSectorUnlocked,
  getUpgradeCost,
  MAX_UPGRADE_LEVEL,
  type SaveStateV1,
  type UpgradeKey,
} from '../core/progression';

export const SectorChartModal: React.FC<{
  save: SaveStateV1;
  onClose: () => void;
  onDive: (sectorId: number) => void;
}> = ({ save, onClose, onDive }) => (
  <div className="fixed inset-0 z-40 bg-abyss/80 backdrop-blur-md flex items-center justify-center p-4">
    <div className="dc-glass max-w-4xl w-full max-h-[88vh] rounded-2xl p-6 flex flex-col">
      <div className="flex items-center justify-between border-b border-ivory/15 pb-3 mb-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.26em] text-sonar">Hadal Bathymetric Chart</div>
          <h2 className="font-display text-2xl font-bold">10 Ocean Sectors (Strict Sequential Unlock)</h2>
        </div>
        <button type="button" onClick={onClose} className="dc-ghost-btn rounded-full p-2" aria-label="Close chart">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="overflow-y-auto grid sm:grid-cols-2 gap-3 pr-1">
        {SECTORS.map((s) => {
          const unlocked = isSectorUnlocked(save, s.id);
          const cleared = save.completedSectors.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              disabled={!unlocked}
              onClick={() => onDive(s.id)}
              className={`text-left rounded-xl border p-4 transition flex flex-col gap-2 ${
                unlocked
                  ? 'border-sonar/35 bg-trench/70 hover:border-brass hover:bg-bulkhead/60'
                  : 'border-ivory/10 bg-abyss/60 opacity-55 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-widest text-brass">
                  {s.code} • {s.depthStart}M–{s.depthFloor}M
                </span>
                {cleared ? (
                  <CheckCircle2 className="w-4 h-4 text-sonar" />
                ) : !unlocked ? (
                  <Lock className="w-4 h-4 text-ivory/50" />
                ) : (
                  <Compass className="w-4 h-4 text-brass" />
                )}
              </div>
              <div className="font-display text-lg font-bold">{s.name}</div>
              <p className="text-[11px] text-ivory/70 leading-relaxed">
                {unlocked ? s.missionBrief : `Locked — complete Sector ${s.id - 1} to clear descent pressure clearance.`}
              </p>
              <div className="flex items-center justify-between text-[10px] pt-1 border-t border-ivory/10 text-ivory/60">
                <span>Apex: {unlocked ? s.predatorName : 'Classified'}</span>
                <span>+{s.salvageBonus} CR</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

const UPGRADE_META: { key: UpgradeKey; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'hull', label: 'Titanium Hull Plating', desc: '+28 Max Hull Integrity per tier', icon: Shield },
  { key: 'oxygen', label: 'Closed-Loop O₂ Scrubber', desc: '+26 Max Oxygen Reserve per tier', icon: Wind },
  { key: 'sonar', label: 'Hydrophone Array', desc: '+11m Sonar Range & faster ping cooldown', icon: Radio },
  { key: 'drive', label: 'Silent Magneto Drive', desc: 'Faster thrust & -12% acoustic noise per tier', icon: Zap },
  { key: 'flares', label: 'Thermal Flare Rack', desc: '+1 Decoy Flare carried per dive', icon: Flame },
];

export const RefitBayModal: React.FC<{
  save: SaveStateV1;
  onBuy: (key: UpgradeKey) => void;
  onClose: () => void;
}> = ({ save, onBuy, onClose }) => (
  <div className="fixed inset-0 z-40 bg-abyss/80 backdrop-blur-md flex items-center justify-center p-4">
    <div className="dc-glass max-w-2xl w-full rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-ivory/15 pb-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.26em] text-brass">Bathyscaphe Drydock</div>
          <h2 className="font-display text-2xl font-bold">Refit Bay • {save.credits} CR</h2>
        </div>
        <button type="button" onClick={onClose} className="dc-ghost-btn rounded-full p-2" aria-label="Close refit bay">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="space-y-2.5">
        {UPGRADE_META.map(({ key, label, desc, icon: Icon }) => {
          const lvl = save.upgrades[key];
          const cost = getUpgradeCost(lvl);
          const maxed = lvl >= MAX_UPGRADE_LEVEL;
          return (
            <div key={key} className="rounded-xl border border-ivory/15 bg-abyss/50 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="w-5 h-5 text-sonar shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{label} <span className="text-brass text-xs">Lv.{lvl}/{MAX_UPGRADE_LEVEL}</span></div>
                  <div className="text-[11px] text-ivory/65">{desc}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={maxed || save.credits < cost}
                onClick={() => onBuy(key)}
                className="dc-brass-btn rounded-full px-4 py-1.5 text-[11px] disabled:opacity-35 shrink-0"
              >
                {maxed ? 'MAX' : `${cost} CR`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

export const CrewLogModal: React.FC<{ save: SaveStateV1; onClose: () => void }> = ({ save, onClose }) => (
  <div className="fixed inset-0 z-40 bg-abyss/80 backdrop-blur-md flex items-center justify-center p-4">
    <div className="dc-glass max-w-3xl w-full max-h-[86vh] rounded-2xl p-6 flex flex-col">
      <div className="flex items-center justify-between border-b border-ivory/15 pb-3 mb-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.26em] text-brass">Station Hadal-07 Archive</div>
          <h2 className="font-display text-2xl font-bold">Recovered Crew Transcripts ({save.logsRecovered.length}/{SECTORS.length})</h2>
        </div>
        <button type="button" onClick={onClose} className="dc-ghost-btn rounded-full p-2" aria-label="Close logs">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="overflow-y-auto space-y-3 pr-1">
        {SECTORS.map((s) => {
          const found = save.logsRecovered.includes(s.id);
          return (
            <div key={s.id} className={`rounded-xl border p-4 ${found ? 'border-brass/35 bg-trench/55' : 'border-ivory/10 bg-abyss/50 opacity-55'}`}>
              <div className="flex items-center justify-between text-[10px] tracking-widest uppercase text-brass mb-1">
                <span>{found ? s.logTitle : `Tape ${String(s.id).padStart(2, '0')} — Encrypted`}</span>
                <span>{found ? s.logTimestamp : `Clear ${s.code}`}</span>
              </div>
              {found ? (
                <>
                  <div className="text-[11px] text-sonar mb-1.5">{s.logSpeaker}</div>
                  <p className="font-log italic text-base text-ivory/90 leading-relaxed">“{s.logBody}”</p>
                </>
              ) : (
                <p className="text-xs text-ivory/50">Recover this sector’s black box and extract safely to decrypt.</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

export const EndingModal: React.FC<{
  chosen: string | null;
  onChoose: (id: 'broadcast' | 'seal' | 'descend') => void;
  onClose: () => void;
}> = ({ chosen, onChoose, onClose }) => {
  const active = ENDINGS.find((e) => e.id === chosen);
  return (
    <div className="fixed inset-0 z-50 bg-abyss/88 backdrop-blur-md flex items-center justify-center p-4">
      <div className="dc-glass max-w-2xl w-full rounded-2xl p-7 space-y-5 text-center">
        {!active ? (
          <>
            <div className="text-[11px] uppercase tracking-[0.28em] text-sonar">Sector 10 • Console Unlocked</div>
            <h2 className="font-display text-3xl font-bold">The Hadal Vault Awaits Your Command</h2>
            <p className="font-log italic text-base text-ivory/85">
              Every relay hums in harmonic phase beneath 3,800 meters of ocean. Choose what returns to the surface.
            </p>
            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              <button type="button" onClick={() => onChoose('broadcast')} className="rounded-xl border border-sonar/45 bg-trench/70 p-4 hover:border-sonar transition text-left space-y-1">
                <div className="text-xs font-bold text-sonar uppercase">Broadcast</div>
                <div className="text-[11px] text-ivory/75">Transmit the Choir to every hydrophone on Earth.</div>
              </button>
              <button type="button" onClick={() => onChoose('seal')} className="rounded-xl border border-brass/45 bg-trench/70 p-4 hover:border-brass transition text-left space-y-1">
                <div className="text-xs font-bold text-brass uppercase">Seal Faultline</div>
                <div className="text-[11px] text-ivory/75">Detonate Vance’s charges and bury the secret.</div>
              </button>
              <button type="button" onClick={() => onChoose('descend')} className="rounded-xl border border-ivory/40 bg-trench/70 p-4 hover:border-ivory transition text-left space-y-1">
                <div className="text-xs font-bold text-ivory uppercase">Descend Alone</div>
                <div className="text-[11px] text-ivory/75">Cut the tether and enter the singing fissure.</div>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="text-[11px] uppercase tracking-[0.28em] text-brass">{active.subtitle}</div>
            <h2 className="font-display text-3xl font-bold">{active.title}</h2>
            <p className="font-log italic text-lg text-ivory/90 leading-relaxed">{active.summary}</p>
            <button type="button" onClick={onClose} className="dc-brass-btn rounded-full px-8 py-2.5 text-xs uppercase tracking-wider">
              Return to Surface Console
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export const LegalModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-abyss/85 backdrop-blur-md flex items-center justify-center p-4">
    <div className="dc-glass max-w-lg w-full rounded-2xl p-6 space-y-4 text-xs text-ivory/80 leading-relaxed">
      <div className="flex items-center justify-between border-b border-ivory/15 pb-2">
        <h2 className="font-display text-xl font-bold text-ivory">Privacy &amp; Terms</h2>
        <button type="button" onClick={onClose} className="dc-ghost-btn rounded-full p-1.5" aria-label="Close legal"><X className="w-4 h-4" /></button>
      </div>
      <p><strong>100% Free Original Game.</strong> Deep Current uses no real-money payments or loot boxes. Progress saves locally in your browser; optional Google Sign-In stores your game save only in our protected Supabase cloud table.</p>
      <p><strong>Advertising:</strong> Supported by Google AdSense (<code>ca-pub-4793531689525873</code>). Ads are never shown during active diving or predator chases.</p>
      <p><strong>Originality:</strong> All 3D geometry, shaders, story transcripts, and synthesized Web Audio soundscapes are original works generated for Deep Current.</p>
    </div>
  </div>
);
