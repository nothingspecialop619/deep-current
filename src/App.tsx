import { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Map, Wrench, BookOpen, Volume2, VolumeX } from 'lucide-react';
import { OceanEngine, type HudSnapshot, type DiveResult } from './engine/OceanEngine';
import { oceanAudio } from './engine/audio';
import {
  loadSave,
  persistSave,
  isSectorUnlocked,
  completeSector,
  buyUpgrade,
  type SaveStateV1,
  type UpgradeKey,
} from './core/progression';
import { getSector, SECTORS } from './core/sectors';
import { pushCloudSave, supabase } from './lib/cloudSave';
import { CockpitHud } from './ui/CockpitHud';
import { GoogleSaveButton } from './ui/GoogleSaveButton';
import { SectorChartModal, RefitBayModal, CrewLogModal, EndingModal, LegalModal } from './ui/Modals';

type ModalKind = 'none' | 'chart' | 'refit' | 'logs' | 'ending' | 'legal';

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OceanEngine | null>(null);

  const [save, setSave] = useState<SaveStateV1>(() => loadSave());
  const [activeSector, setActiveSector] = useState<number | null>(null);
  const [diveNonce, setDiveNonce] = useState(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [modal, setModal] = useState<ModalKind>('none');
  const [soundOn, setSoundOn] = useState(true);
  const [lastResult, setLastResult] = useState<DiveResult | null>(null);
  const [chosenEnding, setChosenEnding] = useState<string | null>(null);

  const commitSave = useCallback((next: SaveStateV1) => {
    persistSave(next);
    setSave(next);
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) pushCloudSave(data.user, next).catch(() => {});
    });
  }, []);

  const launchSector = useCallback(
    (sectorId: number) => {
      if (!isSectorUnlocked(save, sectorId)) return; // Strict sequential lock enforced here too!
      setModal('none');
      setLastResult(null);
      setActiveSector(sectorId);
      setDiveNonce((n) => n + 1);
    },
    [save],
  );

  // Mount Three.js scene (either live showcase OR active dive!)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const eng = new OceanEngine({
      container: el,
      sectorId: activeSector ?? Math.min(3, save.unlockedSector),
      mode: activeSector ? 'dive' : 'showcase',
      upgrades: save.upgrades,
      onHud: activeSector ? (snap) => setHud(snap) : undefined,
      onFinish: activeSector
        ? (res) => {
            setLastResult(res);
            if (res.outcome === 'extracted') {
              const sec = getSector(res.sectorId);
              const next = completeSector(save, res.sectorId, sec.salvageBonus + res.samples * 25 + res.blackBoxes * 45, res.samples, res.blackBoxes);
              commitSave(next);
              if (res.sectorId === SECTORS.length) {
                setActiveSector(null);
                setHud(null);
                setChosenEnding(null);
                setModal('ending');
              }
            }
          }
        : undefined,
    });
    engineRef.current = eng;

    return () => {
      eng.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSector, diveNonce]);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      oceanAudio.setEnabled(next);
      return next;
    });
  };

  const handleBuyUpgrade = (key: UpgradeKey) => {
    commitSave(buyUpgrade(save, key));
  };

  const handleChooseEnding = (id: 'broadcast' | 'seal' | 'descend') => {
    setChosenEnding(id);
    const endings = Array.from(new Set([...save.endingsSeen, id]));
    commitSave({ ...save, endingsSeen: endings });
  };

  const currentBestSector = getSector(save.unlockedSector);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-abyss select-none">
      {/* Real-time 3D WebGL Ocean Canvas */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* MENU / SHOWCASE OVERLAY (Zero SaaS navbar!) */}
      {!activeSector && (
        <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-8">
          {/* Subtle top instrument header */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img src="/logo.svg" alt="Deep Current" className="w-9 h-9" />
              <div>
                <div className="font-display text-sm font-bold tracking-[0.2em] leading-none">DEEP CURRENT</div>
                <div className="text-[10px] text-sonar/80 tracking-[0.22em]">HADAL-07 • 3D WEBGL</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <GoogleSaveButton save={save} onCloudLoaded={(next) => { persistSave(next); setSave(next); }} />
              <button type="button" onClick={toggleSound} className="dc-ghost-btn rounded-full p-2" aria-label="Toggle Sound">
                {soundOn ? <Volume2 className="w-4 h-4 text-sonar" /> : <VolumeX className="w-4 h-4 opacity-60" />}
              </button>
            </div>
          </header>

          {/* Center-Left Floating Maritime Title */}
          <div className="max-w-xl space-y-5 my-auto">
            <div className="inline-flex items-center gap-2 rounded-full border border-sonar/35 bg-abyss/55 px-3.5 py-1 text-[10px] uppercase tracking-[0.28em] text-sonar backdrop-blur">
              <span>10 Sectors • 3,800M Depth • 3 Endings</span>
            </div>
            <h1 className="font-display text-5xl sm:text-7xl font-extrabold tracking-tight leading-[0.95] text-ivory drop-shadow-[0_10px_30px_rgba(0,0,0,0.65)]">
              DEEP<br />CURRENT
            </h1>
            <p className="font-log italic text-lg sm:text-xl text-ivory/85 max-w-md leading-relaxed drop-shadow">
              Every sonar ping reveals what sleeps in the dark — and tells it exactly where you are.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => launchSector(save.unlockedSector)}
                className="dc-brass-btn rounded-full px-7 py-3.5 text-xs sm:text-sm uppercase tracking-wider flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Dive {currentBestSector.code}: {currentBestSector.name}
              </button>
              <button type="button" onClick={() => setModal('chart')} className="dc-ghost-btn rounded-full px-5 py-3 text-xs uppercase tracking-wider flex items-center gap-2">
                <Map className="w-4 h-4 text-sonar" /> Sector Chart
              </button>
            </div>
          </div>

          {/* Bottom Console Strip */}
          <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-ivory/15">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setModal('refit')} className="dc-ghost-btn rounded-full px-4 py-1.5 text-[11px] flex items-center gap-2">
                <Wrench className="w-3.5 h-3.5 text-brass" /> Refit Bay ({save.credits} CR)
              </button>
              <button type="button" onClick={() => setModal('logs')} className="dc-ghost-btn rounded-full px-4 py-1.5 text-[11px] flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-sonar" /> Crew Logs ({save.logsRecovered.length}/{SECTORS.length})
              </button>
            </div>
            <div className="flex items-center gap-4 text-[10px] text-ivory/60">
              <span>Cleared {save.completedSectors.length}/{SECTORS.length}</span>
              <button type="button" onClick={() => setModal('legal')} className="hover:text-sonar transition">Privacy &amp; Terms</button>
              <a href="https://solis-spire.vercel.app/" target="_blank" rel="noopener noreferrer" className="hover:text-brass transition">Sister Games ↗</a>
            </div>
          </footer>
        </div>
      )}

      {/* ACTIVE 3D DIVE COCKPIT HUD */}
      {activeSector && hud && !lastResult && (
        <CockpitHud
          hud={hud}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onSonar={() => engineRef.current?.triggerSonar()}
          onSilent={() => engineRef.current?.toggleSilent()}
          onLights={() => engineRef.current?.toggleLights()}
          onFlare={() => engineRef.current?.launchFlare()}
          onInteract={() => engineRef.current?.tryInteract()}
          onPause={() => engineRef.current?.togglePause()}
          onAbort={() => {
            setActiveSector(null);
            setHud(null);
          }}
          onTouchMove={(x, y, v) => engineRef.current?.setTouchMove(x, y, v)}
        />
      )}

      {/* POST-DIVE RESULT DEBRIEF */}
      {lastResult && modal !== 'ending' && (
        <div className="fixed inset-0 z-40 bg-abyss/82 backdrop-blur-md flex items-center justify-center p-4">
          <div className="dc-glass max-w-md w-full rounded-2xl p-7 text-center space-y-4">
            <div className={`text-[11px] uppercase tracking-[0.28em] font-bold ${lastResult.outcome === 'extracted' ? 'text-sonar' : 'text-breach'}`}>
              {lastResult.outcome === 'extracted'
                ? 'Extraction Confirmed'
                : lastResult.outcome === 'no_oxygen'
                  ? 'Oxygen Depleted'
                  : 'Critical Hull Breach'}
            </div>
            <h2 className="font-display text-3xl font-bold">
              {lastResult.outcome === 'extracted' ? `Sector ${lastResult.sectorId} Cleared` : `Lost in Sector ${lastResult.sectorId}`}
            </h2>
            {lastResult.outcome === 'extracted' ? (
              <div className="space-y-2 text-xs text-ivory/85">
                <p>Recovered <strong>{lastResult.blackBoxes}</strong> Black Box • <strong>{lastResult.samples}</strong> Bio-Samples • <strong>+{lastResult.creditsEarned} CR</strong></p>
                <p className="font-log italic text-sm text-brass">
                  New Crew Log decrypted in Archive. Sector {Math.min(SECTORS.length, lastResult.sectorId + 1)} unlocked!
                </p>
              </div>
            ) : (
              <p className="font-log italic text-sm text-ivory/80">
                Your hull upgrades &amp; previous logs stay intact. Ping sparingly and drop Flare Decoys [D] to break predator locks.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {lastResult.outcome === 'extracted' && lastResult.sectorId < SECTORS.length ? (
                <button type="button" onClick={() => launchSector(lastResult.sectorId + 1)} className="dc-brass-btn rounded-full px-6 py-2.5 text-xs uppercase">
                  Dive Sector {lastResult.sectorId + 1}
                </button>
              ) : (
                <button type="button" onClick={() => launchSector(lastResult.sectorId)} className="dc-brass-btn rounded-full px-6 py-2.5 text-xs uppercase">
                  Retry Dive
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLastResult(null);
                  setActiveSector(null);
                  setHud(null);
                }}
                className="dc-ghost-btn rounded-full px-5 py-2.5 text-xs uppercase"
              >
                Surface Console
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {modal === 'chart' && <SectorChartModal save={save} onClose={() => setModal('none')} onDive={launchSector} />}
      {modal === 'refit' && <RefitBayModal save={save} onBuy={handleBuyUpgrade} onClose={() => setModal('none')} />}
      {modal === 'logs' && <CrewLogModal save={save} onClose={() => setModal('none')} />}
      {modal === 'ending' && <EndingModal chosen={chosenEnding} onChoose={handleChooseEnding} onClose={() => setModal('none')} />}
      {modal === 'legal' && <LegalModal onClose={() => setModal('none')} />}
    </div>
  );
}
export default App;
