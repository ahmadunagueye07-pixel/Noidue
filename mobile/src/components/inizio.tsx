// Composants de l'onboarding (maquette Inizio).
import { router, useCanGoBack } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { codeCells, inviteMessage, normalizeCodeInput, whatsappUrls } from '../lib/invite';
import { toastDuration } from '../lib/toast';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto } from './avatar';
import { CaretLeft, WhatsappLogo, X } from './icons';
import { useReducedMotion, useSheetAnimation } from './motion';
import { Eyebrow, Field, H1, IconBubble, Lead, PrimaryButton } from './ui';

// ── « Passo N di 4 » + barre dorée ─────────────────────────────────────────
// Le partenaire invité n'a que 3 passi : Giulia a déjà tout préparé.

export function StepHeader({
  step,
  of = 4,
  back = true,
  hidden = false,
}: {
  step: 1 | 2 | 3 | 4;
  of?: 3 | 4;
  back?: boolean;
  /** Garde la place sans rien montrer (« siete collegati »). */
  hidden?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();
  const showBack = back && canGoBack && !hidden;
  const pct = Math.min(100, (step / of) * 100);
  const w = useRef(new Animated.Value(pct)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: pct, duration: 340, useNativeDriver: false }).start();
  }, [pct, w]);
  return (
    <View
      style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <View style={st.headRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Indietro"
          disabled={!showBack}
          onPress={() => router.back()}
          style={[st.back, { opacity: showBack ? 1 : 0 }]}
        >
          <CaretLeft size={22} color={colors.bordeaux} />
        </Pressable>
        <Text style={st.stepLabel}>{`Passo ${step} di ${of}`}</Text>
        <View style={{ width: 48 }} />
      </View>
      <View style={st.bar}>
        <Animated.View
          style={[
            st.barFill,
            { width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) },
          ]}
        />
      </View>
    </View>
  );
}

// ── État calme : pastille, titre, texte, actions en bas ───────────────────
// (invitation expirée, espace complet, déjà dans un autre espace…)

export function StateView({
  icon,
  title,
  lead,
  note,
  children,
}: {
  icon: Icon;
  title: string;
  lead: string;
  note?: string | undefined;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={[st.stateBody, { paddingBottom: insets.bottom + 28 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ flex: 1 }}>
        <IconBubble icon={icon} size={56} bg="rgba(233,195,192,.4)" />
        <H1 style={{ marginTop: 20 }}>{title}</H1>
        <Lead>{lead}</Lead>
        {note ? <Text style={st.stateNote}>{note}</Text> : null}
      </View>
      <View style={{ gap: 4, marginTop: 24 }}>{children}</View>
    </ScrollView>
  );
}

/** WhatsApp avec un message prêt ; la version web si l'app manque. */
export async function openWhatsApp(text: string): Promise<void> {
  const { app, web } = whatsappUrls(text);
  try {
    if (Platform.OS !== 'web' && (await Linking.canOpenURL(app))) await Linking.openURL(app);
    else await Linking.openURL(web);
  } catch {
    await Linking.openURL(web).catch(() => undefined);
  }
}

// ── Toast bordeaux ─────────────────────────────────────────────────────────
// Comme la maquette : en bas, au-dessus des onglets ou du bord de l'écran ;
// en haut si le clavier est ouvert quand il apparaît, pour n'être jamais caché.
// Sa place est choisie à ce moment-là et ne bouge plus : un clavier qui se
// ferme pendant qu'il est affiché ne le fait pas sauter. Lu à voix haute :
// région « live » sur Android et le web, annonce sur iOS.

export function useToast({
  tabs = false,
  bottom,
}: {
  /** Écran d'onglet : la barre d'onglets est déjà sous l'écran. */
  tabs?: boolean;
  /** Place prise en bas par l'écran lui-même (barre de saisie…). */
  bottom?: number;
} = {}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [{ text, top }, setToast] = useState({ text: '', top: false });
  const o = useRef(new Animated.Value(0)).current;
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (t.current && clearTimeout(t.current)), []);
  const show = (msg: string) => {
    setToast({ text: msg, top: Keyboard.isVisible() });
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(msg);
    Animated.timing(o, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(
      () => Animated.timing(o, { toValue: 0, duration: 220, useNativeDriver: true }).start(),
      toastDuration(msg),
    );
  };
  const place = top
    ? { top: insets.top + 12 }
    : { bottom: (bottom ?? (tabs ? 0 : insets.bottom)) + 16 };
  const node = (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        st.toastRow,
        place,
        {
          opacity: o,
          transform: reduce
            ? []
            : [
                {
                  translateY: o.interpolate({
                    inputRange: [0, 1],
                    outputRange: [top ? -8 : 8, 0],
                  }),
                },
              ],
        },
      ]}
    >
      <View style={st.toast}>
        <Text style={st.toastText}>{text}</Text>
      </View>
    </Animated.View>
  );
  return { show, node };
}

// ── Saisie du code en 6 cases ──────────────────────────────────────────────

export function CodeInput({
  value,
  onChange,
  error,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  error: boolean;
  onSubmit: () => void;
}) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const cells = codeCells(value);
  return (
    // The field covers the cells: a screen reader reads and edits it directly,
    // and skips the cells, which only show what the field holds.
    <Pressable onPress={() => ref.current?.focus()} style={st.codeRow} accessible={false}>
      {cells.map((c, i) => (
        <View
          key={i}
          style={st.codeCellWrap}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {c.sep === '&' ? <Text style={st.amp}>&</Text> : null}
          {c.sep === '-' ? <View style={st.dash} /> : null}
          <View
            style={[
              st.codeCell,
              {
                borderColor: error
                  ? colors.bordeaux
                  : c.active
                    ? colors.gold
                    : 'rgba(201,168,106,.45)',
              },
            ]}
          >
            <Text style={[st.codeChar, { color: error ? colors.bordeaux : colors.ink }]}>
              {c.ch}
            </Text>
          </View>
        </View>
      ))}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(normalizeCodeInput(t))}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        autoFocus
        maxLength={20}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        accessibilityLabel="Codice di coppia"
        style={st.hiddenInput}
        caretHidden
      />
    </Pressable>
  );
}

