// Giochi — « 10 jeux, choisis selon l'envie du soir » (maquette 06).
// En haut, les parties ouvertes : ce qui attend mon tour d'abord. Puis on
// choisit une envie, l'app propose un jeu ; la sfida della settimana se coche
// à deux ; les Torridi sont voilés avec un cadenas doré.
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { giochiKey, useGiochi, useSfida, useStartPartita } from '../../api/hooks';
import type { GameDTO } from '../../api/types';
import { lastTouch, playHearts } from '../../components/cuori';
import {
  GAME_ICON,
  GameSheet,
  NoGames,
  PremiumSheet,
  TINT,
  UnderWayList,
} from '../../components/giochi';
import { CheckCircle, LockSimple, PuzzlePiece, Trophy, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { GiochiSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Notice } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import {
  FILTERS,
  gameMeta,
  gamesFor,
  heroFor,
  isLocked,
  partitaBadge,
  premiumLine,
  sfidaView,
  underWay,
  type Filter,
} from '../../lib/giochi';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { draftKey } from '../../lib/partita';
import { prefs } from '../../lib/storage';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple } from '../../state/session';
import { colors } from '../../theme/colors';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : e ? 'UNKNOWN' : null);

export default function Giochi() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const couple = useCouple().data;
  const giochi = useGiochi({ watching: useIsFocused() });
  const start = useStartPartita();
  const sfida = useSfida();
  const toast = useToast({ tabs: true });
  const [filter, setFilter] = useState<Filter>('Tutti');
  const [sheet, setSheet] = useState<GameDTO | null>(null);
  const [paywall, setPaywall] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const played = useRef(false);

  const v = giochi.data;
  const shown = useShownError(giochi);
  const err = codeOf(shown);
  const alone = err === 'COUPLE_INCOMPLETE' || couple?.status === 'WAITING';
  const refresh = () => qc.invalidateQueries({ queryKey: giochiKey });
  const pull = usePull(refresh);
  const partner = couple?.partner?.firstName ?? 'chi ami';

  useFreshOnFocus();
  // Back from a game, « Partite aperte » comes first: it says what happens next.
  useFocusEffect(
    useCallback(() => {
      if (played.current) page.current?.scrollTo({ y: 0, animated: false });
      played.current = false;
    }, []),
  );

  // My partner typed a code meanwhile: what the offer sells is open already.
  const premium = v?.premium;
  useEffect(() => {
    if (premium) setPaywall(false);
  }, [premium]);

  const pickFilter = (f: Filter) => {
    if (f === filter) return;
    Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: true }).start(() => {
      setFilter(f);
      Animated.timing(fade, { toValue: 1, duration: 130, useNativeDriver: true }).start();
    });
  };

  const enter = (id: string, again = false) => {
    setSheet(null);
    played.current = true;
    router.push(again ? `/gioco/${id}?rivedi=1` : `/gioco/${id}`);
  };

  /** Under way, it opens where it stands; else its card first, with the rule. */
  const open = async (g: GameDTO) => {
    if (!v) return;
    const p = underWay(v, g.id);
    if (!p && isLocked(g, v.premium)) return setPaywall(true);
    // My turn: the rule first, unless I have already begun on this phone.
    if (p && (p.state !== 'PLAY' || !g.rule || (await prefs.get(draftKey(p.id), null))))
      return enter(p.id);
    start.reset();
    setSheet(g);
  };

  const onStart = () => {
    if (!sheet || !v) return;
    const p = underWay(v, sheet.id);
    if (p) return enter(p.id);
    start.mutate(
      { gameId: sheet.id },
      {
        onSuccess: (n) => enter(n.id),
        onError: (e) => {
          // The trial ended meanwhile: the offer, not an error.
          if (codeOf(e) === 'PREMIUM_REQUIRED') {
            setSheet(null);
            setPaywall(true);
          }
        },
      },
    );
  };

  let body: React.ReactNode;
  if (alone) {
    body = <WaitingPartner />;
  } else if (!v) {
    body =
      err && err !== 'OFFLINE' ? (
        <View style={{ marginTop: 18 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={refresh} />
        </View>
      ) : err ? (
        <OfflineState onRetry={refresh} />
      ) : (
        <GiochiSkeleton />
      );
  } else if (!v.games.length) {
    body = <NoGames busy={giochi.isFetching} onRetry={() => void refresh()} />;
  } else {
    const hero = heroFor(v, filter);
    const sf = sfidaView(v);
    const list = gamesFor(v, filter);
    // Two columns exactly as wide as the cards above (the app is 640 wide at most).
    const col = (Math.min(width, 640) - 40 - 12) / 2;
    body = (
      <Animated.View style={{ opacity: fade }}>
        {hero ? (
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>{hero.label}</Text>
            <Text style={styles.heroName}>{hero.game.name}</Text>
            <Text style={styles.heroLine}>{hero.line}</Text>
            <View style={styles.heroRow}>
              <View style={styles.heroDur}>
                <Text style={styles.heroDurText}>{`${hero.game.min} min`}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${hero.cta}: ${hero.game.name}`}
                onPress={() => void open(hero.game)}
                style={({ pressed }) => [styles.heroCta, pressed && { opacity: 0.88 }]}
              >
                <Text style={styles.heroCtaText}>{hero.cta}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.sfida}>
          <View style={styles.sfidaHead}>
            <Text style={styles.sfidaLabel}>Sfida della settimana</Text>
            <Text style={styles.sfidaUntil}>Fino a domenica</Text>
          </View>
          <View style={styles.sfidaTitleRow}>
            <View style={[styles.bubble, { backgroundColor: 'rgba(201,168,106,.18)' }]}>
              <Trophy size={20} color={colors.bordeaux} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sfidaTitle}>{v.sfida.title}</Text>
              <Text style={styles.sfidaText}>{v.sfida.text}</Text>
            </View>
          </View>
          <View style={styles.segs}>
            {sf.segs.map((on, i) => (
              <View
                key={i}
                style={[styles.seg, { backgroundColor: on ? colors.sage : 'rgba(107,94,87,.16)' }]}
              />
            ))}
          </View>
          <Text style={styles.sfidaLine}>{sf.line}</Text>
          {sf.mark ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: sfida.isPending }}
              disabled={sfida.isPending}
              onPress={() => {
                const from = lastTouch();
                sfida.mutate(undefined, {
                  onSuccess: (n) => {
                    const won = sfidaView(n).won;
                    if (won) playHearts({ kind: 'burst', from });
                    toast.show(won ? 'Sfida riuscita, per voi due.' : 'Segnata, per voi due.');
                  },
                  onError: (e) => toast.show(messageFor(codeOf(e) ?? 'UNKNOWN')),
                });
              }}
              style={({ pressed }) => [styles.outline, pressed && { opacity: 0.8 }]}
            >
              {sfida.isPending ? (
                <ActivityIndicator color={colors.bordeaux} />
              ) : (
                <Text style={styles.outlineText}>{sf.mark}</Text>
              )}
            </Pressable>
          ) : sf.won ? (
            <View style={styles.won}>
              <CheckCircle size={20} color={colors.sage} />
              <Text style={styles.wonText}>Sfida riuscita. La prossima arriva lunedì.</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.grid}>
          {list.map((g) => {
            const p = underWay(v, g.id);
            const locked = !p && isLocked(g, v.premium);
            const badge = p
              ? partitaBadge(p)
              : v.playedToday.includes(g.id) && !locked
                ? 'Giocato oggi'
                : null;
            const mine = !!p && p.state !== 'WAIT';
            const I = GAME_ICON[g.icon] ?? PuzzlePiece;
            return (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.name}, ${g.min} minuti${locked ? ', Premium' : ''}${badge ? `, ${badge}` : ''}`}
                onPress={() => void open(g)}
                style={({ pressed }) => [styles.card, { width: col }, pressed && styles.pressed]}
              >
                <View style={{ opacity: locked ? 0.55 : 1 }}>
                  <View style={[styles.bubble, { backgroundColor: TINT[g.tint] }]}>
                    <I size={20} color={colors.bordeaux} />
                  </View>
                  <Text style={styles.cardName}>{g.name}</Text>
                  <Text style={styles.cardMeta}>{gameMeta(g)}</Text>
                </View>
                {locked ? (
                  <View style={styles.premium}>
                    <LockSimple size={12} color={colors.gold} weight="bold" />
                    <Text style={styles.premiumText}>Premium</Text>
                  </View>
                ) : badge ? (
                  <View style={[styles.badge, mine && styles.badgeMine]}>
                    <Text style={[styles.badgeText, mine && { color: colors.cream }]}>{badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.foot}>
          Un gioco al giorno basta. La fiamma conta la presenza, non il punteggio.
        </Text>
        {v.premiumUntil ? (
          <Text style={[styles.foot, { marginTop: 8 }]}>{premiumLine(v.premiumUntil)}</Text>
        ) : null}
      </Animated.View>
    );
  }

  const last = sheet ? v?.ultime[sheet.id] : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        ref={page}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={colors.terracotta}
          />
        }
      >
        {err === 'OFFLINE' && v ? (
          <View style={{ marginBottom: 14 }}>
            <Notice
              icon={WifiSlash}
              text={`${connectionLead(shown)} · I giochi si aggiornano appena torna la rete.`}
              action="Riprova"
              onAction={refresh}
            />
          </View>
        ) : null}
        {/* A page that speaks for itself (alone, no network, no game) has its own title. */}
        {alone || (!v && err === 'OFFLINE') || v?.games.length === 0 ? null : (
          <>
            <Text accessibilityRole="header" style={styles.title}>
              Giochi per voi due
            </Text>
            <Text style={styles.lead}>Scegliete in base a come vi sentite stasera.</Text>
          </>
        )}
        {v?.games.length && !alone ? (
          <>
            <UnderWayList v={v} partner={partner} onOpen={(g) => void open(g)} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filters}
              contentContainerStyle={{ gap: 8, paddingRight: 20 }}
            >
              {FILTERS.map((f) => {
                const on = f === filter;
                return (
                  <Pressable
                    key={f}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => pickFilter(f)}
                    style={[styles.chip, on ? styles.chipOn : styles.chipOff]}
                  >
                    <Text style={[styles.chipText, { color: on ? colors.cream : colors.bordeaux }]}>
                      {f}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}
        {body}
      </ScrollView>
      <GameSheet
        game={sheet}
        partita={sheet && v ? underWay(v, sheet.id) : undefined}
        partner={partner}
        busy={start.isPending}
        error={start.error ? messageFor(codeOf(start.error) ?? 'UNKNOWN') : null}
        onStart={onStart}
        onLast={last ? () => enter(last.id, true) : null}
        onClose={() => setSheet(null)}
      />
      <PremiumSheet
        open={paywall}
        onClose={() => setPaywall(false)}
        onOpened={(until) => {
          setPaywall(false);
          toast.show(premiumLine(until));
        }}
      />
      {toast.node}
    </View>
  );
}

const CARD = {
  borderRadius: 20,
  backgroundColor: colors.white,
  borderWidth: 1,
  borderColor: 'rgba(201,168,106,.45)',
  shadowColor: colors.ink,
  shadowOpacity: 0.05,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
} as const;

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28 },
  title: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 36,
    lineHeight: 40,
    color: colors.bordeaux,
  },
  lead: { marginTop: 4, fontFamily: 'Nunito_400Regular', fontSize: 16, color: colors.soft },
  filters: { marginTop: 18, marginRight: -20, flexGrow: 0 },
  chip: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  chipOn: { backgroundColor: colors.terracottaText, borderColor: colors.terracottaText },
  chipOff: { backgroundColor: colors.white, borderColor: 'rgba(201,168,106,.6)' },
  chipText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15 },
  hero: {
    marginTop: 18,
    padding: 22,
    borderRadius: 28,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  heroLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.rose,
  },
  heroName: {
    marginTop: 8,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 34,
    lineHeight: 38,
    color: colors.cream,
  },
  heroLine: { marginTop: 4, fontFamily: 'Nunito_400Regular', fontSize: 15, color: colors.cream },
  heroRow: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroDur: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(233,195,192,.6)',
    justifyContent: 'center',
  },
  heroDurText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.cream },
  heroCta: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.terracottaText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCtaText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 17, color: colors.cream },
  sfida: { ...CARD, marginTop: 14, padding: 18 },
  sfidaHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sfidaLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  sfidaUntil: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  sfidaTitleRow: { marginTop: 12, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  sfidaTitle: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 24,
    lineHeight: 28,
    color: colors.bordeaux,
  },
  sfidaText: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
  segs: { marginTop: 16, flexDirection: 'row', gap: 6 },
  seg: { flex: 1, height: 6, borderRadius: 3 },
  sfidaLine: { marginTop: 10, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.ink },
  outline: {
    marginTop: 14,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  won: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(126,143,110,.14)',
  },
  wonText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.ink },
  grid: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { ...CARD, minHeight: 132, padding: 16, justifyContent: 'space-between' },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  bubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardName: {
    marginTop: 14,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  cardMeta: { marginTop: 2, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  premium: {
    position: 'absolute',
    top: 14,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.white,
  },
  premiumText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 11, color: colors.bordeaux },
  badge: {
    marginTop: 10,
    alignSelf: 'flex-start',
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(126,143,110,.18)',
    justifyContent: 'center',
  },
  badgeMine: { backgroundColor: colors.terracottaText },
  badgeText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 11, color: colors.ink },
  foot: {
    marginTop: 18,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
  },
});
