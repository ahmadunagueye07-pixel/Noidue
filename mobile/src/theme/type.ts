// Typographie : Cormorant Garamond pour les titres, Nunito pour l'interface.
import {
  CormorantGaramond_500Medium,
  CormorantGaramond_500Medium_Italic,
  CormorantGaramond_600SemiBold,
  CormorantGaramond_600SemiBold_Italic,
  CormorantGaramond_700Bold,
} from '@expo-google-fonts/cormorant-garamond';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import type { TextStyle } from 'react-native';
import { colors } from './colors';

export const fontAssets = {
  CormorantGaramond_500Medium,
  CormorantGaramond_500Medium_Italic,
  CormorantGaramond_600SemiBold,
  CormorantGaramond_600SemiBold_Italic,
  CormorantGaramond_700Bold,
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
};

export const type = {
  hero: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 34,
    lineHeight: 40,
    color: colors.bordeaux,
  },
  title: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 34,
    color: colors.bordeaux,
  },
  question: {
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 26,
    lineHeight: 33,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: 'CormorantGaramond_600SemiBold_Italic',
    fontSize: 21,
    lineHeight: 27,
    color: colors.inkSoft,
  },
  body: { fontFamily: 'Nunito_400Regular', fontSize: 15, lineHeight: 22, color: colors.ink },
  bodyStrong: { fontFamily: 'Nunito_700Bold', fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontFamily: 'Nunito_400Regular', fontSize: 13, lineHeight: 18, color: colors.soft },
  label: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  button: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, letterSpacing: 0.3 },
} satisfies Record<string, TextStyle>;
