import React from 'react';
import { Heart, MessageSquare, ThumbsUp } from 'lucide-react';

type BubbleKind = 'lines' | 'like' | 'heart' | 'mention' | 'messages';

interface BubblePlacement {
  id: string;
  kind: BubbleKind;
  top: string;
  left?: string;
  right?: string;
  rotate: number;
  scale: number;
  laserColor: string;
  opacity: number;
}

const DESKTOP_BUBBLE_LAYOUT: BubblePlacement[] = [
  // Top sky band
  { id: 'd1', kind: 'lines', top: '6%', left: '2%', rotate: -10, scale: 0.94, laserColor: '#C18AFF', opacity: 0.88 },
  { id: 'd2', kind: 'mention', top: '13%', left: '16%', rotate: 8, scale: 0.74, laserColor: '#56E0FF', opacity: 0.78 },
  { id: 'd3', kind: 'heart', top: '4%', left: '27%', rotate: -6, scale: 0.78, laserColor: '#FF66C4', opacity: 0.8 },
  { id: 'd4', kind: 'messages', top: '11%', left: '39%', rotate: 5, scale: 0.66, laserColor: '#D48EFF', opacity: 0.72 },
  { id: 'd5', kind: 'like', top: '5%', left: '53%', rotate: -8, scale: 0.7, laserColor: '#19D5E8', opacity: 0.75 },
  { id: 'd6', kind: 'lines', top: '13%', right: '26%', rotate: 7, scale: 0.76, laserColor: '#9C6BFF', opacity: 0.76 },
  { id: 'd7', kind: 'mention', top: '4%', right: '14%', rotate: -11, scale: 0.82, laserColor: '#F075FF', opacity: 0.82 },
  { id: 'd8', kind: 'heart', top: '11%', right: '3%', rotate: 11, scale: 0.92, laserColor: '#FF66C4', opacity: 0.88 },

  // Upper-mid & left/right wings
  { id: 'd9', kind: 'like', top: '24%', left: '9%', rotate: -7, scale: 0.86, laserColor: '#19D5E8', opacity: 0.82 },
  { id: 'd10', kind: 'messages', top: '25%', left: '22%', rotate: 9, scale: 0.64, laserColor: '#B180FF', opacity: 0.7 },
  { id: 'd11', kind: 'heart', top: '36%', left: '2%', rotate: 10, scale: 0.88, laserColor: '#F075FF', opacity: 0.84 },
  { id: 'd12', kind: 'lines', top: '44%', left: '12%', rotate: -9, scale: 0.7, laserColor: '#7DA2FF', opacity: 0.74 },
  { id: 'd13', kind: 'lines', top: '23%', right: '22%', rotate: -8, scale: 0.66, laserColor: '#D48EFF', opacity: 0.7 },
  { id: 'd14', kind: 'like', top: '25%', right: '9%', rotate: 8, scale: 0.86, laserColor: '#56E0FF', opacity: 0.82 },
  { id: 'd15', kind: 'mention', top: '37%', right: '2%', rotate: -11, scale: 0.9, laserColor: '#C18AFF', opacity: 0.85 },
  { id: 'd16', kind: 'heart', top: '46%', right: '12%', rotate: 7, scale: 0.7, laserColor: '#FF66C4', opacity: 0.75 },

  // Directly behind & framing 'MUTED' title (center upper-mid)
  { id: 'dc1', kind: 'heart', top: '28%', left: '32%', rotate: -8, scale: 0.78, laserColor: '#FF66C4', opacity: 0.76 },
  { id: 'dc2', kind: 'lines', top: '31%', left: '44%', rotate: 6, scale: 0.82, laserColor: '#56E0FF', opacity: 0.78 },
  { id: 'dc3', kind: 'mention', top: '27%', left: '57%', rotate: -10, scale: 0.76, laserColor: '#D48EFF', opacity: 0.76 },
  { id: 'dc4', kind: 'like', top: '39%', left: '36%', rotate: 9, scale: 0.74, laserColor: '#19D5E8', opacity: 0.74 },
  { id: 'dc5', kind: 'messages', top: '38%', left: '52%', rotate: -6, scale: 0.8, laserColor: '#F075FF', opacity: 0.76 },
  { id: 'dc6', kind: 'heart', top: '35%', left: '65%', rotate: 11, scale: 0.72, laserColor: '#9C6BFF', opacity: 0.74 },

  // Directly behind 'General Play' & 'Daily Challenge' tabs (center mid-lower)
  { id: 'dt1', kind: 'messages', top: '51%', left: '21%', rotate: -7, scale: 0.86, laserColor: '#56E0FF', opacity: 0.82 },
  { id: 'dt2', kind: 'like', top: '56%', left: '33%', rotate: 8, scale: 0.9, laserColor: '#19D5E8', opacity: 0.84 },
  { id: 'dt3', kind: 'mention', top: '65%', left: '24%', rotate: 10, scale: 0.8, laserColor: '#7AF0FF', opacity: 0.8 },
  { id: 'dt4', kind: 'lines', top: '63%', left: '39%', rotate: -9, scale: 0.84, laserColor: '#C18AFF', opacity: 0.8 },
  { id: 'dt5', kind: 'heart', top: '52%', left: '53%', rotate: 7, scale: 0.88, laserColor: '#FF66C4', opacity: 0.84 },
  { id: 'dt6', kind: 'lines', top: '57%', left: '66%', rotate: -8, scale: 0.86, laserColor: '#F04FAF', opacity: 0.82 },
  { id: 'dt7', kind: 'mention', top: '66%', left: '56%', rotate: -11, scale: 0.82, laserColor: '#FF8AD1', opacity: 0.8 },
  { id: 'dt8', kind: 'like', top: '64%', left: '71%', rotate: 9, scale: 0.78, laserColor: '#D48EFF', opacity: 0.78 },

  // Lower-mid wings
  { id: 'd17', kind: 'messages', top: '55%', left: '3%', rotate: -8, scale: 0.92, laserColor: '#D48EFF', opacity: 0.84 },
  { id: 'd18', kind: 'mention', top: '66%', left: '11%', rotate: 11, scale: 0.82, laserColor: '#56E0FF', opacity: 0.8 },
  { id: 'd19', kind: 'like', top: '76%', left: '2%', rotate: -12, scale: 0.78, laserColor: '#19D5E8', opacity: 0.78 },
  { id: 'd20', kind: 'lines', top: '56%', right: '3%', rotate: 9, scale: 0.9, laserColor: '#9C6BFF', opacity: 0.84 },
  { id: 'd21', kind: 'messages', top: '67%', right: '11%', rotate: -9, scale: 0.84, laserColor: '#F075FF', opacity: 0.8 },
  { id: 'd22', kind: 'heart', top: '77%', right: '2%', rotate: 12, scale: 0.8, laserColor: '#FF66C4', opacity: 0.78 },

  // Bottom field
  { id: 'd23', kind: 'heart', top: '80%', left: '17%', rotate: 6, scale: 0.74, laserColor: '#D48EFF', opacity: 0.75 },
  { id: 'd24', kind: 'mention', top: '89%', left: '6%', rotate: -10, scale: 0.86, laserColor: '#B180FF', opacity: 0.78 },
  { id: 'd25', kind: 'like', top: '86%', left: '28%', rotate: -6, scale: 0.84, laserColor: '#19D5E8', opacity: 0.8 },
  { id: 'd26', kind: 'lines', top: '79%', left: '39%', rotate: 7, scale: 0.66, laserColor: '#C18AFF', opacity: 0.72 },
  { id: 'd27', kind: 'messages', top: '89%', left: '47%', rotate: -5, scale: 0.76, laserColor: '#9C6BFF', opacity: 0.76 },
  { id: 'd28', kind: 'messages', top: '80%', left: '55%', rotate: 8, scale: 0.68, laserColor: '#56E0FF', opacity: 0.74 },
  { id: 'd29', kind: 'mention', top: '81%', right: '27%', rotate: -7, scale: 0.74, laserColor: '#FF66C4', opacity: 0.78 },
  { id: 'd30', kind: 'heart', top: '89%', right: '20%', rotate: 9, scale: 0.84, laserColor: '#F075FF', opacity: 0.8 },
  { id: 'd31', kind: 'lines', top: '80%', right: '13%', rotate: -10, scale: 0.7, laserColor: '#7DA2FF', opacity: 0.75 },
  { id: 'd32', kind: 'like', top: '89%', right: '5%', rotate: 10, scale: 0.88, laserColor: '#19D5E8', opacity: 0.82 },
];

