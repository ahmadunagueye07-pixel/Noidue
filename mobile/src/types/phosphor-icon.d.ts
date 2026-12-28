// Types des icônes Phosphor importées une à une : le paquet publie ces
// fichiers en .tsx brut, que tsc vérifierait sinon avec nos réglages stricts.
import type { Icon } from 'phosphor-react-native';

declare const icons: Record<string, Icon>;
export = icons;
