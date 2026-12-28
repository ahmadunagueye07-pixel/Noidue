// Les six polices chargées au lancement. Leurs noms servent dans theme/type.ts,
// qui reste sans fichier de police : ses règles se testent.
import {
  CormorantGaramond_600SemiBold,
  CormorantGaramond_600SemiBold_Italic,
  CormorantGaramond_700Bold,
} from '@expo-google-fonts/cormorant-garamond';
import { Nunito_400Regular, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import type { font } from './type';

export const fontAssets = {
  CormorantGaramond_600SemiBold,
  CormorantGaramond_600SemiBold_Italic,
  CormorantGaramond_700Bold,
  Nunito_400Regular,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} satisfies Record<(typeof font)[keyof typeof font], unknown>;