// Richly populated mobile bubble field including behind 'MUTED' and both mode tabs
const MOBILE_BUBBLE_LAYOUT: BubblePlacement[] = [
  { id: 'm1', kind: 'lines', top: '8%', left: '3%', rotate: -9, scale: 0.8, laserColor: '#C18AFF', opacity: 0.86 },
  { id: 'm2', kind: 'mention', top: '12%', left: '27%', rotate: 7, scale: 0.62, laserColor: '#56E0FF', opacity: 0.74 },
  { id: 'm3', kind: 'heart', top: '9%', right: '4%', rotate: 10, scale: 0.8, laserColor: '#FF66C4', opacity: 0.86 },
  { id: 'm4', kind: 'like', top: '19%', left: '8%', rotate: 8, scale: 0.68, laserColor: '#19D5E8', opacity: 0.78 },
  { id: 'm5', kind: 'messages', top: '18%', left: '39%', rotate: -5, scale: 0.66, laserColor: '#D48EFF', opacity: 0.74 },
  { id: 'm6', kind: 'lines', top: '20%', right: '7%', rotate: -8, scale: 0.68, laserColor: '#9C6BFF', opacity: 0.78 },

  // Behind 'MUTED' title
  { id: 'mc1', kind: 'heart', top: '28%', left: '16%', rotate: -7, scale: 0.72, laserColor: '#FF66C4', opacity: 0.76 },
  { id: 'mc2', kind: 'mention', top: '29%', right: '14%', rotate: 8, scale: 0.74, laserColor: '#56E0FF', opacity: 0.76 },

  // Behind 'General Play' & 'Daily Challenge' tabs
  { id: 'mt1', kind: 'like', top: '43%', left: '12%', rotate: -8, scale: 0.82, laserColor: '#56E0FF', opacity: 0.82 },
  { id: 'mt2', kind: 'messages', top: '46%', right: '10%', rotate: 9, scale: 0.8, laserColor: '#19D5E8', opacity: 0.82 },
  { id: 'mt3', kind: 'lines', top: '61%', left: '14%', rotate: 7, scale: 0.82, laserColor: '#FF8AD1', opacity: 0.82 },
  { id: 'mt4', kind: 'heart', top: '65%', right: '12%', rotate: -9, scale: 0.82, laserColor: '#FF66C4', opacity: 0.82 },

  // Lower field
  { id: 'm7', kind: 'heart', top: '79%', left: '4%', rotate: 7, scale: 0.72, laserColor: '#F075FF', opacity: 0.8 },
  { id: 'm8', kind: 'messages', top: '80%', left: '37%', rotate: -6, scale: 0.64, laserColor: '#9C6BFF', opacity: 0.74 },
  { id: 'm9', kind: 'like', top: '79%', right: '4%', rotate: 9, scale: 0.76, laserColor: '#19D5E8', opacity: 0.82 },
  { id: 'm10', kind: 'mention', top: '88%', left: '7%', rotate: -10, scale: 0.8, laserColor: '#FF66C4', opacity: 0.84 },
  { id: 'm11', kind: 'lines', top: '89%', left: '38%', rotate: 5, scale: 0.66, laserColor: '#C18AFF', opacity: 0.78 },
  { id: 'm12', kind: 'heart', top: '88%', right: '6%', rotate: -8, scale: 0.78, laserColor: '#D48EFF', opacity: 0.82 },
];

