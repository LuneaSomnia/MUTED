export type ThemeEnvId = 'home' | 'casual' | 'daily' | 'results' | 'armoury' | 'feedback';

export interface ThemeTokens {
  id: ThemeEnvId;
  primaryAccent: string;
  secondaryAccent: string;
  atmosphereBg: string;
  buttonGradient: string;
  glowShadow: string;
  borderAccent: string;
  ambientRadial: string;
}

export const SHARED_FOUNDATION = {
  bgPrimary: '#0B0D18',
  bgSecondary: '#14182A',
  bgElevated: '#1D2340',
  textPrimary: '#F4F5FF',
  textSecondary: '#B7BAD0',
  textMuted: '#858BA6',
};

export const PAGE_THEMES: Record<ThemeEnvId, ThemeTokens> = {
  home: {
    id: 'home',
    primaryAccent: '#8056FF',
    secondaryAccent: '#C16BFF',
    atmosphereBg: '#100D20',
    buttonGradient: 'linear-gradient(135deg, #8056FF 0%, #C16BFF 100%)',
    glowShadow: '0 10px 30px -8px rgba(128, 86, 255, 0.45)',
    borderAccent: 'rgba(193, 107, 255, 0.35)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(128, 86, 255, 0.22), transparent 70%)',
  },
  casual: {
    id: 'casual',
    primaryAccent: '#19D5E8',
    secondaryAccent: '#438DFF',
    atmosphereBg: '#081522',
    buttonGradient: 'linear-gradient(135deg, #19D5E8 0%, #438DFF 100%)',
    glowShadow: '0 10px 30px -8px rgba(25, 213, 232, 0.42)',
    borderAccent: 'rgba(25, 213, 232, 0.35)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(25, 213, 232, 0.2), transparent 70%)',
  },
  daily: {
    id: 'daily',
    primaryAccent: '#F04FAF',
    secondaryAccent: '#AD5CFF',
    atmosphereBg: '#190D21',
    buttonGradient: 'linear-gradient(135deg, #F04FAF 0%, #AD5CFF 100%)',
    glowShadow: '0 10px 30px -8px rgba(240, 79, 175, 0.45)',
    borderAccent: 'rgba(240, 79, 175, 0.38)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(240, 79, 175, 0.22), transparent 70%)',
  },
  results: {
    id: 'results',
    primaryAccent: '#39DBA7',
    secondaryAccent: '#8AF3CE',
    atmosphereBg: '#0A1C1B',
    buttonGradient: 'linear-gradient(135deg, #39DBA7 0%, #8AF3CE 100%)',
    glowShadow: '0 10px 30px -8px rgba(57, 219, 167, 0.4)',
    borderAccent: 'rgba(57, 219, 167, 0.36)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(57, 219, 167, 0.2), transparent 70%)',
  },
  armoury: {
    id: 'armoury',
    primaryAccent: '#F2BD62',
    secondaryAccent: '#E8D29B',
    atmosphereBg: '#17130E',
    buttonGradient: 'linear-gradient(135deg, #F2BD62 0%, #E8D29B 100%)',
    glowShadow: '0 10px 30px -8px rgba(242, 189, 98, 0.4)',
    borderAccent: 'rgba(242, 189, 98, 0.38)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(242, 189, 98, 0.18), transparent 70%)',
  },
  feedback: {
    id: 'feedback',
    primaryAccent: '#8056FF',
    secondaryAccent: '#C16BFF',
    atmosphereBg: '#100D20',
    buttonGradient: 'linear-gradient(135deg, #8056FF 0%, #C16BFF 100%)',
    glowShadow: '0 10px 30px -8px rgba(128, 86, 255, 0.42)',
    borderAccent: 'rgba(128, 86, 255, 0.35)',
    ambientRadial:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(128, 86, 255, 0.18), transparent 70%)',
  },
};
