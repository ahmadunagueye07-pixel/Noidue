// Passo 2 · Collega il tuo partner — invitation WhatsApp, attente, couple relié.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { ApiError } from '../../api/client';
import { settle } from '../../api/settle';
import type { CoupleState } from '../../api/types';
import { playHearts } from '../../components/cuori';
import { Copy, HourglassMedium, WhatsappLogo, WifiSlash } from '../../components/icons';
import { Initial, InviteSheet, StepHeader, useToast } from '../../components/inizio';
import { useReducedMotion } from '../../components/motion';
import {
  Eyebrow,
  H1,
  IconBubble,
  Lead,
  Notice,
  OutlineButton,
  PrimaryButton,
  TextButton,
} from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import { aPartner, diPartner, eNome } from '../../lib/italian';
import { prefs } from '../../lib/storage';
import { useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

export default function Collega() {
  const insets = useSafeAreaInsets();
  const { api, me } = useSession();
  const qc = useQueryClient();
  // The toast shows above the two buttons at the bottom.
  const toast = useToast({ bottom: insets.bottom + 140 });
  const [sheet, setSheet] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [sent, setSent] = useState(false);

  const couple = useCouple({ poll: 4000 });
  const c = couple.data;

  useEffect(() => {
    void prefs.get('partnerName', '').then(setPartnerName);
    void prefs.get('inviteSent', false).then(setSent);
  }, []);

  // Crée l'espace à la première visite (idempotent côté serveur).
  const create = useMutation({
    mutationFn: () => api.post<CoupleState>('/api/couple'),
    onSuccess: (state) => settle(qc, ['couple'], state),
  });
  const regenerate = useMutation({
    mutationFn: () => api.post<CoupleState>('/api/couple/invite'),
    onSuccess: async (state) => {
      await settle(qc, ['couple'], state);
      setSheet(true);
    },
  });
  const created = useRef(false);
  useEffect(() => {
    if (couple.isSuccess && c === null && !created.current) {
      created.current = true;
      create.mutate();
    }
  }, [couple.isSuccess, c, create]);

  const myName = c?.me.firstName ?? me?.firstName ?? '';
  const partnerShort = c?.partner?.firstName || partnerName.trim();

  const savePartner = (v: string) => {
    setPartnerName(v);
    void prefs.set('partnerName', v);
  };
  const markSent = () => {
    setSheet(false);
    setSent(true);
    void prefs.set('inviteSent', true);
  };
  const copy = async () => {
    if (!c) return;
    await Clipboard.setStringAsync(c.inviteDisplay);
    toast.show('Codice copiato');
  };

  const shown = useShownError(couple);
  const loadError = shown ?? (create.error as unknown);
  const errCode = loadError instanceof ApiError ? loadError.code : loadError ? 'UNKNOWN' : null;

  let content: React.ReactNode;
  if (!c) {
    content = (
      <View style={styles.center}>
        {errCode ? (
          <Notice
            icon={errCode === 'OFFLINE' ? WifiSlash : undefined}
            text={messageFor(errCode)}
            action="Riprova"
            onAction={() => {
              created.current = false;
              return couple.refetch();
            }}
          />
        ) : (
          <ActivityIndicator color={colors.terracotta} />
        )}
      </View>
    );
  } else if (c.status === 'COMPLETE') {
    content = (
      <Joined me={myName} partner={c.partner?.firstName ?? ''} joiner={c.me.role === 'JOINER'} />
    );
  } else if (c.inviteExpired) {
    content = (
      <>
        <View style={{ flex: 1 }}>
          <IconBubble icon={HourglassMedium} size={56} bg="rgba(233,195,192,.4)" />
          <H1 style={{ marginTop: 20 }}>L'invito è scaduto</H1>
          <Lead>
            {`Succede: gli inviti non restano aperti per sempre. Mandane uno nuovo ${aPartner(partnerShort)}, basta un tocco.`}
          </Lead>
        </View>
        <View style={{ gap: 4 }}>
          <PrimaryButton
            label="Reinvia su WhatsApp"
            icon={WhatsappLogo}
            busy={regenerate.isPending}
            onPress={() => regenerate.mutate()}
          />
          <TextButton label="Ho già un codice" onPress={() => router.push('/inizio/codice')} />
        </View>
      </>
    );
  } else if (sent) {
    content = (
      <Waiting
        me={myName}
        partner={partnerShort}
        code={c.inviteDisplay}
        onContinue={() => router.push('/inizio/progetti')}
        onResend={() => setSheet(true)}
      />
    );
  } else {
    content = (
      <>
        <View style={{ flex: 1 }}>
          <H1>Collega il tuo partner</H1>
          <Lead>
            Noidue si vive in due. Invia l'invito: il tuo partner entrerà con un tocco, senza
            ricopiare codici.
          </Lead>
          <View style={styles.codeCard}>
            <Eyebrow style={{ textAlign: 'center' }}>Il vostro codice</Eyebrow>
            <Text style={styles.code} accessibilityLabel={`Codice ${c.inviteDisplay}`} selectable>
              {c.inviteDisplay}
            </Text>
            <TextButton label="Copia" icon={Copy} onPress={copy} />
          </View>
        </View>
        <View style={{ gap: 12 }}>
          <PrimaryButton
            label="Invita su WhatsApp"
            icon={WhatsappLogo}
            onPress={() => setSheet(true)}
          />
          <OutlineButton label="Ho già un codice" onPress={() => router.push('/inizio/codice')} />
        </View>
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      {/* The invited partner's « ora siete in due » stands alone (maquette Marco). */}
      <StepHeader
        step={2}
        back={c?.status !== 'COMPLETE'}
        hidden={c?.status === 'COMPLETE' && c.me.role === 'JOINER'}
      />
      <View style={[styles.body, { paddingBottom: insets.bottom + 28 }]}>{content}</View>
      {c ? (
        <InviteSheet
          open={sheet}
          onClose={() => setSheet(false)}
          partner={partnerName}
          onPartner={savePartner}
          url={c.inviteUrl}
          onSent={markSent}
        />
      ) : null}
      {toast.node}
    </View>
  );
}

function Waiting(props: {
  me: string;
  partner: string;
  code: string;
  onContinue: () => void;
  onResend: () => void;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [pulse, reduce]);
  const name = props.partner || 'il tuo partner';
  return (
    <>
      <View style={[styles.center, { paddingBottom: 24 }]}>
        <View style={styles.pair}>
          <Initial letter={props.me.charAt(0) || 'N'} variant="me" />
          <View style={styles.dashed} />
          <View>
            <Animated.View
              style={[
                styles.pulse,
                {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                  transform: [
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) },
                  ],
                },
              ]}
            />
            <Initial letter={props.partner.charAt(0) || '?'} variant="waiting" />
          </View>
        </View>
        <H1 center style={{ marginTop: 30 }}>{`In attesa ${diPartner(props.partner)}…`}</H1>
        <Lead center style={{ maxWidth: 300 }}>
          {`L'invito è partito su WhatsApp. Appena ${name} entra, il vostro spazio si apre.`}
        </Lead>
        <Text style={styles.reserve}>
          Codice di riserva: <Text style={styles.reserveCode}>{props.code}</Text>
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <PrimaryButton label="Intanto, continua" onPress={props.onContinue} />
        <TextButton label="Reinvia l'invito" onPress={props.onResend} />
      </View>
    </>
  );
}