type VaporwaveVariant = 'violet' | 'cyberpunkCyan' | 'cyberpunkMagenta';

const CYAN_LASER_PALETTE = [
  '#B8FFFF',
  '#00F5FF',
  '#7DF9FF',
  '#A6FFEA',
  '#E0FFFF',
  '#38BDF8',
];

const MAGENTA_LASER_PALETTE = [
  '#FFC2F0',
  '#FF3BB8',
  '#FF85DC',
  '#FFE3F8',
  '#FF1493',
  '#F472B6',
];

function BubbleGlyph({
  kind,
  laserColor,
  variant,
}: {
  kind: BubbleKind;
  laserColor: string;
  variant: VaporwaveVariant;
}) {
  const isCyan = variant === 'cyberpunkCyan';
  const isMagenta = variant === 'cyberpunkMagenta';

  switch (kind) {
    case 'lines':
      return (
        <div className="w-16 space-y-2" aria-hidden="true">
          <div
            className="h-2 rounded-full w-full"
            style={{
              background: isCyan
                ? `linear-gradient(90deg, #F0FDFF, ${laserColor})`
                : isMagenta
                  ? `linear-gradient(90deg, #FFF0FA, ${laserColor})`
                  : `linear-gradient(90deg, #F4F5FF, ${laserColor})`,
              boxShadow: `0 0 10px ${laserColor}88`,
            }}
          />
          <div
            className="h-2 rounded-full w-4/5 opacity-85"
            style={{
              background: isCyan
                ? `linear-gradient(90deg, ${laserColor}, #38BDF8)`
                : isMagenta
                  ? `linear-gradient(90deg, ${laserColor}, #FF4DB8)`
                  : `linear-gradient(90deg, ${laserColor}, #C16BFF)`,
              boxShadow: `0 0 8px ${laserColor}66`,
            }}
          />
          <div
            className="h-2 rounded-full w-3/5 opacity-70"
            style={{ backgroundColor: 'rgba(255,244,252,0.74)' }}
          />
        </div>
      );
    case 'like':
      return (
        <ThumbsUp
          className="w-7 h-7"
          style={{
            color: isCyan ? '#ECFEFF' : isMagenta ? '#FFF0FA' : '#E9ECFF',
            filter: `drop-shadow(0 0 10px ${laserColor}) drop-shadow(0 2px 3px rgba(0,0,0,0.65))`,
          }}
          strokeWidth={2.2}
        />
      );
    case 'heart':
      return (
        <Heart
          className="w-7 h-7"
          style={{
            color: isCyan ? '#E0F9FF' : '#FFD6F0',
            fill: isCyan
              ? 'rgba(56, 232, 255, 0.65)'
              : isMagenta
                ? 'rgba(255, 56, 178, 0.78)'
                : 'rgba(240, 79, 175, 0.72)',
            filter: `drop-shadow(0 0 12px ${laserColor}) drop-shadow(0 2px 3px rgba(0,0,0,0.65))`,
          }}
          strokeWidth={2.1}
        />
      );
    case 'mention':
      return (
        <span
          className="font-display text-3xl font-bold leading-none select-none"
          style={{
            color: isMagenta ? '#FFF2FB' : '#F4FEFF',
            textShadow: `0 0 14px ${laserColor}, 0 2px 4px rgba(0,0,0,0.75)`,
          }}
        >
          @
        </span>
      );
    case 'messages':
      return (
        <MessageSquare
          className="w-7 h-7"
          style={{
            color: isCyan ? '#ECFEFF' : isMagenta ? '#FFF0FA' : '#E9ECFF',
            fill: isCyan
              ? 'rgba(0, 229, 255, 0.28)'
              : isMagenta
                ? 'rgba(255, 46, 168, 0.34)'
                : 'rgba(128, 86, 255, 0.28)',
            filter: `drop-shadow(0 0 10px ${laserColor}) drop-shadow(0 2px 3px rgba(0,0,0,0.65))`,
          }}
          strokeWidth={2.2}
        />
      );
  }
}

