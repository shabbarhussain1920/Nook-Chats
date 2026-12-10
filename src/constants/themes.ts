export interface BadgeTheme {
  index: number;
  name: string;
  swatch: string;
  light: {
    primary: string;
    primaryFg: string;
    primarySoft: string;
    bg: string;
    surface: string;
    surfaceMuted: string;
    text: string;
    textMuted: string;
    border: string;
  };
  dark: {
    primary: string;
    primaryFg: string;
    primarySoft: string;
    bg: string;
    surface: string;
    surfaceMuted: string;
    text: string;
    textMuted: string;
    border: string;
  };
}

export const BADGE_THEMES: BadgeTheme[] = [
  {
    index: 0,
    name: 'Terracotta',
    swatch: '#C85A32',
    light: {
      primary: '#C1542C',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(193, 84, 44, 0.12)',
      bg: '#FAF5EE',
      surface: '#FFFFFCF8',
      surfaceMuted: '#F2EAE0',
      text: '#1F1A17',
      textMuted: '#6A5E56',
      border: 'rgba(31, 26, 23, 0.11)',
    },
    dark: {
      primary: '#F58A63',
      primaryFg: '#171210',
      primarySoft: 'rgba(245, 138, 99, 0.16)',
      bg: '#171210',
      surface: '#211B18',
      surfaceMuted: '#2C2420',
      text: '#F7F1EC',
      textMuted: '#B8ABA2',
      border: 'rgba(247, 241, 236, 0.12)',
    },
  },
  {
    index: 1,
    name: 'Forest Sage',
    swatch: '#3E6B56',
    light: {
      primary: '#31624B',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(49, 98, 75, 0.12)',
      bg: '#F2F7F4',
      surface: '#FAFCFB',
      surfaceMuted: '#E6EFEA',
      text: '#16201B',
      textMuted: '#53675D',
      border: 'rgba(22, 32, 27, 0.11)',
    },
    dark: {
      primary: '#88CFA9',
      primaryFg: '#101714',
      primarySoft: 'rgba(136, 207, 169, 0.16)',
      bg: '#101714',
      surface: '#17211C',
      surfaceMuted: '#202D27',
      text: '#EFF6F2',
      textMuted: '#A4B8AE',
      border: 'rgba(239, 246, 242, 0.12)',
    },
  },
  {
    index: 2,
    name: 'Slate Dusk',
    swatch: '#4A5E7A',
    light: {
      primary: '#3F597A',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(63, 89, 122, 0.12)',
      bg: '#F3F5FA',
      surface: '#FAFBFD',
      surfaceMuted: '#E6EBF3',
      text: '#161C24',
      textMuted: '#546173',
      border: 'rgba(22, 28, 36, 0.11)',
    },
    dark: {
      primary: '#9DBCE8',
      primaryFg: '#10141B',
      primarySoft: 'rgba(157, 188, 232, 0.16)',
      bg: '#10141B',
      surface: '#171D26',
      surfaceMuted: '#212A37',
      text: '#EEF2F8',
      textMuted: '#A3B0C2',
      border: 'rgba(238, 242, 248, 0.12)',
    },
  },
  {
    index: 3,
    name: 'Warm Ochre',
    swatch: '#C58524',
    light: {
      primary: '#945D0A',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(148, 93, 10, 0.12)',
      bg: '#FAF5EA',
      surface: '#FFFCF5',
      surfaceMuted: '#F1E8D6',
      text: '#211B12',
      textMuted: '#6E604C',
      border: 'rgba(33, 27, 18, 0.11)',
    },
    dark: {
      primary: '#F2BD68',
      primaryFg: '#18140D',
      primarySoft: 'rgba(242, 189, 104, 0.16)',
      bg: '#18140D',
      surface: '#221D14',
      surfaceMuted: '#2E271B',
      text: '#F7F2E8',
      textMuted: '#BCAE97',
      border: 'rgba(247, 242, 232, 0.12)',
    },
  },
  {
    index: 4,
    name: 'Plum Fig',
    swatch: '#8C4A63',
    light: {
      primary: '#83415A',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(131, 65, 90, 0.12)',
      bg: '#FAF3F6',
      surface: '#FFF9FB',
      surfaceMuted: '#F2E5EA',
      text: '#21161A',
      textMuted: '#6D565F',
      border: 'rgba(33, 22, 26, 0.11)',
    },
    dark: {
      primary: '#F0A2BF',
      primaryFg: '#191115',
      primarySoft: 'rgba(240, 162, 191, 0.16)',
      bg: '#191115',
      surface: '#23181E',
      surfaceMuted: '#2F2028',
      text: '#F8EFF3',
      textMuted: '#BC9FA9',
      border: 'rgba(248, 239, 243, 0.12)',
    },
  },
  {
    index: 5,
    name: 'Deep Teal',
    swatch: '#2E787C',
    light: {
      primary: '#216A6E',
      primaryFg: '#FFFFFF',
      primarySoft: 'rgba(33, 106, 110, 0.12)',
      bg: '#F1F7F7',
      surface: '#F9FCFC',
      surfaceMuted: '#E3EEEE',
      text: '#132021',
      textMuted: '#4F6769',
      border: 'rgba(19, 32, 33, 0.11)',
    },
    dark: {
      primary: '#7FD2D6',
      primaryFg: '#0F1718',
      primarySoft: 'rgba(127, 210, 214, 0.16)',
      bg: '#0F1718',
      surface: '#162123',
      surfaceMuted: '#1F2E30',
      text: '#ECF6F6',
      textMuted: '#9FB9BB',
      border: 'rgba(236, 246, 246, 0.12)',
    },
  },
];

export function applyAppTheme(themeIndex: number, isDark: boolean): void {
  const safeIndex = themeIndex >= 0 && themeIndex < BADGE_THEMES.length ? themeIndex : 0;
  const theme = BADGE_THEMES[safeIndex];
  const palette = isDark ? theme.dark : theme.light;
  const root = document.documentElement;

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.style.setProperty('--nook-swatch', theme.swatch);
  root.style.setProperty('--nook-primary', palette.primary);
  root.style.setProperty('--nook-primary-fg', palette.primaryFg);
  root.style.setProperty('--nook-primary-soft', palette.primarySoft);
  root.style.setProperty('--nook-bg', palette.bg);
  root.style.setProperty('--nook-surface', palette.surface);
  root.style.setProperty('--nook-surface-muted', palette.surfaceMuted);
  root.style.setProperty('--nook-text', palette.text);
  root.style.setProperty('--nook-text-muted', palette.textMuted);
  root.style.setProperty('--nook-border', palette.border);
}

export const POLICY_VERSION = '2026-12-01';
export const GLOBAL_ADMIN_EMAIL = 'shabbarhussain1920@gmail.com';
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
export const MORE_REACTIONS = [
  '🔥',
  '👏',
  '🎉',
  '😍',
  '💯',
  '🤯',
  '🤔',
  '😎',
  '🥳',
  '🤝',
  '👀',
  '✨',
  '🫶',
  '👌',
] as const;
