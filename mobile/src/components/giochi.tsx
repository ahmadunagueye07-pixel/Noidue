// Giochi (maquette 06) : icônes des jeux, fiche d'un jeu, page Premium.
import type { Icon } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { useRedeemCode } from '../api/hooks';
import type { GameDTO, GiochiDTO } from '../api/types';
import { messageFor } from '../lib/errors.it';
import { partitaLine, type UnderWay } from '../lib/giochi';
import { colors } from '../theme/colors';
import {
  CaretRight,
  Check,
  Feather,
  Flame,
  HandHeart,
  HourglassMedium,
  HouseLine,
  Images,
  LockSimple,
  MaskHappy,
  PencilSimpleLine,
  PuzzlePiece,
  Question,
  Shuffle,
  Timer,
} from './icons';
import { Sheet } from './sheet';
import { Field, H1, IconBubble, Lead, Notice, PrimaryButton, TextButton } from './ui';

export const GAME_ICON: Record<string, Icon> = {
  question: Question,
  pencil: PencilSimpleLine,
  mask: MaskHappy,
  house: HouseLine,
  'hand-heart': HandHeart,
  images: Images,
  shuffle: Shuffle,
  feather: Feather,
  timer: Timer,
  flame: Flame,
};

export const TINT = { rose: 'rgba(233,195,192,.4)', sage: 'rgba(126,143,110,.17)' } as const;

/** Cards read together: one phone for two. */
const ONE_PHONE = new Set(['ricordi', 'sfida']);

/** What comes before « Iniziamo » in a Torrido: nobody is asked twice, or alone. */
const CONSENT: Record<string, { note: string; go: string }> = {
  sfida: { note: "Solo se ne avete voglia tutt'e due.", go: 'Sì, ci stiamo' },
  desideri: { note: "Si apre solo se ne avete voglia tutt'e due.", go: 'Iniziamo' },
};

/** The short card of a game: the rule in a few words, how long, « Iniziamo ». */
export function GameSheet({
  game,
  partita,
  partner,
  busy,
  error,
  onStart,
  onLast,
  onClose,
}: {
  game: GameDTO | null;
  /** The one under way, when it is my turn: the button says so. */
  partita: UnderWay | undefined;
  partner: string;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  /** Opens the last one the two of them finished, when there is one. */
  onLast: (() => void) | null;
  onClose: () => void;
}) {
  const g = game;
  const consent = g ? CONSENT[g.id] : undefined;
  const how = partita
    ? partitaLine(partita, partner)
    : g && !ONE_PHONE.has(g.id)
      ? `Giocate dai vostri telefoni, quando volete. Appena hai finito, avvisiamo ${partner}.`
      : null;
  return (
    <Sheet open={!!g} onClose={onClose} title={g?.name ?? ''}>
      {g ? (
        <>
          <Text style={styles.meta}>{`2 giocatori · ${g.min} min`}</Text>
          <Text style={styles.rule}>{g.rule}</Text>
          {how ? <Text style={styles.how}>{how}</Text> : null}
          {consent ? <Text style={styles.note}>{consent.note}</Text> : null}
          {error ? (
            <View style={{ marginTop: 12 }}>
              <Notice text={error} />
            </View>
          ) : null}
          <PrimaryButton
            label={partita ? 'Gioco la mia parte' : (consent?.go ?? 'Iniziamo')}
            busy={busy}
            onPress={onStart}
            style={{ marginTop: 18 }}
          />
          {onLast ? (
            <TextButton
              label="Rivedete l'ultima partita"
              onPress={onLast}
              style={{ marginTop: 4 }}
            />
          ) : null}
          <TextButton label="Non ora" onPress={onClose} style={{ marginTop: 4 }} />
        </>
      ) : null}
    </Sheet>
  );
}

/** Never more than this at the top of Giochi: the grid says the others too. */
const ROWS = 3;

