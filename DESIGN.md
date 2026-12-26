# DEEP CURRENT — Game Design & Technical Blueprint

> **Ecosystem Slot:** Site #9 (1st of 27 Additional Browser Games — PDF `#05`)  
> **First Real-Time 3D WebGL Game** in the 100-Website Network.

---

## Phase 1: Creative Concept
- **Genre & Camera:** 3D First-Person Bathyscaphe Exploration, Acoustic Stealth & Mystery Survival (Three.js WebGL).
- **Elevator Pitch:** You are *Diver-Pilot Mara Solen*, sent down to recover the black boxes of **Station Hadal-07** after it went silent along a shifting volcanic trench. Navigate 10 progressively deeper, darker ocean sectors (`60m → 3,800m`), using active sonar that illuminates secrets *and* alerts apex leviathans hunting by sound.
- **Signature Mechanic — Acoustic Risk/Reward:**
  - **Active Sonar Pulse `[R]`** casts a real 3D expanding translucent ring wave through the ocean shader, tagging salvage crates, research beacons, crew logs, and lurking predators on your diegetic 360° brass radar. *Downside:* it spikes your acoustic signature and draws predators toward your position!
  - **Silent Running `[C]`** cuts engine noise, dims the volumetric floodlight, lowers thrust speed, and lets you slip past blind/acoustic hunters while your O₂ ticks down.
  - **Thermal Flare Decoy `[T]`** launches a bright 3D sinking flare that lures predators off your tail.
- **Central Mystery & Unpredictable Twist (3 Endings):**
  - Crew 07 did **not** suffer a hull accident. Recovered audio transcripts progressively reveal the station discovered a living acoustic resonance beneath the crust — **The Choir**. Each sector log shifts who you trust (*Director Vance*, *Chief Hydrophone Dr. Imani Okafor*, or *AI Buoy ORPHEUS*).
  - In **Sector 10 (3,800m — The Hadal Vault)**, clearing the final objectives presents a branching moral choice with **3 distinct endings**: *Broadcast the Choir*, *Seal the Faultline*, or *Descend Alone*.

## Phase 2: Game Design
- **Strict Sequential Progression (10 Distinct Ocean Sectors):**
  - Sector `N+1` is **strictly locked** until Sector `N` is genuinely extracted (`unlockedSector` checked in UI, dive launcher, AND engine state).
  - Every sector has its own depth palette, water fog density, caustic intensity, seabed topography, hazard mix (hydrothermal steam vents, falling brine currents, crushing pressure ceilings, pulsing jellyfish mines), mission objectives (Black Boxes, Bio-Samples, Thermal Relays, then Dock at Extraction Buoy), AND a **unique named Apex Anomaly** with one of **5 distinct AI archetypes**:
    1. *Lantern Angler* (patrols near wrecks, drawn sharply to floodlights)
    2. *Echo Stalker* (nearly blind — hunts **active sonar pings** with rapid lunge bursts)
    3. *Trench Wyrm* (massive serpentine orbit patrol around central ridge; phase-shifts faster during extraction)
    4. *Voltaic Medusa* (drifts vertically, emits telegraphed shockwave rings that disable lights briefly)
    5. *Resonance Choir / Leviathan* (multi-phase Sector 10 climax — alternates acoustic sweep, thermal surge, and lure decoys!)
- **Upgrade Dock (Between Dives):**
  - Spend Salvage Credits on **Hull Plating** (max integrity), **O₂ Scrubber** (air reserve), **Sonar Array** (ping range & cooldown), **Silent Drive** (speed & quieter cruising), **Flare Rack** (max decoys).
- **Controls (Desktop + Mobile Touch Overlay):**
  - Move: `W/A/S/D` or `Arrow Keys` | Ascend/Descend: `Space` / `Shift` (or `Q`/`E`)
  - Steer / Look: Mouse drag or Pointer Lock (toggleable) + gentle auto-level
  - `[R]` Sonar Pulse | `[F]` Floodlight High/Low | `[C]` Silent Running | `[T]` Launch Flare Decoy | `[E]` Interact / Harvest / Extract | `[P]` / `Esc` Pause
- **Original Audio Palette (Web Audio API):**
  - Continuous deep hydrophone drone scaled by depth, resonant *PING* with delayed cavern echo, metallic hull stress creaks at low HP, oxygen warning pulse, muffled flare hiss, predator proximity groan.

## Phase 3: Original UI/UX (Zero Reuse vs E01–E08)
- **Visual Identity:** Maritime Brass & Bioluminescent Glass (*no* dark-navy SaaS navbar, *no* `Orbitron`, *no* parchment scroll!).
- **Palette:** `#04131A` Abyss, `#082430` Trench, `#0F3B4A` Bulkhead, `#26D9C6` Sonar Phosphor, `#F2A65A` Instrument Brass, `#FF5A5F` Breach Red, `#E6F2F2` Ivory.
- **Typography:** `Syne` (display) + `IBM Plex Mono` (submarine telemetry) + `Newsreader` (recovered crew transcript logs).
- **Landing Screen:** Full-bleed **live 3D animated underwater scene** immediately behind the title — drifting god-rays, swaying kelp, sunken pod silhouette, glowing particles, periodic soft sonar ring sweep. Floating bottom/center launch controls (`DIVE SECTOR X`, `SECTOR CHART`, `REFIT BAY`, `CREW LOGS`).
- **In-Dive Diegetic Cockpit:** Subtle curved viewport bezel, bottom-right real-time **360° phosphor sonar dial**, bottom-left **depth / pressure / O₂ / hull analog-numeric gauges**, top-center **compass heading + objective beacon**, top-right compact pause/audio/controls icons.

## Phase 4: Technical Architecture
- **Stack:** React 18 + **TypeScript (`strict: true`)** + Vite + Tailwind CSS + **Three.js** + Web Audio API + **Vitest** + Supabase Cloud Save (`deep_current`).
- **Module Boundaries:**
  - `src/core/sectors.ts` — 10 handcrafted-spec ocean sectors, biomes, mission targets, 10 unique Apex Anomalies & AI archetypes, crew logs, 3 endings.
  - `src/core/progression.ts` — strict sequential unlock logic, upgrade cost curves, save schema v1 + migration/validation.
  - `src/core/acousticSim.ts` — pure TS math for acoustic noise level, sonar ping detection, predator alert/chase/lure state machine, pressure & O₂ drain.
  - `src/engine/audio.ts` — Web Audio synthesized hydrophone, sonar echo, hull creak, predator groan, UI clicks.
  - `src/engine/OceanEngine.ts` — self-contained Three.js WebGL renderer: procedural seabed terrain, hydrothermal vents, swaying kelp, wrecks, glowing salvage pods, bioluminescent particles, schooling fish, jellyfish, volumetric spotlight, expanding 3D sonar pulse sphere shader, 5 distinct animated Apex predator meshes, collision clamping, flare physics, clean `dispose()`.
  - `src/ui/` — `ErrorBoundary`, `CockpitHud`, `SonarDial`, `SectorChartModal`, `RefitBayModal`, `CrewLogModal`, `EndingModal`, `LegalModal`, `GoogleSaveButton`.
  - `src/lib/cloudSave.ts` — explicit versioned Supabase cloud save sync (`deep_current`, no blind monkey-patching!).
  - `tests/core.test.ts` — Vitest suite testing sequential lock enforcement, acoustic/stealth math, sonar tagging, predator AI lure/chase transitions, upgrade costs, and save corruption recovery.
