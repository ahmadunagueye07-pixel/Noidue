// noidue://invito/<code> (ou https://noidue.app/invito/<code>) : l'invitation
// vue par le partenaire (maquette Marco, passo 1 di 3). Aperçu public, puis
// connexion Apple ou Google : on rejoint l'espace dans le même geste. Chaque
// refus (expirée, complet, déjà dans un espace, introuvable) a son écran calme.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { settle } from '../../api/settle';
import type { CoupleState, InvitePreview } from '../../api/types';
import { HourglassMedium, LinkBreak, Users, WhatsappLogo, WifiSlash } from '../../components/icons';
import { openWhatsApp, StateView, StepHeader } from '../../components/inizio';
import { LegalLine, SignInButtons } from '../../components/sign-in';
import { Arch, Eyebrow, H1, Lead, Notice, PrimaryButton, TextButton } from '../../components/ui';
import { archFor } from '../../lib/arch';
import { messageFor } from '../../lib/errors.it';
import { normalizeCodeInput } from '../../lib/invite';
import {
  acceptLabel,
  asksFirst,
  INVITE_OFFLINE,
  inviteText,
  joinsWithoutAsking,
  viewForJoinError,
  writeLabel,
  writeText,
  type InviteView,
} from '../../lib/invito';
import { prefs } from '../../lib/storage';
import { useSession } from '../../state/session';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

const CODE = /^[A-Z0-9]{6}$/;

/** The link is dead: forget it, unless another invitation is waiting. */
async function forget(code: string) {
  const pending = await prefs.get<string | null>('pendingInvite', null);
  if (pending === code) await prefs.remove('pendingInvite');
}

export default function Invito() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeCodeInput(String(params.code ?? ''));
  const valid = CODE.test(code);
  const { api, signedIn } = useSession();
  const qc = useQueryClient();
  const [refused, setRefused] = useState<InviteView | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const preview = useQuery({
    queryKey: ['invite', code],
    enabled: valid,
    retry: false,
    queryFn: async (): Promise<InvitePreview | null> => {
      try {
        return await api.get<InvitePreview>(`/api/invite/${code}`);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'INVITE_NOT_FOUND') return null;
        throw err;
      }
    },
  });
  const inviter = preview.data?.inviter ?? null;
  const open = preview.data?.status === 'OPEN';

  const join = useMutation({
    mutationFn: () => api.post<CoupleState>('/api/couple/join', { code }),
    onSuccess: async (state) => {
      await forget(code).catch(() => undefined);
      await settle(qc, ['couple'], state);
      router.replace('/inizio/collega');
    },
    onError: async (err) => {
      const c = err instanceof ApiError ? err.code : 'UNKNOWN';
      const v = viewForJoinError(c);
      if (!v) return setJoinError(c);
      await forget(code).catch(() => undefined);
      // Giulia tapped her own link: her space is already hers.
      if (v === 'own') router.replace('/');
      else setRefused(v);
    },
  });
  const { mutate: joinNow } = join;

  // Another link opened while this screen is up: start again for that code.
  // Joining needs a yes: signing in here gives it; a link tapped while already
  // signed in shows the invitation first (see joinsWithoutAsking).
  const tried = useRef(false);
  const [consent, setConsent] = useState<'auto' | 'ask' | null>(null);
  const [accepted, setAccepted] = useState(false);
  const signedInNow = useRef(signedIn);
  signedInNow.current = signedIn;
  useEffect(() => {
    tried.current = false;
    setRefused(null);
    setJoinError(null);
    setAccepted(false);
    if (!signedInNow.current) return setConsent('auto');
    setConsent(null);
    let current = true;
    void prefs
      .get<string | null>('pendingInvite', null)
      .catch(() => null)
      .then((pending) => {
        if (current) setConsent(joinsWithoutAsking(true, pending, code) ? 'auto' : 'ask');
      });
    return () => {
      current = false;
    };
  }, [code]);

  // Signed out: keep the invitation, a later sign-in comes back here.
  useEffect(() => {
    if (open && !signedIn) void prefs.set('pendingInvite', code).catch(() => undefined);
    if (preview.data === null || (preview.data && !open)) void forget(code).catch(() => undefined);
  }, [open, signedIn, code, preview.data]);

  // Signed in (now, or just after « Continua con… »): the server answers in the
  // same gesture: joined, already yours (home), or a calm refusal. A link that
  // looks full is tried too: it may be your own space, or the one you left.
  const status = preview.data?.status ?? null;
  const ask = !!consent && !!status && asksFirst(consent, status) && !accepted;
  useEffect(() => {
    if (!signedIn || !status || !consent || ask || tried.current) return;
    tried.current = true;
    joinNow();
  }, [signedIn, status, consent, ask, joinNow]);

  const accept = () => setAccepted(true);
  const retryJoin = () => {
    setJoinError(null);
    joinNow();
  };

  let view: InviteView | 'loading' | 'joining' | 'confirm' | 'error';
  if (!valid) view = 'missing';
  else if (refused) view = refused;
  else if (preview.isPending) view = 'loading';
  else if (preview.isError) view = 'error';
  else if (!preview.data) view = 'missing';
  else if (signedIn && !consent) view = 'loading';
  else if (signedIn && ask) view = 'confirm';
  else if (signedIn) view = 'joining';
  else if (preview.data.status === 'EXPIRED') view = 'expired';
  else if (preview.data.status === 'FULL') view = 'full';
  else view = 'invite';

  const home = () => router.replace('/');
  const write = (v: 'expired' | 'full' | 'already') => void openWhatsApp(writeText(v));

  let body: React.ReactNode;
  switch (view) {
    case 'expired':
    case 'full': {
      const t = inviteText(view, inviter);
      body = (
        <StateView
          icon={view === 'expired' ? HourglassMedium : Users}
          title={t.title}
          lead={t.lead}
        >
          <PrimaryButton
            label={writeLabel(inviter)}
            icon={WhatsappLogo}
            onPress={() => write(view)}
          />
          <TextButton label="Vai a Noidue" onPress={home} />
        </StateView>
      );
      break;
    }
    case 'already': {
      const t = inviteText('already', inviter);
      body = (
        <StateView icon={Users} title={t.title} lead={t.lead} note={t.note}>
          <PrimaryButton label="Torna al mio spazio" onPress={home} />
          <TextButton label={writeLabel(inviter)} onPress={() => write('already')} />
        </StateView>
      );
      break;
    }
    case 'missing': {
      const t = inviteText('missing', null);
      body = (
        <StateView icon={LinkBreak} title={t.title} lead={t.lead}>
          <PrimaryButton
            label="Scrivi il codice"
            onPress={() => router.replace('/inizio/codice')}
          />
          <TextButton label="Vai a Noidue" onPress={home} />
        </StateView>
      );
      break;
    }
    default:
      body = (
        <Invitation
          inviter={inviter}
          view={view}
          error={view === 'error' ? codeOf(preview.error) : joinError}
          onRetry={view === 'error' ? () => void preview.refetch() : retryJoin}
          onAccept={accept}
          onLater={home}
        />
      );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <StepHeader step={1} of={3} back={false} />
      {body}
    </KeyboardAvoidingView>
  );
}

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'UNKNOWN';
}

