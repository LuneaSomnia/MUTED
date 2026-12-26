import React from 'react';
import {
  GENERAL_PLAY_CORRECT_EMOJIS,
  GENERAL_PLAY_WRONG_EMOJIS,
} from '../game/constants';
import type { CornerEffectState } from './CornerEffects';

interface EmojiSlot {
  top: string;
  left: string;
  scale: number;
  rotate: number;
}

// 42 full-screen staggered slots covering corners, edges, and behind the wheel
const EMOJI_FIELD_SLOTS: EmojiSlot[] = [
  // Row 1 (top edge)
  { top: '5%', left: '4%', scale: 1.15, rotate: -14 },
  { top: '7%', left: '16%', scale: 1.05, rotate: 10 },
  { top: '4%', left: '29%', scale: 1.08, rotate: -8 },
  { top: '6%', left: '43%', scale: 1.02, rotate: 12 },
  { top: '4%', left: '57%', scale: 1.06, rotate: -11 },
  { top: '7%', left: '71%', scale: 1.1, rotate: 9 },
  { top: '5%', left: '84%', scale: 1.08, rotate: -12 },
  { top: '8%', left: '95%', scale: 1.16, rotate: 14 },

  // Row 2 (upper band)
  { top: '21%', left: '6%', scale: 1.12, rotate: 12 },
  { top: '23%', left: '19%', scale: 1.04, rotate: -10 },
  { top: '19%', left: '33%', scale: 1.0, rotate: 8 },
  { top: '22%', left: '67%', scale: 1.02, rotate: -12 },
  { top: '20%', left: '81%', scale: 1.08, rotate: 11 },
  { top: '24%', left: '93%', scale: 1.14, rotate: -15 },

  // Row 3 (upper-mid band)
  { top: '38%', left: '4%', scale: 1.18, rotate: -9 },
  { top: '40%', left: '15%', scale: 1.06, rotate: 14 },
  { top: '36%', left: '26%', scale: 1.02, rotate: -7 },
  { top: '37%', left: '74%', scale: 1.02, rotate: 11 },
  { top: '39%', left: '86%', scale: 1.08, rotate: -12 },
  { top: '41%', left: '96%', scale: 1.16, rotate: 10 },

  // Row 4 (center band, visible on wings & behind edges of wheel)
  { top: '55%', left: '5%', scale: 1.16, rotate: 13 },
  { top: '58%', left: '17%', scale: 1.06, rotate: -11 },
  { top: '54%', left: '27%', scale: 1.02, rotate: 8 },
  { top: '56%', left: '73%', scale: 1.02, rotate: -9 },
  { top: '57%', left: '85%', scale: 1.08, rotate: 14 },
  { top: '59%', left: '95%', scale: 1.16, rotate: -10 },

  // Row 5 (lower band)
  { top: '74%', left: '4%', scale: 1.14, rotate: -12 },
  { top: '76%', left: '18%', scale: 1.06, rotate: 9 },
  { top: '73%', left: '31%', scale: 1.04, rotate: -8 },
  { top: '75%', left: '69%', scale: 1.04, rotate: 11 },
  { top: '74%', left: '82%', scale: 1.08, rotate: -14 },
  { top: '77%', left: '93%', scale: 1.14, rotate: 12 },

  // Row 6 (bottom edge)
  { top: '90%', left: '5%', scale: 1.16, rotate: 10 },
  { top: '92%', left: '17%', scale: 1.06, rotate: -13 },
  { top: '89%', left: '30%', scale: 1.08, rotate: 7 },
  { top: '91%', left: '44%', scale: 1.04, rotate: -10 },
  { top: '90%', left: '57%', scale: 1.06, rotate: 11 },
  { top: '92%', left: '70%', scale: 1.08, rotate: -9 },
  { top: '89%', left: '83%', scale: 1.1, rotate: 12 },
  { top: '92%', left: '94%', scale: 1.16, rotate: -12 },

  // Mid-center backing behind wheel edges
  { top: '28%', left: '50%', scale: 1.02, rotate: 6 },
  { top: '72%', left: '50%', scale: 1.02, rotate: -6 },
];

export function EmojiReactionOverlay({
  effect,
}: {
  effect: CornerEffectState | null;
}) {
  if (!effect) return null;

  const isCorrect = effect.type === 'correct';
  const emojis = isCorrect ? GENERAL_PLAY_CORRECT_EMOJIS : GENERAL_PLAY_WRONG_EMOJIS;

  return (
    <div
      key={effect.key}
      data-testid={`emoji-effect-${effect.type}`}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none animate-emoji-burst"
    >
      {EMOJI_FIELD_SLOTS.map((slot, idx) => {
        const emoji = emojis[idx % emojis.length];
        return (
          <span
            key={idx}
            className="absolute leading-none text-[2.25rem] sm:text-[3rem] lg:text-[3.4rem]"
            style={{
              top: slot.top,
              left: slot.left,
              transform: `translate(-50%, -50%) rotate(${slot.rotate}deg) scale(${slot.scale})`,
              filter: isCorrect
                ? 'drop-shadow(0 6px 14px rgba(0, 38, 68, 0.45))'
                : 'drop-shadow(0 6px 14px rgba(10, 12, 32, 0.55))',
            }}
          >
            {emoji}
          </span>
        );
      })}
    </div>
  );
}
