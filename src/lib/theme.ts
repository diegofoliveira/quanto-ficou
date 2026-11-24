import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useColorScheme } from 'react-native';

export interface Palette {
  background: string;
  card: string;
  text: string;
  mutedText: string;
  border: string;
  primary: string;
  primaryText: string;
  chip: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
}

export const palettes = {
  light: {
    background: '#F2F6FC',
    card: '#FFFFFF',
    text: '#101B2D',
    mutedText: '#5A6B82',
    border: '#DCE5F0',
    primary: '#1D63ED',
    primaryText: '#FFFFFF',
    chip: '#E4EDFF',
    danger: '#D64545',
    dangerSoft: '#FCE9E9',
    success: '#177A55',
    successSoft: '#DDF3E8',
  },
  dark: {
    background: '#0D131E',
    card: '#161F2E',
    text: '#E8EEF7',
    mutedText: '#93A3B8',
    border: '#253044',
    primary: '#5B94F7',
    primaryText: '#0B1220',
    chip: '#22334F',
    danger: '#F08A8A',
    dangerSoft: '#3A2020',
    success: '#7FD4AB',
    successSoft: '#14261E',
  },
} satisfies Record<'light' | 'dark', Palette>;

export type PaletteMode = keyof typeof palettes;

export function usePalette(): Palette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? palettes.dark : palettes.light;
}

export function navThemeFor(mode: PaletteMode): Theme {
  const palette = palettes[mode];
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.primary,
      background: palette.background,
      card: palette.card,
      text: palette.text,
      border: palette.border,
      notification: palette.primary,
    },
  };
}
