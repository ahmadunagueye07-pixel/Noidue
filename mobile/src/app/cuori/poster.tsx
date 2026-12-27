// Il vostro poster — les cœurs finis sur une feuille A4, un par semaine. On la
// voit d'abord en entier ; la feuille du téléphone permet ensuite de
// l'enregistrer, de l'imprimer ou de l'envoyer.
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { usePoster } from '../../api/heart-hooks';
import { CaretLeft, ShareNetwork } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { OfflineState } from '../../components/states';
import { Notice, PrimaryButton } from '../../components/ui';
import { shareImage } from '../../lib/condividi';
import { messageFor } from '../../lib/errors.it';
import { useShownError } from '../../state/live';
import { colors } from '../../theme/colors';

/** A sheet of A4, height for width. */
const A4 = 297 / 210;
const TITLE = 'Il vostro poster';

export default function Poster() {
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const poster = usePoster();
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const shown = useShownError(poster);
  const err = shown ? (shown instanceof ApiError ? shown.code : 'UNKNOWN') : null;
  // Whole on the screen, with its button.
  const width = Math.round(Math.min(Math.min(screen.width, 640) - 40, (screen.height * 0.54) / A4));
  const sheet = { width, height: Math.round(width * A4) };
  const uri = poster.data;
  // No finished heart yet: the collection says when the first one comes.
  if (!uri && err === 'NOT_FOUND') return <Redirect href="/cuori" />;

  const share = async () => {
    if (!uri || sharing) return;
    setSharing(true);
    try {
      await shareImage(uri, TITLE);
    } catch {
      toast.show(messageFor('SHARE_FAILED'));
      // Its copy may be gone from the phone: the next touch finds a new one.
      void poster.refetch();
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Indietro"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/cuori'))}
          style={styles.back}
        >
          <CaretLeft size={22} color={colors.bordeaux} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          {TITLE}
        </Text>
        <Text style={styles.line}>Un cuore a settimana, 52 in un anno.</Text>
        {!uri && err === 'OFFLINE' ? (
          <OfflineState onRetry={poster.refetch} />
        ) : !uri && err ? (
          <View style={{ marginTop: 20 }}>
            <Notice
              text={messageFor(err)}
              action="Riprova"
              onAction={() => void poster.refetch()}
            />
          </View>
        ) : (
          <>
            {/* The sheet is there from the start: the hearts come to it. */}
            <View style={[styles.sheet, sheet]}>
              {uri ? (
                <Image
                  source={{ uri }}
                  transition={400}
                  accessible
                  accessibilityLabel="Il poster con i vostri nomi e tutti i cuori finiti"
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <ActivityIndicator color={colors.terracotta} accessibilityLabel="Caricamento" />
              )}
            </View>
            {uri ? (
              <PrimaryButton
                label="Condividi il poster"
                icon={ShareNetwork}
                busy={sharing}
                onPress={() => void share()}
                style={{ marginTop: 20 }}
              />
            ) : null}
            <Text accessibilityLiveRegion="polite" style={styles.note}>
              {uri
                ? 'Formato A4. Ci sono solo i nomi, le date e i colori: le risposte restano tra voi.'
                : 'Ogni cuore va al suo posto: un attimo.'}
            </Text>
          </>
        )}
      </ScrollView>
      {toast.node}
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    marginLeft: -12,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 33,
    color: colors.bordeaux,
  },
  line: {
    marginTop: 4,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    color: colors.soft,
  },
  sheet: {
    marginTop: 18,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.cream,
  },
  note: {
    marginTop: 12,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 19,
    color: colors.soft,
  },
});
