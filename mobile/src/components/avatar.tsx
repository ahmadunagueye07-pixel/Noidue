// La photo de profil d'une personne, posée sur son initiale : l'initiale reste
// dessous pendant le chargement, sans photo, ou si le lien ne répond plus.
// La photo est ronde d'elle-même : le rond parent garde sa bordure (pleine ou
// en pointillés).
import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { usePhotos } from '../api/photo-hooks';
import type { ProfilePhoto } from '../api/types';
import { colors } from '../theme/colors';
import { initial } from '../theme/type';

export type Who = 'me' | 'partner';

/** The profile photo of `who`, or null (the initial stays). */
export function useProfilePhoto(who: Who | null | undefined): ProfilePhoto | null {
  const { data } = usePhotos();
  if (!who || !data) return null;
  return who === 'me' ? data.me : data.partner;
}

/**
 * The photo filling its round. `full` for a large round (the 1024 px square),
 * the thumbnail otherwise; `dim` for someone not here yet (Oggi).
 */
export function FaceImage({
  photo,
  full,
  dim,
}: {
  photo: ProfilePhoto | null;
  full?: boolean;
  dim?: boolean;
}) {
  if (!photo) return null;
  return (
    <>
      <Image
        source={{
          uri: full ? photo.url : photo.thumbUrl,
          cacheKey: `profile:${photo.id}:${full ? 'full' : 'thumb'}`,
        }}
        contentFit="cover"
        transition={120}
        accessible={false}
        style={[StyleSheet.absoluteFill, st.round]}
      />
      {dim ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.round, st.veil]} />
      ) : null}
    </>
  );
}

/** Someone's round: their photo, or their initial on their colour. */
export function Avatar({
  name,
  who,
  size = 28,
  style,
}: {
  name: string;
  who: Who;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const photo = useProfilePhoto(who);
  return (
    <View
      style={[
        st.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: who === 'me' ? colors.terracottaText : colors.bordeaux,
        },
        style,
      ]}
    >
      {/* A picture more than a word: it keeps the size of its round. */}
      <Text allowFontScaling={false} style={[initial(size), { color: colors.cream }]}>
        {(name.trim().charAt(0) || '·').toUpperCase()}
      </Text>
      <FaceImage photo={photo} />
    </View>
  );
}

const st = StyleSheet.create({
  avatar: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 999 },
  // Cream over the photo: faded, as the dashed initial of someone not here yet.
  veil: { backgroundColor: 'rgba(253,247,238,0.55)' },
});
