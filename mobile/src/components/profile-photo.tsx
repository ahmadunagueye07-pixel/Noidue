// « La tua foto » : ajouter, changer ou retirer sa photo de profil.
// Fotocamera ou galleria, cadrage carré dans le sélecteur, puis envoi tout de
// suite (photo redessinée, sans métadonnées). Fermer la feuille arrête un
// envoi en cours. Chacun ne choisit que la sienne : celle du partenaire se
// choisit sur son téléphone.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { useRemovePhoto, useSetPhoto } from '../api/photo-hooks';
import { photoToast, photoWho } from '../lib/impostazioni';
import {
  discardMedia,
  pickProfilePhoto,
  prepareProfilePhoto,
  type MediaSource,
} from '../lib/media';
import { discardFiles } from '../lib/media-files';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto } from './avatar';
import { Trash } from './icons';
import { Problem, SourceChoice } from './ricordi-sheets';
import { Sheet } from './sheet';
import { TextButton } from './ui';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

export function ProfilePhotoSheet({
  open,
  onClose,
  myName,
  partnerName,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  myName: string;
  /** Null while the partner has not joined yet. */
  partnerName: string | null;
  /** After a change, with the line to show. */
  onDone: (message: string) => void;
}) {
  const photo = useProfilePhoto('me');
  const setPhoto = useSetPhoto();
  const removePhoto = useRemovePhoto();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const turn = useRef(0);
  const abort = useRef<AbortController | null>(null);

  // Whatever is under way stops; a photo chosen after that is never sent.
  const stop = useCallback(() => {
    turn.current++;
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    setProblem('');
  }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!open) stop();
  }, [open, stop]);

  const close = () => {
    stop();
    onClose();
  };

  const finish = (mine: number, what: 'set' | 'removed') => {
    if (mine !== turn.current) return;
    setBusy(false);
    onClose();
    onDone(photoToast(what));
  };

  const failed = (mine: number, e: unknown) => {
    if (mine !== turn.current) return;
    setBusy(false);
    setProblem(codeOf(e));
  };

  const choose = (source: MediaSource) => {
    const mine = ++turn.current;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setProblem('');
    setBusy(true);
    void (async () => {
      try {
        const asset = await pickProfilePhoto(source);
        if (mine !== turn.current) {
          if (asset) discardFiles([asset.uri]);
          return;
        }
        if (!asset) return setBusy(false);
        const prepared = await prepareProfilePhoto(asset);
        if (mine !== turn.current) return discardMedia(prepared);
        // The hook deletes the prepared files, sent or not.
        await setPhoto.mutateAsync({ prepared, signal: ctrl.signal });
        finish(mine, 'set');
      } catch (e) {
        failed(mine, e);
      }
    })();
  };

  const remove = () => {
    const mine = ++turn.current;
    setProblem('');
    setBusy(true);
    removePhoto.mutateAsync().then(
      () => finish(mine, 'removed'),
      (e: unknown) => failed(mine, e),
    );
  };

  const who = photoWho(partnerName);
  return (
    <Sheet open={open} onClose={close} title="La tua foto">
      <View style={st.top}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={photo ? 'La tua foto del profilo' : 'Ancora nessuna foto'}
          style={st.round}
        >
          <Text style={st.initial}>{(myName.trim()[0] ?? '·').toUpperCase()}</Text>
          <FaceImage photo={photo} full />
        </View>
        <Text style={st.seen}>{who.seen}</Text>
        {who.other ? <Text style={st.other}>{who.other}</Text> : null}
      </View>
      <SourceChoice video={false} preparing={busy} onChoose={choose} />
      <Problem code={problem} />
      {photo && !busy ? (
        <TextButton
          label="Rimuovi la foto"
          icon={Trash}
          onPress={remove}
          style={{ alignSelf: 'center', marginTop: 6 }}
        />
      ) : null}
    </Sheet>
  );
}

const st = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: 4, paddingBottom: 14, gap: 6 },
  round: {
    width: 104,
    height: 104,
    borderRadius: 52,
    marginBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.terracottaText,
  },
  initial: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 46, color: colors.cream },
  seen: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    color: colors.ink,
    textAlign: 'center',
  },
  other: {
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    color: colors.soft,
    textAlign: 'center',
  },
});
