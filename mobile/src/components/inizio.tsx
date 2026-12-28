// Composants de l'onboarding (maquette Inizio).
import { router, useCanGoBack } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { archFor } from '../lib/arch';
import { codeCells, inviteMessage, normalizeCodeInput, whatsappUrls } from '../lib/invite';
import { toastDuration } from '../lib/toast';
import { colors, TOUCH } from '../theme/colors';
import { initial, type } from '../theme/type';
import { FaceImage, useProfilePhoto } from './avatar';
import { form } from './form';
import { PageFooter, RoundButton, useOverflow } from './header';
import { CaretLeft, WhatsappLogo } from './icons';
import { useReducedMotion } from './motion';
import { Sheet } from './sheet';
import { Arch, Field, H1, IconBubble, Lead, PrimaryButton } from './ui';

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
  /** Garde la place sans rien montrer (« ora siete in due »). */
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
      style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, opacity: hidden ? 0 : 1 }}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <View style={st.headRow}>
        <View style={{ width: TOUCH }}>
          {showBack ? (
            <RoundButton icon={CaretLeft} label="Indietro" onPress={() => router.back()} />
          ) : null}
        </View>
        <Text style={st.stepLabel}>{`Passo ${step} di ${of}`}</Text>
        <View style={{ width: TOUCH }} />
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
  const { over, ...fit } = useOverflow();
  return (
    <>
      <ScrollView
        {...fit}
        contentContainerStyle={st.stateBody}
        showsVerticalScrollIndicator={false}
      >
        <IconBubble icon={icon} size={56} bg="rgba(233,195,192,.4)" />
        <H1 style={{ marginTop: 20 }}>{title}</H1>
        <Lead>{lead}</Lead>
        {note ? <Text style={st.stateNote}>{note}</Text> : null}
      </ScrollView>
      <PageFooter plain={!over}>
        <View style={{ gap: 4 }}>{children}</View>
      </PageFooter>
    </>
  );
}

// ── L'arche, ce qui s'est passé, quoi faire ────────────────────────────────
// (l'espace fermé, le compte effacé) : la page défile si le texte est grand,
// ses boutons restent dessous et ne recouvrent rien.

/** Margins and two buttons; then the words, which grow with the phone's text. */
const ARCH_AROUND = 280;
const ARCH_WORDS = 200;

export function ArchPage({
  title,
  lead,
  note,
  corner,
  children,
}: {
  title: string;
  lead: string;
  /** A last word, in the voice of the app. */
  note?: string;
  /** One way out, top right. */
  corner?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const room = height - insets.top - insets.bottom - ARCH_AROUND - ARCH_WORDS * fontScale;
  const { over, ...fit } = useOverflow();
  return (
    <>
      <View style={[st.corner, { paddingTop: insets.top + 8 }]}>{corner}</View>
      <ScrollView {...fit} contentContainerStyle={st.archBody} showsVerticalScrollIndicator={false}>
        <Arch {...archFor(room, 204)} />
        <H1 center style={{ marginTop: 26 }}>
          {title}
        </H1>
        <Lead center>{lead}</Lead>
        {note ? <Text style={st.archNote}>{note}</Text> : null}
      </ScrollView>
      <PageFooter plain={!over}>{children}</PageFooter>
    </>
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
  onFocus,
  onBlur,
}: {
  value: string;
  onChange: (v: string) => void;
  error: boolean;
  onSubmit: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const cells = codeCells(value);
  return (
    // The field covers the cells: a screen reader reads and edits it directly,
    // and skips the cells, which only show what the field holds.
    <Pressable onPress={() => ref.current?.focus()} style={st.code} accessible={false}>
      <View
        style={st.codeRow}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {cells.map((c, i) => (
          <Fragment key={i}>
            {c.sep === '&' ? (
              <Text style={st.amp} maxFontSizeMultiplier={1.1}>
                &
              </Text>
            ) : null}
            {c.sep === '-' ? <View style={st.dash} /> : null}
            <View
              style={[
                st.codeCell,
                c.active && { borderColor: colors.gold },
                error && { borderColor: colors.bordeaux },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.1}
                style={[st.codeChar, { color: error ? colors.bordeaux : colors.ink }]}
              >
                {c.ch}
              </Text>
            </View>
          </Fragment>
        ))}
      </View>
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
        onFocus={onFocus}
        onBlur={onBlur}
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
  const text = inviteMessage(partner, url);
  const send = async () => {
    Keyboard.dismiss();
    await openWhatsApp(text);
    onSent();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Il tuo invito">
      <View style={{ marginTop: 10 }}>
        <Field
          label="Come si chiama?"
          value={partner}
          onChangeText={onPartner}
          autoCapitalize="words"
          maxLength={40}
        />
      </View>
      <Text style={[form.label, { marginTop: 16 }]}>Anteprima</Text>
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
    </Sheet>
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
      {/* A picture more than a word: it keeps the size of its round. */}
      <Text
        allowFontScaling={false}
        style={[st.initialText, { color: variant === 'waiting' ? colors.soft : colors.cream }]}
      >
        {letter.toUpperCase()}
      </Text>
      <FaceImage photo={photo} full />
    </View>
  );
}

const st = StyleSheet.create({
  headRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepLabel: { ...type.label, flex: 1, textAlign: 'center', color: colors.soft },
  bar: {
    marginTop: 10,
    marginHorizontal: 8,
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(201,168,106,.25)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.gold },
  stateBody: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 20 },
  stateNote: { ...type.text, marginTop: 12, color: colors.soft },
  corner: { minHeight: TOUCH, paddingHorizontal: 20, alignItems: 'flex-end' },
  archBody: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  archNote: { ...type.quote, marginTop: 14, textAlign: 'center', color: colors.terracottaText },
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
  toastText: { ...type.textStrong, color: colors.cream, textAlign: 'center' },
  code: { marginTop: 28 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  amp: { ...type.card, color: colors.gold },
  dash: { width: 8, height: 1.5, backgroundColor: colors.gold },
  // Six cells and their signs share the width of the page, whatever it is.
  codeCell: {
    flex: 1,
    maxWidth: 48,
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: 'rgba(201,168,106,.45)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  codeChar: { ...type.figure },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    ...type.input,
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
  bubbleText: { ...type.body, color: colors.ink },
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
  linkTitle: { ...type.textBold, color: colors.bordeaux },
  linkUrl: { ...type.small, color: colors.soft },
  hint: { ...type.small, marginTop: 10, color: colors.soft },
  initial: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: initial(84),
});
