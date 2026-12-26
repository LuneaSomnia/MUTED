import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Download, Lock, Sparkles } from 'lucide-react';
import { ARCHETYPES, CASUAL_MARGINS, TIERS } from '../game/constants';
import { getTierForPoints, getUnlockedMargins, sanitizeUsername } from '../game/rules';
import type { ArchetypeDefinition, MarginDefinition, PlayerProfile } from '../game/types';
import { downloadCombinedCollectibleCard } from '../utils/cardDownload';
import { preloadImage, preloadImages, scheduleIdlePreload } from '../utils/imagePreload';
import { ArchetypeEmblem } from './ui/Emblems';
import { FramedCollectibleCard } from './ui/FramedCollectibleCard';

interface ProfileArmouryViewProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onBackHome: () => void;
}

const STARDUST_NODES = [
  { top: '6%', left: '8%', size: 4, delay: '0s' },
  { top: '12%', left: '24%', size: 3, delay: '0.25s' },
  { top: '8%', left: '44%', size: 5, delay: '0.5s' },
  { top: '15%', left: '66%', size: 3, delay: '0.15s' },
  { top: '7%', left: '86%', size: 4, delay: '0.4s' },
  { top: '24%', left: '14%', size: 3, delay: '0.6s' },
  { top: '28%', left: '38%', size: 4, delay: '0.2s' },
  { top: '22%', left: '78%', size: 5, delay: '0.45s' },
  { top: '34%', left: '92%', size: 3, delay: '0.1s' },
  { top: '42%', left: '5%', size: 4, delay: '0.35s' },
  { top: '48%', left: '52%', size: 3, delay: '0.55s' },
  { top: '52%', left: '84%', size: 4, delay: '0.2s' },
  { top: '64%', left: '12%', size: 5, delay: '0.4s' },
  { top: '68%', left: '34%', size: 3, delay: '0.1s' },
  { top: '62%', left: '68%', size: 4, delay: '0.65s' },
  { top: '74%', left: '91%', size: 3, delay: '0.3s' },
  { top: '82%', left: '20%', size: 4, delay: '0.5s' },
  { top: '86%', left: '48%', size: 5, delay: '0.25s' },
  { top: '88%', left: '74%', size: 3, delay: '0.45s' },
  { top: '92%', left: '9%', size: 3, delay: '0.15s' },
];

const HOW_TO_PLAY_STEPS = [
  "When you open MUTED and land on the homepage, choose either the 'General Play' tab or the 'Daily Challenge' tab.",
  'When you pick either of the two tabs, a respective page will appear with instructions on what your goal for the game session is.',
  'After the countdown, the game will start and there will be a wheel with 4 categories displayed while at the center a comment is shown.',
  'Turn the wheel clockwise or anticlockwise to pick the right category upon which the arrow at the top should point.',
  'When you are certain of the category, click the comment itself to submit your answer.',
  'Once you click the comment, a new one is immediately shown after and the page is momentarily populated with emojis.',
  'The most appropriate category for a comment (if chosen) will display different emojis from the rest if they were picked, meaning you as the player can get to know if the category you picked was the most suited one for that specific comment (or not).',
  'Once the timer runs out, your total count will be shown in the Scoreboard page along with comments you would have miscategorized.',
  "That's it! Happy gaming and do not forget to leave your feedback on the game to help better it!!!",
] as const;

const JIGSAW_QUADRANTS = [
  { posClass: 'top-0 left-0', imgOffset: { top: '0%', left: '0%' } },
  { posClass: 'top-0 right-0', imgOffset: { top: '0%', left: '-100%' } },
  { posClass: 'bottom-0 left-0', imgOffset: { top: '-100%', left: '0%' } },
  { posClass: 'bottom-0 right-0', imgOffset: { top: '-100%', left: '-100%' } },
] as const;

