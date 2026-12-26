import React, { useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../game/constants';
import {
  getCategoryAtTopArrow,
  getShortestRotationForCategory,
  snapWheelRotation,
  WHEEL_CATEGORY_ORDER,
} from '../game/rules';
import type { GeneratedComment, ResponseCategory } from '../game/types';

interface GeneralPlayWheelProps {
  currentComment: GeneratedComment | undefined;
  onSubmitCategory: (category: ResponseCategory) => void;
  themeVariant?: 'cyan' | 'magenta';
}

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

// SVG annular sector path helper (angles in degrees, 0° = 3 o'clock, -90° = 12 o'clock)
function describeWedgePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + outerR * Math.cos(rad(startDeg));
  const y1 = cy + outerR * Math.sin(rad(startDeg));
  const x2 = cx + outerR * Math.cos(rad(endDeg));
  const y2 = cy + outerR * Math.sin(rad(endDeg));
  const x3 = cx + innerR * Math.cos(rad(endDeg));
  const y3 = cy + innerR * Math.sin(rad(endDeg));
  const x4 = cx + innerR * Math.cos(rad(startDeg));
  const y4 = cy + innerR * Math.sin(rad(startDeg));

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const WEDGE_SPECS: {
  id: ResponseCategory;
  startDeg: number;
  endDeg: number;
  labelStyle: { top: string; left: string };
}[] = [
  {
    id: 'Deflect',
    startDeg: -135,
    endDeg: -45,
    labelStyle: { top: '15.2%', left: '50%' },
  },
  {
    id: 'Counter',
    startDeg: -45,
    endDeg: 45,
    labelStyle: { top: '50%', left: '84.8%' },
  },
  {
    id: 'Humor',
    startDeg: 45,
    endDeg: 135,
    labelStyle: { top: '84.8%', left: '50%' },
  },
  {
    id: 'Disengage',
    startDeg: 135,
    endDeg: 225,
    labelStyle: { top: '50%', left: '15.2%' },
  },
];

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 180) % 360 + 360) % 360 - 180;
  if (diff === -180) diff = 180;
  return diff;
}

