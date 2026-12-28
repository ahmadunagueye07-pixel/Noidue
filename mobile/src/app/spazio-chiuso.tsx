// L'autre a quitté l'espace : tout attend 30 jours qu'il revienne par le lien
// du couple. Celui qui reste peut lui renvoyer le lien, ou recommencer de zéro.
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { useExportMemories, useLeaveCouple } from '../api/settings-hooks';
import { PillButton } from '../components/header';
import { DownloadSimple, GearSix, ShareNetwork } from '../components/icons';
import { SheetLink } from '../components/impostazioni';
import { ArchPage, useToast } from '../components/inizio';
import { ConfirmSheet } from '../components/sheet';
import { Notice, OutlineButton, PrimaryButton } from '../components/ui';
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
      <View style={[st.screen, st.waiting]}>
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
    <View style={st.screen}>
      <ArchPage
        title={copy.title}
        lead={copy.line}
        corner={
          <PillButton
            icon={GearSix}
            label="Impostazioni"
            onPress={() => router.push('/impostazioni')}
          />
        }
      >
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
      </ArchPage>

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
  screen: { flex: 1, backgroundColor: colors.cream },
  waiting: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
});