function Joined({ me, partner, joiner }: { me: string; partner: string; joiner: boolean }) {
  useEffect(() => playHearts({ kind: 'join' }), []);
  const title = me && partner ? `${me} ${eNome(partner)}, ora siete in due.` : 'Ora siete in due.';
  return (
    <>
      <View style={[styles.center, { paddingBottom: 24 }]}>
        <View style={styles.joinedPair}>
          <Svg style={styles.glow} width={260} height={200}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#E9C3C0" stopOpacity={0.8} />
                <Stop offset="1" stopColor="#E9C3C0" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={130} cy={100} rx={130} ry={100} fill="url(#glow)" />
          </Svg>
          {/* Each keeps their colour: the one who opened the space in terracotta. */}
          <Initial letter={me.charAt(0) || 'N'} variant={joiner ? 'joiner' : 'me'} />
          <View style={{ marginLeft: -14 }}>
            <Initial letter={partner.charAt(0) || 'D'} variant={joiner ? 'creator' : 'partner'} />
          </View>
        </View>
        <H1 center style={{ marginTop: 26, maxWidth: 300 }}>
          {title}
        </H1>
        <Lead center>
          {joiner
            ? `${partner || 'Il tuo partner'} ha già preparato il vostro spazio. Mancano solo due cose.`
            : 'Il vostro spazio è pronto. Ora, i vostri progetti.'}
        </Lead>
      </View>
      <PrimaryButton
        label="Continua"
        onPress={() => router.push(joiner ? '/inizio/progetti?nuovo=1' : '/inizio/progetti')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 24, paddingTop: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  codeCard: {
    marginTop: 30,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.gold,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 8,
    alignItems: 'center',
  },
  code: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: 2,
    color: colors.bordeaux,
  },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dashed: { width: 40, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.gold },
  pulse: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    borderColor: colors.gold,
  },
  reserve: { marginTop: 16, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  reserveCode: { fontFamily: 'Nunito_800ExtraBold', color: colors.bordeaux },
  joinedPair: {
    width: 220,
    height: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { position: 'absolute', left: -20, top: -40 },
});