export function GeneralPlayWheel({
  currentComment,
  onSubmitCategory,
  themeVariant = 'cyan',
}: GeneralPlayWheelProps) {
  const isMagenta = themeVariant === 'magenta';
  const [wheelAngleDeg, setWheelAngleDeg] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelAngleRef = useRef(0);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    lastPointerAngleDeg: number;
    totalTravelPx: number;
    downCategory: ResponseCategory | null;
  } | null>(null);
  const wheelStepCooldownRef = useRef(0);

  const activeCategory = getCategoryAtTopArrow(wheelAngleDeg);

  const updateAngle = (next: number) => {
    wheelAngleRef.current = next;
    setWheelAngleDeg(next);
  };

  // Keyboard navigation: Left/Right arrows rotate circle; Enter/Space submits active top category
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateAngle(snapWheelRotation(wheelAngleRef.current) - 90);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateAngle(snapWheelRotation(wheelAngleRef.current) + 90);
      } else if (
        (e.key === 'Enter' || e.key === ' ') &&
        document.activeElement?.tagName !== 'BUTTON'
      ) {
        e.preventDefault();
        if (currentComment) {
          onSubmitCategory(getCategoryAtTopArrow(wheelAngleRef.current));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentComment, onSubmitCategory]);

  const getPointerAngleFromCenter = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not intercept clicks inside the center speech bubble button
    if ((e.target as HTMLElement).closest('[data-center-bubble="true"]')) {
      return;
    }
    const targetCatEl = (e.target as HTMLElement).closest('[data-wheel-category]');
    const downCatAttr = targetCatEl?.getAttribute('data-wheel-category') as ResponseCategory | null;
    const downCategory =
      downCatAttr && WHEEL_CATEGORY_ORDER.includes(downCatAttr) ? downCatAttr : null;

    e.currentTarget.setPointerCapture(e.pointerId);
    const angle = getPointerAngleFromCenter(e.clientX, e.clientY);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastPointerAngleDeg: angle,
      totalTravelPx: 0,
      downCategory,
    };
    setIsDragging(true);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    drag.totalTravelPx = Math.max(drag.totalTravelPx, Math.hypot(dx, dy));

    const nextPointerAngle = getPointerAngleFromCenter(e.clientX, e.clientY);
    const delta = shortestAngleDelta(drag.lastPointerAngleDeg, nextPointerAngle);
    drag.lastPointerAngleDeg = nextPointerAngle;

    updateAngle(wheelAngleRef.current + delta);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);

    if (drag.totalTravelPx < 7) {
      // Tap/click on a quadrant rotates that quadrant smoothly to the top arrow
      let clickedCategory = drag.downCategory;
      if (!clickedCategory) {
        const hitEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-wheel-category]');
        const attr = hitEl?.getAttribute('data-wheel-category') as ResponseCategory | null;
        if (attr && WHEEL_CATEGORY_ORDER.includes(attr)) {
          clickedCategory = attr;
        }
      }
      if (clickedCategory) {
        updateAngle(getShortestRotationForCategory(wheelAngleRef.current, clickedCategory));
        return;
      }
    }

    updateAngle(snapWheelRotation(wheelAngleRef.current));
  };

  const handleWheelPointerCancel = () => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setIsDragging(false);
    updateAngle(snapWheelRotation(wheelAngleRef.current));
  };

  const handleMouseWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - wheelStepCooldownRef.current < 130) return;
    const dominantDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(dominantDelta) < 4) return;
    wheelStepCooldownRef.current = now;
    const dir = dominantDelta > 0 ? 90 : -90;
    updateAngle(snapWheelRotation(wheelAngleRef.current) + dir);
  };

  return (
    <div className="relative flex flex-col items-center justify-center w-full">
      <div
        ref={wheelRef}
        data-testid="general-play-wheel"
        data-active-category={activeCategory}
        onPointerDown={handleWheelPointerDown}
        onPointerMove={handleWheelPointerMove}
        onPointerUp={handleWheelPointerUp}
        onPointerCancel={handleWheelPointerCancel}
        onWheel={handleMouseWheel}
        style={{ touchAction: 'none' }}
        className="relative w-[372px] h-[372px] sm:w-[580px] sm:h-[580px] lg:w-[620px] lg:h-[620px] flex items-center justify-center select-none cursor-grab active:cursor-grabbing"
      >
        {/* Fixed downward arrow pointing to the top of the circle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-3.5 sm:-top-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center"
        >
          <svg
            viewBox="0 0 56 44"
            className="w-11 h-9 sm:w-14 sm:h-11"
            style={{
              filter: isMagenta
                ? 'drop-shadow(0 0 12px rgba(255, 56, 178, 0.95)) drop-shadow(0 4px 10px rgba(48, 0, 32, 0.78))'
                : 'drop-shadow(0 0 12px rgba(0, 245, 255, 0.95)) drop-shadow(0 4px 10px rgba(0, 20, 42, 0.78))',
            }}
          >
            <defs>
              <linearGradient id={`topArrowGrad-${themeVariant}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isMagenta ? '#FFF0FA' : '#ECFEFF'} />
                <stop offset="48%" stopColor={isMagenta ? '#FF5EC4' : '#38BDF8'} />
                <stop offset="100%" stopColor={isMagenta ? '#FF1493' : '#00E5FF'} />
              </linearGradient>
            </defs>
            <path
              d="M 8 6 L 48 6 L 28 38 Z"
              fill={`url(#topArrowGrad-${themeVariant})`}
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Outer ambient neon halo around wheel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 rounded-full"
          style={{
            boxShadow: isMagenta
              ? '0 28px 65px -12px rgba(48, 0, 32, 0.82), 0 0 42px rgba(255, 56, 184, 0.6)'
              : '0 28px 65px -12px rgba(0, 24, 48, 0.78), 0 0 42px rgba(0, 245, 255, 0.55)',
          }}
        />

        {/* Rotating 4-Category Synthwave Glossy Wheel */}
        <div
          className="relative w-full h-full rounded-full"
          style={{
            transform: `rotate(${wheelAngleDeg}deg)`,
            transition: isDragging
              ? 'none'
              : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <svg
            viewBox="0 0 400 400"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={`wedgeBaseGrad-${themeVariant}`} cx="50%" cy="35%" r="72%">
                <stop offset="0%" stopColor={isMagenta ? '#A0126B' : '#0D6E96'} stopOpacity="0.93" />
                <stop offset="55%" stopColor={isMagenta ? '#5B073D' : '#063B5B'} stopOpacity="0.96" />
                <stop offset="100%" stopColor={isMagenta ? '#2D021E' : '#021D33'} stopOpacity="0.98" />
              </radialGradient>

              <radialGradient id={`wedgeActiveGrad-${themeVariant}`} cx="50%" cy="35%" r="72%">
                <stop offset="0%" stopColor={isMagenta ? '#E62CA0' : '#26B8DF'} stopOpacity="0.95" />
                <stop offset="52%" stopColor={isMagenta ? '#940E63' : '#096994'} stopOpacity="0.96" />
                <stop offset="100%" stopColor={isMagenta ? '#4A0432' : '#033152'} stopOpacity="0.98" />
              </radialGradient>

              <linearGradient id={`neonRimGrad-${themeVariant}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isMagenta ? '#FFE6F8' : '#E0FFFF'} />
                <stop offset="45%" stopColor={isMagenta ? '#FF3BB8' : '#00F5FF'} />
                <stop offset="100%" stopColor={isMagenta ? '#F472B6' : '#38BDF8'} />
              </linearGradient>
            </defs>

            {/* Outer metallic neon base */}
            <circle
              cx="200"
              cy="200"
              r="195"
              fill={isMagenta ? '#260219' : '#02182B'}
              stroke={`url(#neonRimGrad-${themeVariant})`}
              strokeWidth="4"
            />

            {/* 4 Glossy Category Quadrants */}
            {WEDGE_SPECS.map((wedge) => {
              const isSelected = activeCategory === wedge.id;
              return (
                <path
                  key={wedge.id}
                  data-wheel-category={wedge.id}
                  d={describeWedgePath(200, 200, 72, 193, wedge.startDeg, wedge.endDeg)}
                  fill={
                    isSelected
                      ? `url(#wedgeActiveGrad-${themeVariant})`
                      : `url(#wedgeBaseGrad-${themeVariant})`
                  }
                  stroke={
                    isSelected
                      ? isMagenta
                        ? '#FFD1F2'
                        : '#BDFCFF'
                      : isMagenta
                        ? '#FF42B8'
                        : '#00E5FF'
                  }
                  strokeWidth={isSelected ? '2.6' : '1.6'}
                  className="cursor-pointer transition-colors duration-200"
                />
              );
            })}

            {/* Neon laser diagonal quadrant dividers */}
            {[-45, 45, 135, 225].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x1 = 200 + 72 * Math.cos(rad);
              const y1 = 200 + 72 * Math.sin(rad);
              const x2 = 200 + 193 * Math.cos(rad);
              const y2 = 200 + 193 * Math.sin(rad);
              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isMagenta ? '#FFACE6' : '#9BF8FF'}
                  strokeWidth="2.2"
                  strokeOpacity="0.9"
                />
              );
            })}

            {/* Inner neon hub ring surrounding the center comment bubble */}
            <circle
              cx="200"
              cy="200"
              r="72"
              fill={isMagenta ? 'rgba(56, 4, 38, 0.88)' : 'rgba(4, 34, 58, 0.88)'}
              stroke={`url(#neonRimGrad-${themeVariant})`}
              strokeWidth="3"
            />
          </svg>

          {/* 4 Upright Counter-Rotated Quadrant Labels (ONLY Name + Description) */}
          {WEDGE_SPECS.map((wedge) => {
            const cat = CATEGORY_MAP.get(wedge.id);
            if (!cat) return null;
            const isSelected = activeCategory === wedge.id;

            return (
              <div
                key={wedge.id}
                data-wheel-category={wedge.id}
                data-testid={`wheel-quadrant-${wedge.id}`}
                style={{
                  top: wedge.labelStyle.top,
                  left: wedge.labelStyle.left,
                  transform: `translate(-50%, -50%) rotate(${-wheelAngleDeg}deg)`,
                  transition: isDragging
                    ? 'none'
                    : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="absolute z-20 w-[96px] sm:w-[144px] lg:w-[154px] text-center cursor-pointer px-1"
              >
                <div
                  className="font-display text-[12.5px] sm:text-lg lg:text-xl font-bold tracking-tight leading-tight transition-colors duration-150"
                  style={{
                    color: isSelected ? '#FFFFFF' : isMagenta ? '#FFD6F3' : '#BDFCFF',
                    textShadow: isSelected
                      ? isMagenta
                        ? '0 0 14px rgba(255, 72, 188, 0.95), 0 2px 4px rgba(0,0,0,0.85)'
                        : '0 0 14px rgba(0, 245, 255, 0.95), 0 2px 4px rgba(0,0,0,0.85)'
                      : '0 2px 4px rgba(0,0,0,0.8)',
                  }}
                >
                  {cat.title}
                </div>
                <p
                  className="mt-0.5 sm:mt-1 text-[8.4px] sm:text-[11px] lg:text-[11.5px] font-medium leading-[1.16] sm:leading-snug"
                  style={{
                    color: isSelected
                      ? isMagenta
                        ? '#FFF0FA'
                        : '#F0FDFF'
                      : isMagenta
                        ? '#FFD1F0'
                        : '#BFEFFF',
                    textShadow: '0 1px 3px rgba(0,0,0,0.85)',
                  }}
                >
                  {cat.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Fixed Overhead Specular Glass Gloss Reflection (does not spin with wheel) */}
        <svg
          viewBox="0 0 400 400"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full z-20"
        >
          <defs>
            <linearGradient id={`fixedGlassShineArc-${themeVariant}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <ellipse
            cx="200"
            cy="94"
            rx="126"
            ry="52"
            fill={`url(#fixedGlassShineArc-${themeVariant})`}
          />
        </svg>

        {/* Center Generated Comment Speech Bubble (Clickable to Submit Active Top Category) */}
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-30"
        >
          {currentComment ? (
            <button
              key={currentComment.id}
              type="button"
              data-center-bubble="true"
              data-testid="active-comment-bubble"
              aria-label={`Submit comment to ${activeCategory}`}
              onClick={() => onSubmitCategory(activeCategory)}
              className="pointer-events-auto group relative w-[158px] sm:w-[238px] lg:w-[258px] min-h-[98px] sm:min-h-[134px] lg:min-h-[144px] rounded-[22px] rounded-bl-[6px] px-3 sm:px-5 py-3 sm:py-4 flex items-center justify-center text-center backdrop-blur-md animate-ambient-gradient animate-bubble-pop transition-all duration-200 hover:-translate-y-1 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              style={
                isMagenta
                  ? {
                      backgroundImage:
                        'linear-gradient(138deg, #FFEBF8 0%, #FFB5E8 34%, #FF7BD4 68%, #FFC2EC 100%)',
                      border: '2px solid #FFF0FA',
                      boxShadow:
                        '0 18px 36px -10px rgba(56, 0, 36, 0.72), 0 0 32px rgba(255, 160, 224, 0.88), inset 0 2px 0 rgba(255, 255, 255, 0.92), inset 0 -5px 12px rgba(176, 18, 114, 0.3)',
                    }
                  : {
                      backgroundImage:
                        'linear-gradient(138deg, #E0F4FF 0%, #9EE6FF 34%, #67D7FF 68%, #A6F0FF 100%)',
                      border: '2px solid #E6FFFF',
                      boxShadow:
                        '0 18px 36px -10px rgba(0, 26, 52, 0.72), 0 0 32px rgba(158, 238, 255, 0.85), inset 0 2px 0 rgba(255, 255, 255, 0.92), inset 0 -5px 12px rgba(14, 116, 168, 0.32)',
                    }
              }
            >
              {/* Glossy upper specular curved reflection */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 top-1 h-7 sm:h-10 rounded-t-[18px]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255, 255, 255, 0.75) 0%, rgba(255, 255, 255, 0.14) 75%, transparent 100%)',
                }}
              />

              {/* Hover aura glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1 rounded-[26px] rounded-bl-[8px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                style={{
                  boxShadow: isMagenta
                    ? '0 0 34px 4px rgba(255, 186, 235, 0.9)'
                    : '0 0 34px 4px rgba(190, 252, 255, 0.85)',
                }}
              />

              {/* Bottom-left glossy speech bubble tail */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 left-3 w-4 h-4 sm:w-5 sm:h-5 rotate-45 rounded-br-[4px]"
                style={
                  isMagenta
                    ? {
                        background: '#FF8AD8',
                        borderRight: '2px solid #FFF0FA',
                        borderBottom: '2px solid #FFF0FA',
                        boxShadow: '2px 3px 10px rgba(255, 64, 184, 0.6)',
                      }
                    : {
                        background: '#7AE0FF',
                        borderRight: '2px solid #E6FFFF',
                        borderBottom: '2px solid #E6FFFF',
                        boxShadow: '2px 3px 10px rgba(0, 229, 255, 0.6)',
                      }
                }
              />

              <p
                data-testid="active-comment-text"
                className={`relative z-10 font-semibold break-words whitespace-normal ${
                  currentComment.comment.length > 76
                    ? 'text-[9.8px] sm:text-[12.5px] lg:text-[13.5px] leading-[1.26] sm:leading-[1.32]'
                    : currentComment.comment.length > 58
                      ? 'text-[10.5px] sm:text-[13.5px] lg:text-[14.5px] leading-[1.28] sm:leading-snug'
                      : 'text-[11px] sm:text-[14.5px] lg:text-[15.5px] leading-[1.3] sm:leading-snug'
                } ${isMagenta ? 'text-[#3B0326]' : 'text-[#03243B]'}`}
              >
                {currentComment.comment}
              </p>
            </button>
          ) : (
            <div
              className={`pointer-events-auto rounded-2xl px-4 py-3 text-center border ${
                isMagenta
                  ? 'bg-[#46042E]/90 border-[#FF85DC]/50'
                  : 'bg-[#042A44]/90 border-[#7DF9FF]/50'
              }`}
            >
              <p className={`text-xs sm:text-sm ${isMagenta ? 'text-[#FFF0FA]' : 'text-[#E0FFFF]'}`}>
                Loading comments...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
