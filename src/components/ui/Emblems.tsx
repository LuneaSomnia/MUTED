import React from 'react';
import type { ArchetypeId } from '../../game/types';

export function CasualCountdownEmblem() {
  return (
    <div className="relative w-36 h-36 sm:w-44 sm:h-44 mx-auto flex items-center justify-center">
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full opacity-55 blur-2xl"
        style={{
          background: 'radial-gradient(circle, rgba(25,213,232,0.48), rgba(67,141,255,0.12) 70%)',
        }}
      />
      <svg
        viewBox="0 0 180 180"
        className="relative w-full h-full drop-shadow-[0_12px_28px_rgba(25,213,232,0.28)]"
        role="img"
        aria-label="Luminous shield emblem representing calm composure"
      >
        <defs>
          <linearGradient id="casualCore" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#19D5E8" />
            <stop offset="100%" stopColor="#438DFF" />
          </linearGradient>
          <linearGradient id="casualShell" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1D2340" />
            <stop offset="100%" stopColor="#081522" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r="80" fill="url(#casualShell)" stroke="url(#casualCore)" strokeWidth="2.5" strokeOpacity="0.7" />
        <circle cx="90" cy="90" r="64" fill="none" stroke="#19D5E8" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="6 6" />
        <path
          d="M90 36 L132 54 V92 C132 119 114 139 90 148 C66 139 48 119 48 92 V54 Z"
          fill="url(#casualCore)"
          fillOpacity="0.16"
          stroke="url(#casualCore)"
          strokeWidth="3"
        />
        <path
          d="M90 54 L114 66 V91 C114 108 104 121 90 128 C76 121 66 108 66 91 V66 Z"
          fill="url(#casualCore)"
          fillOpacity="0.88"
        />
        <path
          d="M78 90 L87 99 L104 80"
          fill="none"
          stroke="#081522"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function SerenityEmblem() {
  return (
    <div className="relative w-40 h-40 sm:w-48 sm:h-48 mx-auto flex items-center justify-center">
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full opacity-55 blur-2xl"
        style={{
          background: 'radial-gradient(circle, rgba(57,219,167,0.45), rgba(138,243,206,0.08) 72%)',
        }}
      />
      <svg
        viewBox="0 0 200 200"
        className="relative w-full h-full drop-shadow-[0_16px_32px_rgba(57,219,167,0.25)]"
        role="img"
        aria-label="Serene geometric lotus representing inner peace"
      >
        <defs>
          <linearGradient id="serenityGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8AF3CE" />
            <stop offset="100%" stopColor="#39DBA7" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="88" fill="#0A1C1B" stroke="#39DBA7" strokeOpacity="0.35" strokeWidth="2" />
        <circle cx="100" cy="100" r="70" fill="none" stroke="#8AF3CE" strokeOpacity="0.2" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="52" fill="#39DBA7" fillOpacity="0.08" />
        {/* Lotus petals */}
        <path
          d="M100 44 C118 68 118 104 100 130 C82 104 82 68 100 44 Z"
          fill="url(#serenityGrad)"
          fillOpacity="0.9"
        />
        <path
          d="M100 130 C74 118 54 96 54 68 C74 72 90 92 100 130 Z"
          fill="#39DBA7"
          fillOpacity="0.65"
        />
        <path
          d="M100 130 C126 118 146 96 146 68 C126 72 110 92 100 130 Z"
          fill="#39DBA7"
          fillOpacity="0.65"
        />
        <path
          d="M100 134 C66 132 42 116 38 92 C60 94 82 108 100 134 Z"
          fill="#8AF3CE"
          fillOpacity="0.4"
        />
        <path
          d="M100 134 C134 132 158 116 162 92 C140 94 118 108 100 134 Z"
          fill="#8AF3CE"
          fillOpacity="0.4"
        />
        <path
          d="M64 148 H136"
          stroke="#8AF3CE"
          strokeOpacity="0.55"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function ArchetypeEmblem({
  archetypeId,
  primaryHex,
  secondaryHex,
  size = 'md',
}: {
  archetypeId: ArchetypeId;
  primaryHex: string;
  secondaryHex: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm' ? 'w-14 h-14' : size === 'lg' ? 'w-36 h-36 sm:w-44 sm:h-44' : 'w-24 h-24';

  const gradId = `archGrad_${archetypeId}_${size}`;

  const renderGlyph = () => {
    switch (archetypeId) {
      case 'dismissive':
        return (
          <>
            <polygon points="90,34 142,90 90,146 38,90" fill={`url(#${gradId})`} fillOpacity="0.18" stroke={`url(#${gradId})`} strokeWidth="3" />
            <circle cx="90" cy="90" r="24" fill={`url(#${gradId})`} />
            <path d="M72 90 H108" stroke="#0B0D18" strokeWidth="5" strokeLinecap="round" />
          </>
        );
      case 'provocateur':
        return (
          <>
            <path d="M90 32 L138 64 L124 132 L90 150 L56 132 L42 64 Z" fill={`url(#${gradId})`} fillOpacity="0.18" stroke={`url(#${gradId})`} strokeWidth="3" />
            <path d="M98 46 L68 94 H94 L82 134 L114 84 H88 Z" fill={`url(#${gradId})`} />
          </>
        );
      case 'know_it_all':
        return (
          <>
            <circle cx="90" cy="90" r="54" fill={`url(#${gradId})`} fillOpacity="0.14" stroke={`url(#${gradId})`} strokeWidth="3" />
            <polygon points="90,46 130,118 50,118" fill="none" stroke={`url(#${gradId})`} strokeWidth="4" strokeLinejoin="round" />
            <circle cx="90" cy="95" r="11" fill={`url(#${gradId})`} />
          </>
        );
      case 'goalpost_mover':
        return (
          <>
            <rect x="42" y="42" width="96" height="96" rx="22" fill={`url(#${gradId})`} fillOpacity="0.14" stroke={`url(#${gradId})`} strokeWidth="3" />
            <path d="M58 64 V118 M122 64 V118 M58 84 H122" stroke={`url(#${gradId})`} strokeWidth="5" strokeLinecap="round" />
            <circle cx="90" cy="108" r="10" fill={primaryHex} />
          </>
        );
      case 'personal_attacker':
        return (
          <>
            <path d="M90 34 L134 52 V92 C134 118 114 138 90 148 C66 138 46 118 46 92 V52 Z" fill={`url(#${gradId})`} fillOpacity="0.18" stroke={`url(#${gradId})`} strokeWidth="3" />
            <rect x="74" y="66" width="32" height="44" rx="16" fill={`url(#${gradId})`} />
            <circle cx="90" cy="88" r="7" fill="#0B0D18" />
          </>
        );
      case 'mocking':
        return (
          <>
            <circle cx="90" cy="90" r="54" fill={`url(#${gradId})`} fillOpacity="0.16" stroke={`url(#${gradId})`} strokeWidth="3" />
            <path d="M58 84 Q74 68 90 84 Q106 68 122 84" fill="none" stroke={`url(#${gradId})`} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M64 108 Q90 128 116 108" fill="none" stroke={`url(#${gradId})`} strokeWidth="5" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <div className={`relative ${dims} flex items-center justify-center shrink-0`}>
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full blur-xl opacity-45"
        style={{
          background: `radial-gradient(circle, ${primaryHex}66, ${secondaryHex}11 72%)`,
        }}
      />
      <svg viewBox="0 0 180 180" className="relative w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primaryHex} />
            <stop offset="100%" stopColor={secondaryHex} />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r="82" fill="#14182A" stroke={primaryHex} strokeOpacity="0.32" strokeWidth="2" />
        {renderGlyph()}
      </svg>
    </div>
  );
}