/** Header, margins and buttons; then the words, which grow with the phone's text. */
const AROUND = 260;
const WORDS = 297;

/** « Giulia ti aspetta » : arche, prénom, et la connexion qui relie. */
function Invitation({
  inviter,
  view,
  error,
  onRetry,
  onAccept,
  onLater,
}: {
  inviter: string | null;
  view: 'invite' | 'joining' | 'confirm' | 'loading' | 'error';
  error: string | null;
  onRetry: () => void;
  onAccept: () => void;
  onLater: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const room = height - insets.top - insets.bottom - AROUND - WORDS * fontScale;
  const t = inviteText('invite', inviter);
  const notice = error ? (
    <Notice
      icon={error === 'OFFLINE' ? WifiSlash : undefined}
      text={error === 'OFFLINE' ? INVITE_OFFLINE : messageFor(error)}
      action="Riprova"
      onAction={onRetry}
    />
  ) : null;

  return (
    <ScrollView
      contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.hero}>
        <Arch {...archFor(room, 204)} />
        {view === 'loading' ? (
          <ActivityIndicator color={colors.terracotta} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Eyebrow style={styles.eyebrow}>{t.eyebrow}</Eyebrow>
            <H1 center style={styles.title}>
              {t.title}
            </H1>
            <Lead center>{t.lead}</Lead>
          </>
        )}
      </View>
      {view === 'invite' ? (
        <View style={{ gap: 12 }}>
          <SignInButtons
            // The session appears, the effect above joins: nothing more to do here.
            onSignedIn={() => undefined}
            offlineText={INVITE_OFFLINE}
          />
          <LegalLine />
        </View>
      ) : view === 'confirm' ? (
        <View style={{ gap: 4 }}>
          <PrimaryButton label={acceptLabel(inviter)} onPress={onAccept} />
          <TextButton label="Non ora" onPress={onLater} />
        </View>
      ) : view === 'joining' ? (
        <View style={styles.joining}>
          {notice ?? (
            <View accessibilityRole="progressbar" accessibilityLabel="Un attimo…">
              <ActivityIndicator color={colors.terracotta} />
            </View>
          )}
        </View>
      ) : view === 'error' ? (
        notice
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  eyebrow: { marginTop: 22, textAlign: 'center', color: colors.bordeaux },
  title: { ...type.display, marginTop: 8 },
  joining: { minHeight: 64, justifyContent: 'center' },
});
