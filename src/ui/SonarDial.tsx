import React from 'react';
import type { RadarBlip } from '../engine/OceanEngine';

interface Props {
  blips: RadarBlip[];
  waveRatio: number;
  alert: 'patrol' | 'investigate' | 'chase' | 'lured';
}

export const SonarDial: React.FC<Props> = ({ blips, waveRatio, alert }) => {
  const ringColor = alert === 'chase' ? '#FF5A5F' : alert === 'investigate' ? '#F2A65A' : '#26D9C6';

  return (
    <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full dc-glass p-2 flex items-center justify-center">
      <svg viewBox="-100 -100 200 200" className="w-full h-full">
        <defs>
          <radialGradient id="sonarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#082e3b" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#031117" stopOpacity="0.98" />
          </radialGradient>
        </defs>
        <circle cx="0" cy="0" r="94" fill="url(#sonarBg)" stroke={ringColor} strokeWidth="2.5" strokeOpacity="0.55" />
        <circle cx="0" cy="0" r="62" fill="none" stroke={ringColor} strokeWidth="1" strokeOpacity="0.22" strokeDasharray="3 4" />
        <circle cx="0" cy="0" r="32" fill="none" stroke={ringColor} strokeWidth="1" strokeOpacity="0.22" />
        <line x1="-94" y1="0" x2="94" y2="0" stroke={ringColor} strokeWidth="0.8" strokeOpacity="0.18" />
        <line x1="0" y1="-94" x2="0" y2="94" stroke={ringColor} strokeWidth="0.8" strokeOpacity="0.18" />

        {/* Active ping ring */}
        {waveRatio > 0 && (
          <circle cx="0" cy="0" r={waveRatio * 94} fill="none" stroke="#26D9C6" strokeWidth="3" strokeOpacity={1 - waveRatio} />
        )}

        {/* Heading triangle */}
        <polygon points="0,-10 -5,6 5,6" fill="#E6F2F2" />

        {/* Detected Blips */}
        {blips.map((b, i) => {
          const cx = Math.max(-88, Math.min(88, b.rx * 88));
          const cy = Math.max(-88, Math.min(88, b.ry * 88));
          const fill =
            b.kind === 'predator'
              ? '#FF5A5F'
              : b.kind === 'box'
                ? '#F2A65A'
                : b.kind === 'sample'
                  ? '#26D9C6'
                  : b.kind === 'relay'
                    ? '#F97316'
                    : b.kind === 'flare'
                      ? '#FDE047'
                      : '#E6F2F2';
          const r = b.kind === 'predator' ? 6 : b.kind === 'beacon' ? 5.5 : 4.2;
          return <circle key={i} cx={cx} cy={cy} r={r} fill={fill} opacity={Math.max(0.35, b.intensity)} />;
        })}

        <text x="0" y="-81" textAnchor="middle" fill={ringColor} fontSize="10" fontWeight="700" opacity="0.8">FWD</text>
      </svg>
    </div>
  );
};
