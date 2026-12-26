import React from 'react';

export interface CornerEffectState {
  type: 'correct' | 'wrong';
  key: number;
}

const STAR_POSITIONS: {
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
  size: number;
  delay: string;
}[] = [
  { top: '20px', left: '22px', size: 9, delay: '0ms' },
  { top: '58px', left: '52px', size: 6, delay: '160ms' },
  { top: '30px', left: '92px', size: 5, delay: '320ms' },
  { top: '22px', right: '26px', size: 9, delay: '90ms' },
  { top: '64px', right: '52px', size: 6, delay: '240ms' },
  { top: '34px', right: '96px', size: 5, delay: '380ms' },
  { bottom: '22px', left: '26px', size: 9, delay: '140ms' },
  { bottom: '62px', left: '54px', size: 6, delay: '280ms' },
  { bottom: '32px', left: '94px', size: 5, delay: '60ms' },
  { bottom: '20px', right: '24px', size: 9, delay: '200ms' },
  { bottom: '62px', right: '56px', size: 6, delay: '40ms' },
  { bottom: '34px', right: '96px', size: 5, delay: '300ms' },
];

export function CornerEffects({ effect }: { effect: CornerEffectState | null }) {
  if (!effect) return null;

  if (effect.type === 'correct') {
    return (
      <div
        key={effect.key}
        aria-hidden="true"
        data-testid="corner-effect-correct"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden animate-corner-mist"
      >
        <div
          className="absolute -top-4 -left-4 w-56 h-56 sm:w-72 sm:h-72 rounded-full blur-xl"
          style={{
            background:
              'radial-gradient(circle at 22% 22%, rgba(190,248,255,0.95) 0%, rgba(110,235,255,0.62) 42%, transparent 72%)',
          }}
        />
        <div
          className="absolute -top-4 -right-4 w-56 h-56 sm:w-72 sm:h-72 rounded-full blur-xl"
          style={{
            background:
              'radial-gradient(circle at 78% 22%, rgba(190,248,255,0.95) 0%, rgba(110,235,255,0.62) 42%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-4 -left-4 w-56 h-56 sm:w-72 sm:h-72 rounded-full blur-xl"
          style={{
            background:
              'radial-gradient(circle at 22% 78%, rgba(190,248,255,0.95) 0%, rgba(110,235,255,0.62) 42%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-4 -right-4 w-56 h-56 sm:w-72 sm:h-72 rounded-full blur-xl"
          style={{
            background:
              'radial-gradient(circle at 78% 78%, rgba(190,248,255,0.95) 0%, rgba(110,235,255,0.62) 42%, transparent 72%)',
          }}
        />

        {STAR_POSITIONS.map((star, idx) => (
          <svg
            key={idx}
            viewBox="0 0 16 16"
            className="absolute animate-star-twinkle drop-shadow-[0_0_8px_rgba(235,252,255,1)]"
            style={{
              top: star.top,
              bottom: star.bottom,
              left: star.left,
              right: star.right,
              width: `${star.size * 2}px`,
              height: `${star.size * 2}px`,
              animationDelay: star.delay,
            }}
          >
            <path
              d="M8 0 L9.8 6.2 L16 8 L9.8 9.8 L8 16 L6.2 9.8 L0 8 L6.2 6.2 Z"
              fill="#FFFFFF"
            />
          </svg>
        ))}
      </div>
    );
  }

  return (
    <div
      key={effect.key}
      aria-hidden="true"
      data-testid="corner-effect-wrong"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden animate-toxic-fume"
    >
      <div
        className="absolute -top-4 -left-4 w-60 h-60 sm:w-76 sm:h-76 rounded-[42%_58%_60%_40%]"
        style={{
          background:
            'radial-gradient(circle at 24% 24%, rgba(163, 255, 62, 0.92) 0%, rgba(52, 211, 90, 0.62) 42%, transparent 72%)',
        }}
      />
      <div
        className="absolute -top-4 -right-4 w-60 h-60 sm:w-76 sm:h-76 rounded-[58%_42%_40%_60%]"
        style={{
          background:
            'radial-gradient(circle at 76% 24%, rgba(163, 255, 62, 0.92) 0%, rgba(52, 211, 90, 0.62) 42%, transparent 72%)',
        }}
      />
      <div
        className="absolute -bottom-4 -left-4 w-60 h-60 sm:w-76 sm:h-76 rounded-[40%_60%_54%_46%]"
        style={{
          background:
            'radial-gradient(circle at 24% 76%, rgba(163, 255, 62, 0.92) 0%, rgba(52, 211, 90, 0.62) 42%, transparent 72%)',
        }}
      />
      <div
        className="absolute -bottom-4 -right-4 w-60 h-60 sm:w-76 sm:h-76 rounded-[55%_45%_42%_58%]"
        style={{
          background:
            'radial-gradient(circle at 76% 76%, rgba(163, 255, 62, 0.92) 0%, rgba(52, 211, 90, 0.62) 42%, transparent 72%)',
        }}
      />
    </div>
  );
}