function SpeechBubble({
  item,
  index,
  visibilityClass,
  variant,
}: {
  item: BubblePlacement;
  index: number;
  visibilityClass: string;
  variant: VaporwaveVariant;
}) {
  const isCyan = variant === 'cyberpunkCyan';
  const isMagenta = variant === 'cyberpunkMagenta';
  const laserColor = isCyan
    ? CYAN_LASER_PALETTE[index % CYAN_LASER_PALETTE.length]
    : isMagenta
      ? MAGENTA_LASER_PALETTE[index % MAGENTA_LASER_PALETTE.length]
      : item.laserColor;

  return (
    <div
      className={`absolute ${visibilityClass} items-center justify-center`}
      style={{
        top: item.top,
        left: item.left,
        right: item.right,
        opacity: isCyan || isMagenta ? Math.min(0.95, item.opacity + 0.08) : item.opacity,
        transform: `rotate(${item.rotate}deg) scale(${item.scale})`,
      }}
    >
      {/* Uniform 3D glossy speech comment bubble shell */}
      <div
        className="relative w-28 h-20 rounded-[22px] rounded-bl-[6px] flex items-center justify-center px-4"
        style={
          isCyan
            ? {
                background:
                  'linear-gradient(155deg, rgba(14, 118, 152, 0.86) 0%, rgba(5, 58, 86, 0.92) 58%, rgba(2, 28, 48, 0.96) 100%)',
                border: `1.5px solid ${laserColor}`,
                boxShadow: `0 16px 30px -8px rgba(0, 38, 62, 0.65), 0 5px 0 0 rgba(3, 34, 56, 0.95), 0 0 24px -2px ${laserColor}CC, inset 0 1.5px 0 rgba(255, 255, 255, 0.65), inset 0 -4px 10px rgba(0, 26, 44, 0.65)`,
              }
            : isMagenta
              ? {
                  background:
                    'linear-gradient(155deg, rgba(132, 14, 86, 0.88) 0%, rgba(68, 6, 46, 0.93) 58%, rgba(34, 2, 24, 0.97) 100%)',
                  border: `1.5px solid ${laserColor}`,
                  boxShadow: `0 16px 30px -8px rgba(56, 0, 36, 0.68), 0 5px 0 0 rgba(48, 2, 32, 0.95), 0 0 24px -2px ${laserColor}CC, inset 0 1.5px 0 rgba(255, 255, 255, 0.65), inset 0 -4px 10px rgba(40, 0, 26, 0.68)`,
                }
              : {
                  background:
                    'linear-gradient(155deg, rgba(96, 40, 198, 0.78) 0%, rgba(44, 16, 108, 0.88) 58%, rgba(22, 8, 58, 0.94) 100%)',
                  border: `1.5px solid ${laserColor}`,
                  boxShadow: `0 16px 32px -8px rgba(18, 4, 48, 0.82), 0 5px 0 0 rgba(36, 10, 86, 0.95), 0 0 24px -3px ${laserColor}B3, inset 0 1.5px 0 rgba(255, 255, 255, 0.48), inset 0 -4px 10px rgba(18, 4, 48, 0.65)`,
                }
        }
      >
        {/* Upper specular gloss highlight */}
        <div
          className="absolute inset-x-2 top-1 h-7 rounded-t-[16px] pointer-events-none"
          style={{
            background:
              isCyan || isMagenta
                ? 'linear-gradient(180deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 240, 252, 0.08) 75%, transparent 100%)'
                : 'linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.04) 75%, transparent 100%)',
          }}
        />
        {/* Bottom-left speech tail accent */}
        <div
          className="absolute -bottom-2 left-2.5 w-4 h-4 rotate-45 rounded-br-[3px]"
          style={{
            background: isCyan
              ? 'rgba(3, 38, 60, 0.96)'
              : isMagenta
                ? 'rgba(42, 3, 28, 0.96)'
                : 'rgba(26, 10, 66, 0.95)',
            borderRight: `1.5px solid ${laserColor}`,
            borderBottom: `1.5px solid ${laserColor}`,
            boxShadow: `2px 3px 10px ${laserColor}88`,
          }}
        />
        <div className="relative z-10">
          <BubbleGlyph kind={item.kind} laserColor={laserColor} variant={variant} />
        </div>
      </div>
    </div>
  );
}

