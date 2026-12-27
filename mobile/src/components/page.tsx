// Sur tablette ou téléphone déplié, l'app garde une largeur de téléphone, au
// milieu. Une page de couleur donne la sienne aux bords, tant qu'on la regarde.
import { useIsFocused } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { noteTouch } from './cuori';

const Edges = createContext<(color: string | null) => void>(() => undefined);

export function Page({ children }: { children: ReactNode }) {
  const [edges, setEdges] = useState<string | null>(null);
  return (
    <Edges.Provider value={setEdges}>
      <View
        style={[styles.page, edges ? { backgroundColor: edges } : null]}
        onStartShouldSetResponderCapture={noteTouch}
      >
        <View style={styles.column}>{children}</View>
      </View>
    </Edges.Provider>
  );
}

export function useEdges(color: string) {
  const paint = useContext(Edges);
  const looking = useIsFocused();
  useEffect(() => {
    if (!looking) return;
    paint(color);
    return () => paint(null);
  }, [paint, color, looking]);
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: colors.cream },
  column: { flex: 1, width: '100%', maxWidth: 640 },
});