export function ProfileArmouryView({
  profile,
  onUpdateProfile,
  onBackHome,
}: ProfileArmouryViewProps) {
  const [nameInput, setNameInput] = useState(profile.username);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNameInput(profile.username);
  }, [profile.username]);

  const casualTier = getTierForPoints(profile.casualPoints);
  const unlockedMargins = getUnlockedMargins(profile.casualPoints);

  const completedArchetypes = ARCHETYPES.filter(
    (arch) => getTierForPoints(profile.archetypePoints[arch.id] ?? 0).isComplete
  );

  const selectedArchetype: ArchetypeDefinition =
    completedArchetypes.find((a) => a.counterPersona.id === profile.selectedAvatarId) ??
    completedArchetypes[0] ??
    ARCHETYPES[0];

  const selectedMargin: MarginDefinition | null =
    unlockedMargins.find((m) => m.id === profile.selectedMarginId) ??
    unlockedMargins[0] ??
    null;

  const isSelectedAvatarCompleted = completedArchetypes.some(
    (a) => a.counterPersona.id === selectedArchetype.counterPersona.id
  );

  // Preload the active avatar/frame combo eagerly so switching cards or margins displays uniformly
  useEffect(() => {
    void preloadImages(
      [
        isSelectedAvatarCompleted ? selectedArchetype.counterPersona.imageSrc : undefined,
        selectedMargin?.borderImageSrc,
      ],
      'high'
    );
  }, [isSelectedAvatarCompleted, selectedArchetype.counterPersona.imageSrc, selectedMargin?.borderImageSrc]);

  // Idle-preload all unlocked or partially revealed (50+ pts) Counter-Persona cards and Margin Borders
  const unlockedPreloadKey = [
    ...ARCHETYPES.filter((arch) => (profile.archetypePoints[arch.id] ?? 0) >= 50).map(
      (arch) => arch.counterPersona.imageSrc ?? ''
    ),
    ...unlockedMargins.map((margin) => margin.borderImageSrc ?? ''),
  ]
    .filter(Boolean)
    .join('|');

  useEffect(() => {
    if (!unlockedPreloadKey) return;
    return scheduleIdlePreload(unlockedPreloadKey.split('|'));
  }, [unlockedPreloadKey]);

  const handleSaveUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeUsername(nameInput);
    if (!cleaned) return;
    onUpdateProfile({
      ...profile,
      username: cleaned,
    });
    setNameInput(cleaned);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };


  return (
    <div className="min-h-screen relative overflow-x-clip flex flex-col">
      {/* Luminous Cyberpunk Neon Hot Gold & Rich Royal Gold Stardust Aurora Background */}
      <div
        data-testid="profile-gold-bg"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(148deg, #9A5B00 0%, #D98A00 24%, #FFD23F 50%, #F59E0B 76%, #7C4700 100%)',
          }}
        />
        <div
          className="absolute inset-0 animate-aurora-sweep opacity-95"
          style={{
            backgroundImage:
              'linear-gradient(120deg, rgba(255, 215, 0, 0.56) 0%, rgba(255, 244, 158, 0.48) 24%, rgba(168, 98, 0, 0.22) 48%, rgba(255, 232, 118, 0.56) 72%, rgba(217, 134, 0, 0.44) 100%)',
          }}
        />
        {/* Luminous Stardust Sparkle Layer */}
        {STARDUST_NODES.map((dot, idx) => (
          <span
            key={idx}
            className="absolute rounded-full animate-star-twinkle"
            style={{
              top: dot.top,
              left: dot.left,
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              animationDelay: dot.delay,
              background: '#FFFDF0',
              boxShadow: '0 0 12px 3px rgba(255, 248, 175, 0.95)',
            }}
          />
        ))}
      </div>

      {/* Top Navigation */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          data-testid="profile-home-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl backdrop-blur-sm text-sm font-semibold text-[#FFFBEB] whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          style={{
            background:
              'linear-gradient(145deg, rgba(66, 38, 2, 0.9) 0%, rgba(36, 20, 2, 0.95) 100%)',
            border: '1.5px solid #FFE885',
            boxShadow:
              '0 10px 22px -8px rgba(32, 16, 0, 0.72), 0 0 18px rgba(255, 224, 96, 0.55), inset 0 1px 0 rgba(255,255,255,0.45)',
          }}
        >
          <ArrowLeft className="w-4 h-4 text-[#FFE885]" />
          <span>Home</span>
        </button>
      </header>

      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 pb-16 pt-2 space-y-10">

        {/* How To Play MUTED Section */}
        <section
          aria-labelledby="how-to-play-heading"
          data-testid="profile-how-to-play"
          className="relative rounded-[26px] p-6 sm:p-8 backdrop-blur-sm overflow-hidden"
          style={{
            background:
              'linear-gradient(145deg, rgba(68, 38, 2, 0.9) 0%, rgba(36, 20, 2, 0.94) 55%, rgba(84, 48, 4, 0.92) 100%)',
            border: '1.5px solid #FFE885',
            boxShadow:
              '0 18px 36px -10px rgba(32, 16, 0, 0.72), 0 5px 0 0 rgba(48, 26, 2, 0.9), 0 0 28px rgba(255, 224, 96, 0.58), inset 0 1.5px 0 rgba(255, 255, 255, 0.55)',
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-1.5 h-12 rounded-t-[20px]"
            style={{
              background:
                'linear-gradient(180deg, rgba(255, 250, 210, 0.24) 0%, transparent 100%)',
            }}
          />

          <div className="relative z-10 space-y-4">
            <h2
              id="how-to-play-heading"
              className="font-display text-2xl sm:text-3xl font-bold text-[#FFFDF5]"
            >
              How To Play MUTED
            </h2>

            <ol className="space-y-2.5 text-sm sm:text-base text-[#FEF3C7] leading-relaxed">
              {HOW_TO_PLAY_STEPS.map((step, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="font-display font-bold text-[#FFE27A] tabular-nums shrink-0 w-5 text-right">
                    {index + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Identity & Summary Tabs (3D Ultra-Realistic Glossy Cosmic-Gold Finish) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div
            data-testid="profile-identity-tab"
            className="lg:col-span-7 relative rounded-[26px] p-6 sm:p-8 backdrop-blur-sm overflow-hidden flex flex-col justify-between gap-5"
            style={{
              background:
                'linear-gradient(145deg, rgba(68, 38, 2, 0.9) 0%, rgba(36, 20, 2, 0.94) 55%, rgba(84, 48, 4, 0.92) 100%)',
              border: '1.5px solid #FFE885',
              boxShadow:
                '0 18px 36px -10px rgba(32, 16, 0, 0.72), 0 5px 0 0 rgba(48, 26, 2, 0.9), 0 0 28px rgba(255, 224, 96, 0.58), inset 0 1.5px 0 rgba(255, 255, 255, 0.55)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-1.5 h-12 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 250, 210, 0.24) 0%, transparent 100%)',
              }}
            />

            <div className="relative z-10 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FFE27A]">
                Player Profile &amp; Royal Armoury
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFDF5]">
                {profile.username}
              </h1>
            </div>

            <form onSubmit={handleSaveUsername} className="relative z-10 space-y-3">
              <label htmlFor="profile-username" className="block text-sm font-medium text-[#FEF3C7]">
                Display Name (shown on Feedback Wall &amp; Collectible Cards)
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="profile-username"
                  type="text"
                  maxLength={32}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Enter your profile name"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1A0E00]/90 border border-[#FFE27A]/50 text-[#FFFBEB] text-sm focus:outline-none focus:border-[#FFF3B0]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl font-display text-sm font-bold text-[#241100] whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, #FFF5AE 0%, #FFD026 52%, #E09100 100%)',
                    border: '1.5px solid #FFFCE0',
                    boxShadow:
                      '0 8px 20px -6px rgba(32, 16, 0, 0.7), 0 0 18px rgba(255, 224, 92, 0.72), inset 0 1px 0 rgba(255,255,255,0.8)',
                  }}
                >
                  {savedNotice ? <Check className="w-4 h-4" /> : null}
                  <span>{savedNotice ? 'Saved' : 'Save Name'}</span>
                </button>
              </div>
            </form>
          </div>

          <div
            data-testid="profile-stats-tab"
            className="lg:col-span-5 relative rounded-[26px] p-6 sm:p-8 backdrop-blur-sm overflow-hidden flex flex-col justify-between gap-5"
            style={{
              background:
                'linear-gradient(145deg, rgba(68, 38, 2, 0.9) 0%, rgba(36, 20, 2, 0.94) 55%, rgba(84, 48, 4, 0.92) 100%)',
              border: '1.5px solid #FFE885',
              boxShadow:
                '0 18px 36px -10px rgba(32, 16, 0, 0.72), 0 5px 0 0 rgba(48, 26, 2, 0.9), 0 0 28px rgba(255, 224, 96, 0.58), inset 0 1.5px 0 rgba(255, 255, 255, 0.55)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-1.5 h-12 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 250, 210, 0.24) 0%, transparent 100%)',
              }}
            />

            <div className="relative z-10 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-[#FDE68A]">General Play Points</p>
                <p className="font-display text-3xl font-bold tabular-nums text-[#FFFDF5]">
                  {profile.casualPoints}
                </p>
                <p className="text-xs text-[#FFE89E]">
                  {casualTier.tier ? `${casualTier.tier} Tier` : 'Unranked'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#FDE68A]">Daily Challenge Points</p>
                <p className="font-display text-3xl font-bold tabular-nums text-[#FFFDF5]">
                  {profile.dailyPoints}
                </p>
                <p className="text-xs text-[#FFE89E]">
                  {completedArchetypes.length} / {ARCHETYPES.length} Cards Complete
                </p>
              </div>
            </div>

            <div className="relative z-10 pt-3 border-t border-[#FFE885]/25 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#FEF3C7]">
                <span>General Play Frame Progression</span>
                <span className="tabular-nums font-medium">
                  {casualTier.nextThreshold
                    ? `${profile.casualPoints} / ${casualTier.nextThreshold} pts (${casualTier.nextTier})`
                    : 'Expert Complete (200+ pts)'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#1A0E00]/80 border border-[#FFE885]/30 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (profile.casualPoints / 200) * 100)}%`,
                    background: 'linear-gradient(90deg, #FFE45E, #FFD026, #FFF6B0)',
                    boxShadow: '0 0 12px rgba(255, 224, 92, 0.85)',
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Daily Challenge Counter-Persona Avatar Cards (Luxurious Vaporwave Golden + Gloss + Neon Outlines) */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#241100]"
              style={{ textShadow: '0 1px 0 rgba(255, 248, 200, 0.65)' }}
            >
              Counter-Persona Avatar Cards
            </h2>
            <p className="text-sm font-medium text-[#3D1F00]">
              Each Daily Challenge archetype builds toward its Counter-Persona. Earn 50 (Novice),
              100 (Competent), 150 (Proficient), and 200 (Expert) Composure Points to assemble all
              4 puzzle pieces.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ARCHETYPES.map((arch) => {
              const pts = profile.archetypePoints[arch.id] ?? 0;
              const tierInfo = getTierForPoints(pts);
              const isUnlocked = tierInfo.isComplete;
              const isSelected =
                isUnlocked && selectedArchetype.counterPersona.id === arch.counterPersona.id;

              return (
                <div
                  key={arch.id}
                  data-testid={`avatar-card-${arch.id}`}
                  data-unlocked={isUnlocked ? 'true' : 'false'}
                  className={`group relative rounded-[26px] p-5 sm:p-6 backdrop-blur-sm flex flex-col justify-between gap-4 animate-ambient-gradient transition-all duration-300 hover:-translate-y-1.5 overflow-hidden ${
                    isUnlocked ? 'animate-golden-reveal' : ''
                  }`}
                  style={{
                    backgroundImage: isUnlocked
                      ? 'linear-gradient(138deg, rgba(188, 114, 10, 0.92) 0%, rgba(118, 64, 4, 0.94) 45%, rgba(218, 138, 18, 0.9) 76%, rgba(84, 44, 2, 0.95) 100%)'
                      : 'linear-gradient(138deg, rgba(132, 76, 6, 0.88) 0%, rgba(74, 38, 2, 0.93) 48%, rgba(154, 90, 8, 0.88) 80%, rgba(54, 28, 2, 0.95) 100%)',
                    border: isSelected
                      ? '2px solid #FFFFFF'
                      : isUnlocked
                        ? '2px solid #FFF3A8'
                        : '1.5px solid #FFD66B',
                    boxShadow: isUnlocked
                      ? '0 0 32px rgba(255, 232, 112, 0.82), 0 20px 42px -12px rgba(34, 16, 0, 0.78), 0 5px 0 0 rgba(52, 28, 2, 0.9), inset 0 2px 0 rgba(255, 255, 255, 0.72)'
                      : '0 0 22px rgba(255, 210, 64, 0.45), 0 18px 34px -10px rgba(34, 16, 0, 0.74), 0 5px 0 0 rgba(48, 26, 2, 0.9), inset 0 1.5px 0 rgba(255, 244, 180, 0.5)',
                  }}
                >
                  {/* Glossy upper specular highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-1.5 h-12 rounded-t-[20px]"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 248, 205, 0.06) 75%, transparent 100%)',
                    }}
                  />
                  {/* Gentle hover glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-[28px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{
                      boxShadow: isUnlocked
                        ? '0 0 40px 6px rgba(255, 242, 140, 0.9)'
                        : '0 0 30px 3px rgba(255, 218, 92, 0.68)',
                    }}
                  />

                  <div className="relative z-10 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#FFFDF5]">
                          {arch.counterPersona.name}
                        </h3>
                        <p className="text-xs font-medium text-[#FFE699]">Counter to {arch.name}</p>
                      </div>
                      <span className="font-display text-sm font-bold tabular-nums text-[#FFF3B0]">
                        {pts} / 200
                      </span>
                    </div>

                    {/* 2x2 Jigsaw Puzzle Display (reveals 1/4 per 50 pts; full portrait at 200 pts) */}
                    {isUnlocked && arch.counterPersona.imageSrc ? (
                      <div
                        data-testid={`avatar-artwork-${arch.id}`}
                        className="relative rounded-xl bg-[#1D0F00]/92 border border-[#FFF3A8]/65 p-2 overflow-hidden flex items-center justify-center"
                      >
                        <img
                          src={arch.counterPersona.imageSrc}
                          alt={arch.counterPersona.name}
                          loading="lazy"
                          decoding="sync"
                          className="w-full max-w-[180px] aspect-[3/4] object-cover object-center rounded-lg"
                        />
                      </div>
                    ) : (
                      <div
                        data-testid={
                          arch.counterPersona.imageSrc
                            ? tierInfo.piecesUnlocked > 0
                              ? `avatar-artwork-partial-${arch.id}`
                              : `avatar-artwork-hidden-${arch.id}`
                            : undefined
                        }
                        data-pieces={tierInfo.piecesUnlocked}
                        className="relative rounded-xl bg-[#1D0F00]/92 border border-[#FFE27A]/40 p-2 overflow-hidden flex items-center justify-center"
                      >
                        <div className="relative w-full max-w-[180px] aspect-[3/4] rounded-lg overflow-hidden bg-[#140A00]">
                          {/* Emblem fallback shown behind transparent unlocked quadrants when custom art is not yet assigned */}
                          {!arch.counterPersona.imageSrc && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <ArchetypeEmblem
                                archetypeId={arch.id}
                                primaryHex={arch.counterPersona.primaryHex}
                                secondaryHex={arch.counterPersona.secondaryHex}
                                size="md"
                              />
                            </div>
                          )}

                          {/* 2x2 Jigsaw Grid: unlocked quadrants reveal their exact 25% slice; locked stay opaque */}
                          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
                            {TIERS.map((tier, idx) => {
                              const pieceUnlocked = idx < tierInfo.piecesUnlocked;
                              const quad = JIGSAW_QUADRANTS[idx];
                              return (
                                <div
                                  key={tier.name}
                                  data-testid={`jigsaw-piece-${arch.id}-${idx}`}
                                  data-unlocked={pieceUnlocked ? 'true' : 'false'}
                                  className={`relative overflow-hidden border border-[#FFE27A]/35 flex items-center justify-center ${
                                    pieceUnlocked
                                      ? arch.counterPersona.imageSrc
                                        ? 'ring-1 ring-inset ring-[#FFF3A8]/55'
                                        : 'bg-transparent'
                                      : 'bg-[#140900]'
                                  }`}
                                >
                                  {pieceUnlocked && arch.counterPersona.imageSrc ? (
                                    <img
                                      src={arch.counterPersona.imageSrc}
                                      alt={`${arch.counterPersona.name} piece ${idx + 1}`}
                                      loading="lazy"
                                      decoding="sync"
                                      className="pointer-events-none select-none object-cover object-center"
                                      style={{
                                        position: 'absolute',
                                        width: '200%',
                                        height: '200%',
                                        maxWidth: 'none',
                                        top: quad.imgOffset.top,
                                        left: quad.imgOffset.left,
                                      }}
                                    />
                                  ) : !pieceUnlocked ? (
                                    <span className="relative z-10 text-[11px] font-semibold text-[#FDE68A] tabular-nums flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      {tier.requiredPoints}
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-[#FEF3C7] leading-relaxed">
                      {arch.counterPersona.description}
                    </p>
                    <p className="text-xs text-[#FFFDF5]">
                      Mastery:{' '}
                      <span className="font-semibold text-[#FFE47A]">
                        {arch.counterPersona.mastery}
                      </span>
                    </p>
                  </div>

                  <div className="relative z-10 pt-3 border-t border-[#FFE885]/25 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#FDE68A] tabular-nums flex items-center gap-1.5">
                      {isUnlocked && <Sparkles className="w-3.5 h-3.5 text-[#FFF5B8]" />}
                      <span>
                        {tierInfo.piecesUnlocked} / 4 pieces ·{' '}
                        {isUnlocked ? 'Unlocked' : tierInfo.tier ?? 'Locked'}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      onPointerEnter={() => {
                        if (isUnlocked && arch.counterPersona.imageSrc) {
                          void preloadImage(arch.counterPersona.imageSrc, 'high');
                        }
                      }}
                      onFocus={() => {
                        if (isUnlocked && arch.counterPersona.imageSrc) {
                          void preloadImage(arch.counterPersona.imageSrc, 'high');
                        }
                      }}
                      onClick={() =>
                        onUpdateProfile({
                          ...profile,
                          selectedAvatarId: arch.counterPersona.id,
                        })
                      }
                      className="px-3.5 py-1.5 min-h-[38px] rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
                      style={
                        isUnlocked
                          ? {
                              background:
                                'linear-gradient(135deg, #FFF5B2 0%, #FFD026 55%, #E69500 100%)',
                              color: '#241100',
                              border: '1px solid #FFFCE0',
                              boxShadow: '0 0 14px rgba(255, 224, 92, 0.72)',
                            }
                          : {
                              border: '1px solid rgba(255, 224, 118, 0.45)',
                              color: '#FFE89E',
                            }
                      }
                    >
                      {isUnlocked ? (isSelected ? 'Equipped' : 'Select Card') : 'Reach 200 pts'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* General Play Margin Tabs (Very Bright Luxurious Yellow, Hyper-Realistic Bubble Finish, Neon Outlines) */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#241100]"
              style={{ textShadow: '0 1px 0 rgba(255, 248, 200, 0.65)' }}
            >
              General Play Margin Borders
            </h2>
            <p className="text-sm font-medium text-[#3D1F00]">
              Unlock unique margin borders at 50, 100, 150, and 200 General Play Composure Points
              to frame your completed Counter-Persona cards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CASUAL_MARGINS.map((margin) => {
              const unlocked = profile.casualPoints >= margin.requiredPoints;
              const isSelected = selectedMargin?.id === margin.id;
              const isMinimalFrame =
                margin.id === 'margin_prism' ||
                margin.id === 'margin_vapor' ||
                margin.id === 'margin_sanctuary' ||
                margin.id === 'margin_sovereign';
              return (
                <div
                  key={margin.id}
                  data-testid={`margin-tab-${margin.id}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`group relative rounded-[28px] p-5 backdrop-blur-sm flex flex-col justify-between gap-4 animate-ambient-gradient transition-all duration-300 hover:-translate-y-1.5 overflow-hidden ${
                    unlocked ? 'animate-golden-reveal' : ''
                  }`}
                  style={{
                    backgroundImage:
                      'linear-gradient(142deg, #FFF7B0 0%, #FFE45E 34%, #FFD01E 68%, #FFEB7A 100%)',
                    border: isSelected
                      ? '2.5px solid #FFFFFF'
                      : unlocked
                        ? '2px solid #FFFCE0'
                        : '2px solid #FFF08A',
                    boxShadow: unlocked
                      ? '0 0 34px 2px rgba(255, 245, 132, 0.92), 0 18px 34px -12px rgba(56, 30, 0, 0.62), 0 5px 0 0 rgba(168, 106, 0, 0.72), inset 0 2px 0 rgba(255, 255, 255, 0.95), inset 0 -8px 16px rgba(196, 128, 0, 0.34)'
                      : '0 0 22px rgba(255, 232, 92, 0.65), 0 14px 28px -10px rgba(56, 30, 0, 0.56), 0 4px 0 0 rgba(154, 96, 0, 0.68), inset 0 2px 0 rgba(255, 255, 255, 0.88), inset 0 -6px 14px rgba(186, 118, 0, 0.3)',
                  }}
                >
                  {/* Hyper-realistic bubble top specular dome */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-1.5 h-11 rounded-t-[22px]"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 255, 255, 0.16) 72%, transparent 100%)',
                    }}
                  />
                  {/* Gentle hover glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-[30px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{
                      boxShadow: unlocked
                        ? '0 0 42px 6px rgba(255, 248, 150, 0.95)'
                        : '0 0 30px 4px rgba(255, 240, 120, 0.82)',
                    }}
                  />

                  <div
                    className={`relative z-10 ${
                      isMinimalFrame
                        ? 'flex flex-col items-center justify-center flex-1 gap-3 pt-1'
                        : 'space-y-2.5'
                    }`}
                  >
                    {!isMinimalFrame && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#4A2600] tabular-nums">
                          {margin.tier} · {margin.requiredPoints} pts
                        </span>
                        {unlocked ? (
                          <Sparkles className="w-4 h-4 text-[#6B3800]" />
                        ) : (
                          <Lock className="w-4 h-4 text-[#5C3100]" />
                        )}
                      </div>
                    )}

                    {margin.borderImageSrc && (
                      <div className={`${isMinimalFrame ? 'w-32' : 'w-24'} mx-auto`}>
                        {unlocked ? (
                          <div
                            data-testid={`margin-artwork-${margin.id}`}
                            className="relative aspect-[3/4] rounded-xl bg-[#2A1600]/85 p-1.5 border border-[#FFFCE0]/70 overflow-hidden"
                          >
                            <img
                              src={margin.borderImageSrc}
                              alt={margin.name}
                              loading="lazy"
                              decoding="sync"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        ) : (
                          <div
                            data-testid={`margin-artwork-hidden-${margin.id}`}
                            aria-label="Locked border design"
                            className="relative aspect-[3/4] rounded-xl bg-[#3D1F00]/22 border border-[#5C3100]/30 flex items-center justify-center"
                          >
                            <Lock className="w-6 h-6 text-[#5C3100]/70" />
                          </div>
                        )}
                      </div>
                    )}

                    <h3
                      className={`font-display font-bold text-[#241100] ${
                        isMinimalFrame ? 'text-[16px] text-center leading-snug' : 'text-lg'
                      }`}
                    >
                      {margin.name}
                    </h3>
                    {margin.description && (
                      <p className="text-xs font-medium text-[#3B1D00] leading-relaxed">
                        {margin.description}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked}
                    onPointerEnter={() => {
                      if (unlocked && margin.borderImageSrc) {
                        void preloadImage(margin.borderImageSrc, 'high');
                      }
                    }}
                    onFocus={() => {
                      if (unlocked && margin.borderImageSrc) {
                        void preloadImage(margin.borderImageSrc, 'high');
                      }
                    }}
                    onClick={() =>
                      onUpdateProfile({
                        ...profile,
                        selectedMarginId: margin.id,
                      })
                    }
                    className="relative z-10 w-full py-2.5 min-h-[42px] rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer disabled:opacity-55 disabled:pointer-events-none"
                    style={
                      unlocked
                        ? {
                            background: 'linear-gradient(145deg, #3D1F00 0%, #1F0F00 100%)',
                            color: '#FFFBEB',
                            border: '1px solid #FFF5AE',
                            boxShadow: '0 6px 14px -4px rgba(32, 16, 0, 0.55)',
                          }
                        : {
                            background: 'rgba(56, 28, 0, 0.14)',
                            color: '#3B1D00',
                            border: '1px solid rgba(56, 28, 0, 0.28)',
                          }
                    }
                  >
                    {unlocked
                      ? isSelected
                        ? 'Equipped Frame'
                        : 'Apply Frame'
                      : `Needs ${margin.requiredPoints} General Play pts`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Combined Showcase & High-Quality PNG Download (3D Glossy Cosmic Gold Tab) */}
        <section className="space-y-4">
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-[#241100]"
            style={{ textShadow: '0 1px 0 rgba(255, 248, 200, 0.65)' }}
          >
            Combine &amp; Download Collectible
          </h2>

          <div
            data-testid="profile-download-tab"
            className="relative rounded-[26px] p-6 sm:p-8 backdrop-blur-sm flex flex-col md:flex-row items-center gap-8 overflow-hidden"
            style={{
              background:
                'linear-gradient(145deg, rgba(68, 38, 2, 0.9) 0%, rgba(36, 20, 2, 0.94) 55%, rgba(84, 48, 4, 0.92) 100%)',
              border: '1.5px solid #FFE885',
              boxShadow:
                '0 18px 36px -10px rgba(32, 16, 0, 0.72), 0 5px 0 0 rgba(48, 26, 2, 0.9), 0 0 28px rgba(255, 224, 96, 0.58), inset 0 1.5px 0 rgba(255, 255, 255, 0.55)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-1.5 h-12 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 250, 210, 0.24) 0%, transparent 100%)',
              }}
            />

            {/* Live Combined Card Preview */}
            {((isSelectedAvatarCompleted && selectedArchetype.counterPersona.imageSrc) ||
              selectedMargin?.borderImageSrc) ? (
              <div className="relative z-10 w-60 sm:w-64 shrink-0 flex flex-col items-center gap-2.5">
                <FramedCollectibleCard
                  testId="profile-combined-preview"
                  imageSrc={
                    isSelectedAvatarCompleted
                      ? selectedArchetype.counterPersona.imageSrc
                      : undefined
                  }
                  borderImageSrc={selectedMargin?.borderImageSrc}
                  borderInset={selectedMargin?.borderInset}
                  alt={
                    isSelectedAvatarCompleted
                      ? selectedArchetype.counterPersona.name
                      : 'Locked Counter-Persona preview'
                  }
                  loading="lazy"
                  fetchPriority="low"
                  className="w-full"
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2 bg-[#1A0E00]">
                      {isSelectedAvatarCompleted ? (
                        <ArchetypeEmblem
                          archetypeId={selectedArchetype.id}
                          primaryHex={selectedArchetype.counterPersona.primaryHex}
                          secondaryHex={selectedArchetype.counterPersona.secondaryHex}
                          size="md"
                        />
                      ) : (
                        <Lock className="w-8 h-8 text-[#FFE27A]/55" />
                      )}
                      <span className="text-[11px] font-medium text-[#FDE68A]">
                        {isSelectedAvatarCompleted
                          ? selectedArchetype.counterPersona.name
                          : 'Complete a card to fill frame'}
                      </span>
                    </div>
                  }
                />
                <span className="text-[11px] font-medium text-[#FFE47A] text-center">
                  {selectedArchetype.counterPersona.name}
                  {selectedMargin ? ` · ${selectedMargin.name}` : ''}
                </span>
              </div>
            ) : (
              <div
                data-testid="profile-combined-preview"
                className="relative z-10 w-64 rounded-3xl p-2 shrink-0"
                style={{
                  background: selectedMargin
                    ? `linear-gradient(135deg, ${selectedMargin.primaryHex}, ${selectedMargin.secondaryHex})`
                    : 'rgba(255, 224, 118, 0.28)',
                }}
              >
                <div className="rounded-2xl bg-[#1A0E00] p-5 flex flex-col items-center text-center gap-3 border border-[#FFE885]/30">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-[#FDE68A]">
                    {profile.username}
                  </span>
                  <ArchetypeEmblem
                    archetypeId={selectedArchetype.id}
                    primaryHex={selectedArchetype.counterPersona.primaryHex}
                    secondaryHex={selectedArchetype.counterPersona.secondaryHex}
                    size="md"
                  />
                  <h3 className="font-display text-lg font-bold text-[#FFFDF5]">
                    {selectedArchetype.counterPersona.name}
                  </h3>
                  <p className="text-xs text-[#FEF3C7] italic">
                    {selectedArchetype.counterPersona.example}
                  </p>
                  <span className="text-[11px] font-medium text-[#FFE47A]">
                    {selectedMargin ? selectedMargin.name : 'No margin unlocked yet'}
                  </span>
                </div>
              </div>
            )}

            <div className="relative z-10 space-y-4 flex-1">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#FFFDF5]">
                {selectedArchetype.counterPersona.name}
                {selectedMargin ? ` + ${selectedMargin.name}` : ''}
              </h3>
              <p className="text-sm text-[#FEF3C7] leading-relaxed">
                {isSelectedAvatarCompleted
                  ? 'Your completed Counter-Persona card and chosen margin border are ready to export as a crisp 1080×1350 PNG image.'
                  : 'Complete any Counter-Persona avatar card (200 Daily Composure Points on that archetype) to unlock high-resolution PNG downloads.'}
              </p>
              <button
                type="button"
                disabled={!isSelectedAvatarCompleted}
                onClick={() =>
                  void downloadCombinedCollectibleCard({
                    archetype: selectedArchetype,
                    margin: selectedMargin,
                    username: profile.username,
                  })
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl font-display text-sm font-bold text-[#241100] whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, #FFF5AE 0%, #FFD026 52%, #E09100 100%)',
                  border: '1.5px solid #FFFCE0',
                  boxShadow:
                    '0 8px 20px -6px rgba(32, 16, 0, 0.7), 0 0 18px rgba(255, 224, 92, 0.72), inset 0 1px 0 rgba(255,255,255,0.8)',
                }}
              >
                <Download className="w-4 h-4" />
                <span>Download High-Quality Card</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