export function VaporwaveBackground({
  variant = 'violet',
}: {
  variant?: VaporwaveVariant;
}) {
  const isCyan = variant === 'cyberpunkCyan';
  const isMagenta = variant === 'cyberpunkMagenta';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Atmosphere background */}
      <div
        className="absolute inset-0"
        style={
          isCyan
            ? {
                background:
                  'radial-gradient(ellipse 92% 65% at 50% 18%, rgba(165, 255, 255, 0.85) 0%, rgba(0, 240, 255, 0.56) 44%, transparent 82%), radial-gradient(ellipse 75% 58% at 10% 82%, rgba(72, 248, 255, 0.62) 0%, transparent 74%), radial-gradient(ellipse 75% 58% at 90% 78%, rgba(0, 212, 255, 0.64) 0%, transparent 76%), linear-gradient(158deg, #00E5FF 0%, #14D8FF 34%, #00B8E6 68%, #0082C8 100%)',
              }
            : isMagenta
              ? {
                  background:
                    'radial-gradient(ellipse 92% 65% at 50% 18%, rgba(255, 178, 236, 0.84) 0%, rgba(255, 36, 168, 0.58) 44%, transparent 82%), radial-gradient(ellipse 75% 58% at 10% 82%, rgba(255, 82, 198, 0.62) 0%, transparent 74%), radial-gradient(ellipse 75% 58% at 90% 78%, rgba(240, 24, 152, 0.64) 0%, transparent 76%), linear-gradient(158deg, #FF2EA6 0%, #FF48B9 34%, #E60088 68%, #9E0060 100%)',
                }
              : {
                  background:
                    'radial-gradient(ellipse 88% 62% at 50% 16%, rgba(176, 94, 255, 0.62) 0%, rgba(124, 46, 245, 0.36) 46%, transparent 80%), radial-gradient(ellipse 70% 54% at 12% 80%, rgba(208, 102, 255, 0.42) 0%, transparent 72%), radial-gradient(ellipse 70% 54% at 88% 76%, rgba(132, 72, 255, 0.44) 0%, transparent 74%), linear-gradient(160deg, #3D1296 0%, #5D1CE3 38%, #4C14BC 70%, #2C0B6E 100%)',
                }
        }
      />

      {/* Horizon perspective grid glow */}
      <div
        className="absolute inset-x-0 bottom-0 h-[44vh] opacity-38"
        style={{
          backgroundImage: isCyan
            ? 'linear-gradient(to right, rgba(224, 255, 255, 0.52) 1px, transparent 1px), linear-gradient(to bottom, rgba(224, 255, 255, 0.46) 1px, transparent 1px)'
            : isMagenta
              ? 'linear-gradient(to right, rgba(255, 224, 248, 0.52) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 224, 248, 0.46) 1px, transparent 1px)'
              : 'linear-gradient(to right, rgba(224, 166, 255, 0.36) 1px, transparent 1px), linear-gradient(to bottom, rgba(224, 166, 255, 0.32) 1px, transparent 1px)',
          backgroundSize: '48px 36px',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, transparent 90%)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, transparent 90%)',
          transform: 'perspective(500px) rotateX(48deg)',
          transformOrigin: 'bottom center',
        }}
      />

      {/* Irregular field of 5 uniform 3D glossy neon-laser speech comment bubbles (Desktop) */}
      {DESKTOP_BUBBLE_LAYOUT.map((item, idx) => (
        <SpeechBubble
          key={item.id}
          item={item}
          index={idx}
          visibilityClass="hidden md:flex"
          variant={variant}
        />
      ))}

      {/* Cleanly framed 5-type bubble set for mobile viewports */}
      {MOBILE_BUBBLE_LAYOUT.map((item, idx) => (
        <SpeechBubble
          key={item.id}
          item={item}
          index={idx}
          visibilityClass="flex md:hidden"
          variant={variant}
        />
      ))}
    </div>
  );
}