// ── Feuille « Il tuo invito » (aperçu WhatsApp) ────────────────────────────

export function InviteSheet({
  open,
  onClose,
  partner,
  onPartner,
  url,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  partner: string;
  onPartner: (v: string) => void;
  url: string;
  onSent: () => void;
}) {
  const insets = useSafeAreaInsets();
  const animation = useSheetAnimation();
  const text = inviteMessage(partner, url);
  const send = async () => {
    Keyboard.dismiss();
    await openWhatsApp(text);
    onSent();
  };
  return (
    <Modal visible={open} transparent animationType={animation} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <Pressable
          style={st.scrim}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Chiudi"
        />
        <View accessibilityViewIsModal style={[st.sheet, { paddingBottom: insets.bottom + 24 }]}>
          <View style={st.grabber} />
          <View style={st.sheetHead}>
            <Text style={st.sheetTitle}>Il tuo invito</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chiudi"
              onPress={onClose}
              style={st.close}
            >
              <X size={20} color={colors.soft} />
            </Pressable>
          </View>
          <Field
            label="Come si chiama?"
            value={partner}
            onChangeText={onPartner}
            autoCapitalize="words"
            maxLength={40}
          />
          <Eyebrow style={{ marginTop: 18 }}>Anteprima</Eyebrow>
          <View style={st.bubble}>
            <Text style={st.bubbleText}>{text.split('\n')[0]}</Text>
            <View style={st.linkCard}>
              <Image source={require('../../assets/icon.png')} style={st.linkIcon} />
              <View style={{ flexShrink: 1 }}>
                <Text style={st.linkTitle}>Noidue</Text>
                <Text style={st.linkUrl} numberOfLines={1}>
                  {url.replace(/^https?:\/\//, '')}
                </Text>
              </View>
            </View>
          </View>
          <Text style={st.hint}>Su WhatsApp potrai ancora modificarlo.</Text>
          <PrimaryButton
            label="Apri WhatsApp"
            icon={WhatsappLogo}
            onPress={send}
            style={{ marginTop: 18 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Pastilles d'initiales ──────────────────────────────────────────────────

export function Initial({
  letter,
  variant,
}: {
  letter: string;
  /** me / partner : vue de qui a créé l'espace ; joiner / creator : vue de l'invité. */
  variant: 'me' | 'partner' | 'waiting' | 'joiner' | 'creator';
}) {
  // The profile photo when there is one (the partner may have chosen theirs while waiting).
  const photo = useProfilePhoto(
    variant === 'me' || variant === 'joiner'
      ? 'me'
      : variant === 'partner' || variant === 'creator'
        ? 'partner'
        : null,
  );
  return (
    <View
      style={[
        st.initial,
        variant === 'me' && { backgroundColor: colors.terracottaText },
        variant === 'joiner' && { backgroundColor: colors.bordeaux },
        variant === 'creator' && {
          backgroundColor: colors.terracottaText,
          borderWidth: 3,
          borderColor: colors.cream,
        },
        variant === 'partner' && {
          backgroundColor: colors.bordeaux,
          borderWidth: 3,
          borderColor: colors.cream,
        },
        variant === 'waiting' && {
          backgroundColor: colors.creamWarm,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: colors.gold,
        },
      ]}
    >
      <Text style={[st.initialText, { color: variant === 'waiting' ? colors.soft : colors.cream }]}>
        {letter.toUpperCase()}
      </Text>
      <FaceImage photo={photo} full />
    </View>
  );
}

const st = StyleSheet.create({
  headRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stepLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  bar: {
    marginTop: 10,
    marginHorizontal: 8,
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(201,168,106,.25)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.gold },
  stateBody: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 20 },
  stateNote: {
    marginTop: 12,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: colors.soft,
  },
  toastRow: { position: 'absolute', left: 20, right: 20, zIndex: 30, alignItems: 'center' },
  toast: {
    maxWidth: 340,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.ink,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  toastText: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.cream,
    textAlign: 'center',
  },
  codeRow: {
    marginTop: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  codeCellWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amp: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 22, color: colors.gold },
  dash: { width: 10, height: 1.5, backgroundColor: colors.gold },
  codeCell: {
    width: 44,
    height: 58,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  codeChar: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 30 },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    fontSize: 16,
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,33,30,.34)' },
  // On a tablet, the sheet keeps a phone's width, in the middle.
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    marginTop: 'auto',
    paddingTop: 10,
    paddingHorizontal: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.cream,
  },
  grabber: {
    width: 36,
    height: 5,
    alignSelf: 'center',
    marginBottom: 8,
    borderRadius: 3,
    backgroundColor: 'rgba(107,94,87,.3)',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sheetTitle: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 28, color: colors.bordeaux },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    marginTop: 8,
    padding: 14,
    paddingHorizontal: 16,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.3)',
  },
  bubbleText: { fontFamily: 'Nunito_400Regular', fontSize: 15, lineHeight: 22, color: colors.ink },
  linkCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(196,102,59,.08)',
  },
  linkIcon: { width: 44, height: 44, borderRadius: 11 },
  linkTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  linkUrl: { fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  hint: { marginTop: 10, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  initial: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 38 },
});
