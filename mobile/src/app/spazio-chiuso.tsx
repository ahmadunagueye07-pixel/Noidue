// L'autre a quitté l'espace : tout attend 30 jours qu'il revienne par le lien
// du couple. Celui qui reste peut lui renvoyer le lien, ou recommencer de zéro.
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { useExportMemories, useLeaveCouple } from '../api/settings-hooks';
import { DownloadSimple, GearSix, ShareNetwork } from '../components/icons';
import { SheetLink } from '../components/impostazioni';
import { useToast } from '../components/inizio';
import { ConfirmSheet } from '../components/sheet';
import { Arch, H1, Notice, OutlineButton, PrimaryButton, TextButton } from '../components/ui';
import { messageFor } from '../lib/errors.it';
import { closedCopy, comeBackMessage, startOverText } from '../lib/impostazioni';
import { backToStart } from '../lib/nav';
import { useShownError } from '../state/live';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';

export default function SpazioChiuso() {
  const insets = useSafeAreaInsets();
  const { signedIn } = useSession();
  // If they come back, the space reopens: we notice within a minute.
  const couple = useCouple({ poll: 60_000 });
  const shown = useShownError(couple);
  const leave = useLeaveCouple();
  const exportMemories = useExportMemories();
  // The toast shows above the two buttons at the bottom.
  const toast = useToast({ bottom: insets.bottom + 124 });
  const [confirm, setConfirm] = useState(false);

  if (!signedIn) return <Redirect href="/" />;
  const c = couple.data;
  if (c === undefined) {
    return (
      <View style={[st.screen, { justifyContent: 'center', alignItems: 'center' }]}>
        {shown ? (
          <Notice
            text={messageFor(shown instanceof ApiError ? shown.code : 'UNKNOWN')}
            action="Riprova"
            onAction={() => couple.refetch()}
          />
        ) : (
          <ActivityIndicator color={colors.terracotta} />
        )}
      </View>
    );
  }
  // Reopened, or erased in the meantime: the entry gate knows where to go.
  if (!c?.closed) return <Redirect href="/" />;

  const name = c.closed.formerMemberName;
  const copy = closedCopy(c.closed);
  const fail = (e: unknown) => toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN'));
  const startOver = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        setConfirm(false);
        backToStart();
      },
      onError: fail,
    });
  const doExport = () =>
    exportMemories.mutate(undefined, {
      onSuccess: (how) => {
        if (how === 'downloaded') toast.show('File scaricato.');
      },
      onError: fail,
    });

  return (
    <View style={[st.screen, { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 16 }]}>
      <View style={[st.top, { top: insets.top + 4 }]}>
        <TextButton
          label="Impostazioni"
          icon={GearSix}
          onPress={() => router.push('/impostazioni')}
        />
      </View>
      <View style={st.center}>
        <Arch width={168} height={196} />
        <H1 center style={{ marginTop: 26 }}>
          {copy.title}
        </H1>
        <Text style={st.body}>{copy.line}</Text>
      </View>
      <PrimaryButton
        label={copy.share}
        icon={ShareNetwork}
        onPress={() => void Share.share({ message: comeBackMessage(name, c.inviteUrl) })}
      />
      <OutlineButton
        label="Ricomincia da capo"
        onPress={() => setConfirm(true)}
        style={{ marginTop: 10 }}
      />

      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Ricominciare da capo?"
        text={startOverText(name)}
        confirm="Ricomincia da capo"
        cancel="Resto qui"
        busy={leave.isPending}
        onConfirm={startOver}
      >
        {/* Starting over erases the answers for good: offer to keep them first. */}
        <SheetLink
          icon={DownloadSimple}
          label="Prima, scarica i vostri ricordi"
          busy={exportMemories.isPending}
          onPress={doExport}
        />
      </ConfirmSheet>
      {toast.node}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24, backgroundColor: colors.cream },
  top: { position: 'absolute', right: 12, zIndex: 2 },
  center: { flex: 1, alignItems: 'center' },
  body: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
});