/** « Partite aperte » : what waits for me first, then what waits for my partner. */
export function UnderWayList({
  v,
  partner,
  onOpen,
}: {
  v: GiochiDTO;
  partner: string;
  onOpen: (game: GameDTO) => void;
}) {
  const rows = v.partite.slice(0, ROWS).flatMap((p) => {
    const game = v.games.find((g) => g.id === p.gameId);
    return game ? [{ p, game }] : [];
  });
  if (!rows.length) return null;
  return (
    <View style={styles.rows}>
      <Text style={styles.rowsLabel}>Partite aperte</Text>
      {rows.map(({ p, game }, i) => {
        const waiting = p.state === 'WAIT';
        const I = waiting ? HourglassMedium : (GAME_ICON[game.icon] ?? PuzzlePiece);
        const line = partitaLine(p, partner);
        return (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${game.name}. ${line}`}
            onPress={() => onOpen(game)}
            style={({ pressed }) => [
              styles.row,
              i > 0 && styles.rowRule,
              pressed && { opacity: 0.6 },
            ]}
          >
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: waiting ? 'rgba(107,94,87,.1)' : TINT.rose },
              ]}
            >
              <I size={20} color={waiting ? colors.soft : colors.bordeaux} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowName}>{game.name}</Text>
              <Text style={[styles.rowLine, !waiting && { color: colors.terracottaText }]}>
                {line}
              </Text>
            </View>
            <CaretRight size={18} color={colors.soft} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** No game to show: a calm word and a way to look again, never a blank page. */
export function NoGames({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  return (
    <View style={{ marginTop: 32 }}>
      <IconBubble icon={PuzzlePiece} size={56} />
      <H1 style={{ marginTop: 20 }}>I giochi stanno arrivando</H1>
      <Lead>{"Per ora non ne troviamo nessuno. Date un'altra occhiata tra poco."}</Lead>
      <PrimaryButton label="Aggiorna" busy={busy} onPress={onRetry} style={{ marginTop: 24 }} />
    </View>
  );
}

const PLANS = [
  { id: 'mensile', name: 'Mensile', price: '7,99 €', per: 'al mese', then: 'Poi, al mese' },
  {
    id: 'annuale',
    name: 'Annuale',
    price: '39,99 €',
    per: "all'anno · 3,33 € al mese",
    then: "Poi, all'anno",
  },
] as const;

/**
 * « Hai un codice? » : one line, then the field. Closed with the sheet, it is
 * new again at the next opening.
 */
function CodeField({
  busy,
  onApply,
  onTyping,
}: {
  busy: boolean;
  /** Why the code was refused, or null. */
  onApply: (code: string) => Promise<string | null>;
  onTyping: (typing: boolean) => void;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (code === null)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setCode('')}
        style={({ pressed }) => [styles.codeLink, pressed && { opacity: 0.6 }]}
      >
        <Text style={styles.codeLinkText}>Hai un codice?</Text>
      </Pressable>
    );
  const apply = async () => {
    if (busy) return;
    setError(null);
    setError(code.trim() ? await onApply(code) : 'Scrivi il codice, poi tocca Applica.');
  };
  return (
    <View style={styles.code}>
      <View style={styles.codeRow}>
        <View style={{ flex: 1 }}>
          <Field
            label="Codice"
            value={code}
            onChangeText={(t) => {
              setCode(t);
              setError(null);
            }}
            placeholder="ND-BETA-7K2M"
            maxLength={60}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect={false}
            returnKeyType="go"
            submitBehavior="submit"
            onSubmitEditing={() => void apply()}
            onFocus={() => onTyping(true)}
            onBlur={() => onTyping(false)}
            style={[styles.codeText, error ? { borderColor: colors.bordeaux } : null]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => void apply()}
          style={({ pressed }) => [
            styles.codeApply,
            pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
            busy && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.codeApplyText}>{busy ? 'Verifico…' : 'Applica'}</Text>
        </Pressable>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.codeError}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * « 1 abbonamento per due » : the offer, as in the mockup. Purchases go
 * through the stores and arrive with the subscription slice (tranche 7);
 * until then the page says so plainly, it never pretends to charge. A code
 * opens Premium already.
 */
export function PremiumSheet({
  open,
  onClose,
  onOpened,
}: {
  open: boolean;
  onClose: () => void;
  /** A code opened Premium for the two, until this day: the offer is over. */
  onOpened: (until: string) => void;
}) {
  const [plan, setPlan] = useState<(typeof PLANS)[number]['id']>('mensile');
  const [asked, setAsked] = useState(false);
  // Here, not in the field: closed while it is being checked, a code still opens Premium.
  const redeem = useRedeemCode();
  const field = useRef({ top: 0, typing: false }).current;
  const chosen = PLANS.find((p) => p.id === plan)!;
  const store = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const close = () => {
    setAsked(false);
    onClose();
  };
  const apply = async (code: string) => {
    try {
      const { premiumUntil } = await redeem.mutateAsync(code);
      Keyboard.dismiss();
      setAsked(false);
      onOpened(premiumUntil);
      return null;
    } catch (err) {
      return messageFor(err instanceof ApiError ? err.code : 'UNKNOWN');
    }
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      label="Premium"
      title="1 abbonamento per due"
      keep={() => (field.typing ? field.top : null)}
    >
      {[
        'Tutti i 10 giochi, anche i Torridi',
        'Un solo abbonamento, vale per voi due',
        'Disdite quando volete',
      ].map((t) => (
        <View key={t} style={styles.perk}>
          <Check size={18} color={colors.soft} />
          <Text style={styles.perkText}>{t}</Text>
        </View>
      ))}
      <View style={styles.plans}>
        {PLANS.map((p) => {
          const on = p.id === plan;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${p.name}, ${p.price} ${p.per}`}
              onPress={() => setPlan(p.id)}
              style={[styles.plan, on && styles.planOn]}
            >
              <View style={styles.planHead}>
                <Text style={styles.planName}>{p.name}</Text>
                <View style={[styles.radio, on && styles.radioOn]} />
              </View>
              <Text style={styles.planPrice}>{p.price}</Text>
              <Text style={styles.planPer}>{p.per}</Text>
            </Pressable>
          );
        })}
      </View>
      <View onLayout={(e) => void (field.top = e.nativeEvent.layout.y)}>
        <CodeField
          busy={redeem.isPending}
          onApply={apply}
          onTyping={(typing) => void (field.typing = typing)}
        />
      </View>
      <View style={styles.summary}>
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>Oggi</Text>
          <Text style={styles.sumBig}>0 €</Text>
        </View>
        <Text style={styles.sumNote}>Prova gratuita di 7 giorni</Text>
        <View style={styles.sumRule} />
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>{chosen.then}</Text>
          <Text style={styles.sumPrice}>{chosen.price}</Text>
        </View>
      </View>
      {asked ? (
        <View style={{ marginTop: 14 }}>
          <Notice
            icon={LockSimple}
            text="L'abbonamento arriva quando Noidue sarà sugli store. Per ora i giochi Torridi si aprono con un codice."
          />
        </View>
      ) : null}
      <PrimaryButton
        label="Inizia la prova gratuita"
        onPress={() => setAsked(true)}
        style={{ marginTop: 16 }}
      />
      <Text style={styles.legal}>
        {`Pagamento tramite ${store}. Disdite quando volete, anche durante la prova.`}
      </Text>
      <TextButton label="Non ora" onPress={close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  meta: { marginTop: 2, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  rule: {
    marginTop: 14,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 25,
    color: colors.ink,
  },
  how: {
    marginTop: 12,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: colors.soft,
  },
  note: {
    marginTop: 12,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  rows: {
    marginTop: 18,
    paddingTop: 16,
    paddingBottom: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(196,102,59,.45)',
  },
  rowsLabel: {
    marginBottom: 2,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  row: { minHeight: 68, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowRule: { borderTopWidth: 1, borderTopColor: 'rgba(201,168,106,.3)' },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20, color: colors.ink },
  rowLine: {
    marginTop: 1,
    fontFamily: 'Nunito_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  perk: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  perkText: { fontFamily: 'Nunito_400Regular', fontSize: 16, color: colors.ink },
  plans: { marginTop: 18, flexDirection: 'row', gap: 12 },
  plan: {
    flex: 1,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: colors.white,
  },
  planOn: {
    borderWidth: 2,
    borderColor: colors.terracottaText,
    backgroundColor: 'rgba(196,102,59,.06)',
  },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.soft },
  radioOn: { borderWidth: 6, borderColor: colors.terracottaText },
  planPrice: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    color: colors.bordeaux,
  },
  planPer: { fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  codeLink: { marginTop: 6, height: 48, alignSelf: 'flex-start', justifyContent: 'center' },
  codeLinkText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 15,
    textDecorationLine: 'underline',
    color: colors.bordeaux,
  },
  code: { marginTop: 14 },
  codeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  codeText: { fontFamily: 'Nunito_800ExtraBold', letterSpacing: 0.64 },
  codeApply: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.3)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  codeError: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  summary: {
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.white,
  },
  sumRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sumLabel: { fontFamily: 'Nunito_400Regular', fontSize: 16, color: colors.ink },
  sumBig: { fontFamily: 'Nunito_800ExtraBold', fontSize: 18, color: colors.ink },
  sumNote: { marginTop: 4, fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  sumRule: { marginVertical: 14, height: 1, backgroundColor: 'rgba(201,168,106,.35)' },
  sumPrice: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    color: colors.bordeaux,
  },
  legal: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
  },
});
