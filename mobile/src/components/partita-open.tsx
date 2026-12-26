// La suite d'une partie, une fois ma part scellée : l'attente calme, le second
// geste (trouver la bugie, choisir un désir), puis la découverte à deux. Et
// les jeux de cartes, sur un seul téléphone.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PartitaDTO, PartitaPartDTO } from '../api/types';
import {
  matchLine,
  pairLabel,
  partitaEnd,
  portraitTheme,
  roundLabel,
  roundTitle,
  sameAt,
} from '../lib/partita';
import { colors } from '../theme/colors';
import { Drawing } from './drawing';
import { CheckCircle, HourglassMedium, LockSimple, MaskHappy } from './icons';
import {
  AnswerBox,
  ChoiceRow,
  FadeIn,
  GameFrame,
  MatchStrip,
  Option,
  partitaText as t,
  type Names,
} from './partita';
import { CardTimer } from './timer';
import { IconBubble, PrimaryButton, TextButton } from './ui';

interface OpenProps {
  p: PartitaDTO;
  names: Names;
  notice: ReactNode;
  onClose: () => void;
}

/** What one person sealed, in a game that is not made of choices. */
function Part({ part, by }: { part: PartitaPartDTO; by: string }) {
  const { width } = useWindowDimensions();
  if (part.drawing)
    return (
      <View style={{ marginTop: 12 }}>
        <Drawing
          strokes={part.drawing}
          size={Math.min(width, 640) - 40 - 34}
          label={`Il ritratto disegnato da ${by}`}
        />
      </View>
    );
  return (
    <View style={{ marginTop: 2 }}>
      {(part.texts ?? []).map((text, i) => (
        <Text key={i} style={t.said}>
          {part.texts!.length === 1 ? `«${text}»` : text}
        </Text>
      ))}
    </View>
  );
}

// ── Waiting ────────────────────────────────────────────────────────────────

/** Nothing left for me to do: a quiet page I can close, never a wheel. */
export function Waiting({ p, names, notice, onClose }: OpenProps) {
  const { partner } = names;
  const choice = p.second?.mine ?? null;
  const theirs = choice === null ? null : p.partner?.texts?.[choice];
  const found = p.second?.lies && choice === p.second.lies.partner;
  return (
    <GameFrame
      label={p.name}
      progress={0.9}
      onClose={onClose}
      footer={<PrimaryButton label="Torna ai giochi" onPress={onClose} />}
    >
      {notice}
      <FadeIn>
        <IconBubble icon={theirs ? HourglassMedium : LockSimple} size={56} />
        {theirs ? (
          <>
            <Text accessibilityRole="header" style={[t.h1, st.title]}>
              {p.kind === 'wishes'
                ? 'La tua scelta è fatta'
                : found
                  ? 'Bugia trovata'
                  : 'Questa volta ti è sfuggita'}
            </Text>
            <Text style={t.lead}>
              {p.kind === 'wishes'
                ? `Appena ${partner} avrà scelto tra i tuoi, li vedete insieme. Ti avvisiamo noi.`
                : `Ora tocca a ${partner} trovare la tua. Poi vedete tutto insieme: ti avvisiamo noi.`}
            </Text>
            {p.kind === 'wishes' ? (
              <AnswerBox who={partner} me={false} title={`Tra i desideri di ${partner}`}>
                <Text style={t.said}>{theirs}</Text>
              </AnswerBox>
            ) : (
              <Sentences
                who={partner}
                me={false}
                title={`Le frasi di ${partner}`}
                texts={p.partner!.texts!}
                lie={p.second!.lies!.partner}
                guess={choice}
                guessedBy="Tu pensavi a questa"
              />
            )}
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[t.h1, st.title]}>
              La tua parte è sigillata
            </Text>
            <Text style={t.lead}>
              {`Appena ${partner} avrà giocato, si apre tutto insieme. Puoi chiudere: ti avvisiamo noi.`}
            </Text>
            {!p.mine ? null : p.kind === 'choices' ? (
              <View style={{ marginTop: 26 }}>
                <Text style={t.over}>Le tue scelte</Text>
                {p.rounds.map((r, i) => (
                  <ChoiceRow
                    key={i}
                    question={roundTitle(p, i)}
                    answer={r.opts![p.mine!.choices![i]!]!}
                  />
                ))}
              </View>
            ) : (
              <AnswerBox who={names.me} me title="La tua parte">
                <Part part={p.mine} by={names.me} />
              </AnswerBox>
            )}
          </>
        )}
      </FadeIn>
    </GameFrame>
  );
}

// ── The second step ────────────────────────────────────────────────────────

export function Guess({
  p,
  names,
  notice,
  onClose,
  onChoose,
  busy,
}: OpenProps & { onChoose: (choice: number) => void; busy: boolean }) {
  const [on, setOn] = useState<number | null>(null);
  const wishes = p.kind === 'wishes';
  return (
    <GameFrame
      label={p.name}
      progress={0.7}
      onClose={onClose}
      footer={
        <PrimaryButton
          label={wishes ? 'Scelgo questo' : 'È questa la bugia'}
          disabled={on === null}
          busy={busy}
          onPress={() => on !== null && onChoose(on)}
        />
      }
    >
      {notice}
      <FadeIn>
        <Text accessibilityRole="header" style={t.h1}>
          {wishes ? `I desideri di ${names.partner}` : 'Trova la bugia'}
        </Text>
        <Text style={t.lead}>
          {wishes
            ? 'Scegline uno da realizzare, tra quelli che vanno anche a te. Quando, lo decidete voi.'
            : `Due frasi di ${names.partner} sono vere, una è inventata. Quale?`}
        </Text>
        <View style={{ marginTop: 6 }}>
          {p.partner!.texts!.map((text, i) => (
            <Option key={i} mark={'123'[i]!} text={text} on={on === i} onPress={() => setOn(i)} />
          ))}
        </View>
      </FadeIn>
    </GameFrame>
  );
}

/** Three sentences: the lie is marked, and the one the other person had chosen. */
function Sentences({
  who,
  me,
  title,
  texts,
  lie,
  guess,
  guessedBy,
}: {
  who: string;
  me: boolean;
  title: string;
  texts: string[];
  lie: number | null;
  guess: number | null;
  /** « Marco pensava a questa », under a true sentence taken for the lie. */
  guessedBy: string;
}) {
  return (
    <AnswerBox who={who} me={me} title={title}>
      {texts.map((text, i) => {
        const isLie = i === lie;
        const I = isLie ? MaskHappy : CheckCircle;
        return (
          <View key={i} style={st.sentence}>
            <I size={20} color={isLie ? colors.bordeaux : colors.sage} />
            <View style={{ flex: 1 }}>
              <Text style={[t.small, isLie && { fontFamily: 'Nunito_800ExtraBold' }]}>{text}</Text>
              <Text style={st.tag}>
                {isLie
                  ? guess === i
                    ? 'La bugia, scoperta'
                    : 'La bugia'
                  : guess === i
                    ? `Vera. ${guessedBy}`
                    : 'Vera'}
              </Text>
            </View>
          </View>
        );
      })}
    </AnswerBox>
  );
}

// ── Discovering it together ────────────────────────────────────────────────

/** Both answers of a round. In « Quanto mi conosci », the true one comes first. */
function RoundAnswers({ p, round, names }: { p: PartitaDTO; round: number; names: Names }) {
  const r = p.rounds[round]!;
  const said = (part: PartitaPartDTO | null) => r.opts![part!.choices![round]!]!;
  const mine = (
    <AnswerBox
      key="me"
      who={names.me}
      me
      {...(r.about && { title: r.about === 'ME' ? 'La tua risposta' : 'Tu hai pensato' })}
    >
      <Text style={t.said}>{said(p.mine)}</Text>
    </AnswerBox>
  );
  const theirs = (
    <AnswerBox
      key="partner"
      who={names.partner}
      me={false}
      {...(r.about && {
        title: r.about === 'ME' ? `${names.partner} ha pensato` : `La risposta di ${names.partner}`,
      })}
    >
      <Text style={t.said}>{said(p.partner)}</Text>
    </AnswerBox>
  );
  return r.about === 'PARTNER' ? [theirs, mine] : [mine, theirs];
}

/** Every round on one page, the common ones marked. */
function AllRounds({ p, names }: { p: PartitaDTO; names: Names }) {
  return (
    <View style={{ marginTop: 18 }}>
      {p.rounds.map((r, i) => {
        const [mine, theirs] = [p.mine, p.partner].map((x) => r.opts![x!.choices![i]!]!);
        const same = sameAt(p, i);
        const guess = r.about === 'ME' ? `${names.partner} pensava` : 'Tu pensavi';
        const truth = r.about === 'ME' ? mine : theirs;
        const thought = r.about === 'ME' ? theirs : mine;
        return (
          <View key={i} style={st.round}>
            <View style={{ flex: 1 }}>
              {p.gameId === 'scegli' ? null : (
                <Text style={st.roundTitle}>{r.title ?? r.text}</Text>
              )}
              {same ? (
                <Text style={t.strong}>{mine}</Text>
              ) : r.about ? (
                <>
                  <Text style={t.strong}>{truth}</Text>
                  <Text style={t.small}>{`${guess}: ${thought}`}</Text>
                </>
              ) : (
                <>
                  <Text style={t.small}>{`${names.me}: ${mine}`}</Text>
                  <Text style={t.small}>{`${names.partner}: ${theirs}`}</Text>
                </>
              )}
            </View>
            {same ? (
              <View accessible accessibilityLabel={r.about ? 'Indovinata' : 'Stessa scelta'}>
                <CheckCircle size={22} color={colors.sage} weight="fill" />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Under a wish that was chosen, the two others. */
function Chosen({ texts, chosen }: { texts: string[]; chosen: number }) {
  return (
    <>
      <Text style={t.said}>{texts[chosen]}</Text>
      <Text style={[t.hint, { marginTop: 10 }]}>
        {`Gli altri due: ${texts.filter((_, i) => i !== chosen).join(' · ')}`}
      </Text>
    </>
  );
}

/**
 * Both parts are open. Choices are discovered one round at a time, with a way
 * straight to the end; the other games open on one page. `onSeen` once the
 * last page is reached: before that, the game stays at the top of Giochi.
 */
export function Reveal({
  p,
  names,
  notice,
  onClose,
  again,
  onSeen,
  onAnother,
  starting,
}: OpenProps & {
  /** Opened to be read again: straight to the last page. */
  again: boolean;
  onSeen: () => void;
  onAnother: () => void;
  starting: boolean;
}) {
  const total = p.kind === 'choices' ? p.rounds.length : 0;
  const [round, setRound] = useState(again ? total : 0);
  const atEnd = round >= total;
  useEffect(() => {
    if (atEnd && !again) onSeen();
  }, [atEnd, again]);

  if (!atEnd) {
    const m = matchLine(p, round, names.partner);
    const r = p.rounds[round]!;
    return (
      <GameFrame
        label={roundLabel(p, round)}
        progress={(round + 1) / total}
        onClose={onClose}
        footer={
          <>
            <PrimaryButton
              label={round < total - 1 ? 'Avanti' : "Vedi com'è andata"}
              onPress={() => setRound(round + 1)}
            />
            <TextButton
              label="Vedi tutto insieme"
              onPress={() => setRound(total)}
              style={{ marginTop: 4 }}
            />
          </>
        }
      >
        <FadeIn key={round} ms={400}>
          {r.title ? <Text style={t.over}>{r.title}</Text> : null}
          <Text accessibilityRole="header" style={t.question}>
            {p.gameId === 'scegli' ? pairLabel(r.opts!) : r.text}
          </Text>
          <RoundAnswers p={p} round={round} names={names} />
          <MatchStrip {...m} />
        </FadeIn>
      </GameFrame>
    );
  }

  const end = partitaEnd(p);
  const s = p.second;
  return (
    <GameFrame
      label={p.name}
      progress={1}
      onClose={onClose}
      footer={
        <>
          <PrimaryButton label="Fatto" onPress={onClose} />
          <TextButton
            label={starting ? 'Un attimo…' : "Un'altra partita"}
            onPress={() => !starting && onAnother()}
            style={{ marginTop: 4 }}
          />
        </>
      }
    >
      {notice}
      <FadeIn ms={400}>
        <Text accessibilityRole="header" style={t.h1}>
          {end.title}
        </Text>
        {end.met ? <Text style={st.met}>{end.met}</Text> : null}
        {end.talk ? <Text style={[t.lead, { marginTop: 6 }]}>{end.talk}</Text> : null}
        {p.kind === 'choices' ? (
          <AllRounds p={p} names={names} />
        ) : p.kind === 'lie' && s?.lies ? (
          <>
            <Sentences
              who={names.partner}
              me={false}
              title={`Le frasi di ${names.partner}`}
              texts={p.partner!.texts!}
              lie={s.lies.partner}
              guess={s.mine}
              guessedBy="Tu pensavi a questa"
            />
            <Sentences
              who={names.me}
              me
              title="Le tue frasi"
              texts={p.mine!.texts!}
              lie={s.lies.mine}
              guess={s.partner}
              guessedBy={`${names.partner} pensava a questa`}
            />
          </>
        ) : p.kind === 'wishes' && s ? (
          <>
            <AnswerBox
              who={names.partner}
              me={false}
              title={`${names.partner} ha scelto, tra i tuoi`}
            >
              <Chosen texts={p.mine!.texts!} chosen={s.partner ?? 0} />
            </AnswerBox>
            <AnswerBox who={names.me} me title="Hai scelto, tra i suoi">
              <Chosen texts={p.partner!.texts!} chosen={s.mine ?? 0} />
            </AnswerBox>
          </>
        ) : (
          <>
            <Text style={[t.hint, { marginTop: 12 }]}>
              {p.kind === 'drawing'
                ? `Il tema: ${portraitTheme(p.rounds[0]!.text, names.partner)}`
                : p.rounds[0]!.text}
            </Text>
            {/* A portrait says who is drawn, and by whose hand. */}
            <AnswerBox
              who={names.partner}
              me={false}
              {...(p.kind === 'drawing' && { title: `Tu, secondo ${names.partner}` })}
            >
              <Part part={p.partner!} by={names.partner} />
            </AnswerBox>
            <AnswerBox
              who={names.me}
              me
              {...(p.kind === 'drawing' && { title: `${names.partner}, secondo te` })}
            >
              <Part part={p.mine!} by={names.me} />
            </AnswerBox>
          </>
        )}
      </FadeIn>
    </GameFrame>
  );
}

// ── Cards, on one phone for two ────────────────────────────────────────────

export function Cards({
  p,
  names,
  notice,
  onClose,
  onAnother,
  starting,
}: OpenProps & { onAnother: () => void; starting: boolean }) {
  const total = p.rounds.length;
  const [card, setCard] = useState(0);
  const memories = p.gameId === 'ricordi';
  if (card >= total)
    return (
      <GameFrame
        label={p.name}
        progress={1}
        onClose={onClose}
        footer={
          <>
            <PrimaryButton label="Fatto" onPress={onClose} />
            <TextButton
              label={starting ? 'Un attimo…' : 'Altre cinque carte'}
              onPress={() => !starting && onAnother()}
              style={{ marginTop: 4 }}
            />
          </>
        }
      >
        {notice}
        <FadeIn ms={400}>
          <Text accessibilityRole="header" style={t.h1}>
            {memories ? 'Quanta strada, voi due' : 'E adesso, solo voi due'}
          </Text>
          <Text style={t.lead}>
            {memories
              ? 'Le carte cambiano ogni giorno: i ricordi non finiscono qui.'
              : 'Potete posare il telefono. La serata continua senza di noi.'}
          </Text>
        </FadeIn>
      </GameFrame>
    );
  const r = p.rounds[card]!;
  return (
    <GameFrame
      label={roundLabel(p, card)}
      progress={(card + 1) / total}
      onClose={onClose}
      footer={
        <>
          <PrimaryButton
            label={card < total - 1 ? 'Prossima carta' : 'Abbiamo finito'}
            onPress={() => setCard(card + 1)}
          />
          {card > 0 ? (
            <TextButton
              label="Torna indietro"
              onPress={() => setCard(card - 1)}
              style={{ marginTop: 4 }}
            />
          ) : null}
        </>
      }
    >
      <FadeIn key={card} ms={300}>
        <View style={st.card}>
          {r.title ? <Text style={[t.over, { textAlign: 'center' }]}>{r.title}</Text> : null}
          <Text accessibilityRole="header" style={[t.question, { textAlign: 'center' }]}>
            {r.text}
          </Text>
          {r.seconds ? <CardTimer seconds={r.seconds} /> : null}
        </View>
        {r.quotes ? (
          <>
            <AnswerBox who={names.me} me>
              <Text style={t.said}>{`«${r.quotes.mine}»`}</Text>
            </AnswerBox>
            <AnswerBox who={names.partner} me={false}>
              <Text style={t.said}>{`«${r.quotes.partner}»`}</Text>
            </AnswerBox>
          </>
        ) : null}
        <Text style={[t.hint, { textAlign: 'center' }]}>
          {r.quotes
            ? 'Lo avete scritto voi. Oggi rispondereste allo stesso modo?'
            : memories
              ? 'Raccontatevela a turno, senza fretta.'
              : 'Non vi va? Si passa alla prossima, senza spiegazioni.'}
        </Text>
      </FadeIn>
    </GameFrame>
  );
}

const st = StyleSheet.create({
  title: { marginTop: 18 },
  met: {
    marginTop: 12,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 18,
    lineHeight: 26,
    color: colors.ink,
  },
  sentence: { marginTop: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tag: { marginTop: 2, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  round: {
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
  },
  roundTitle: {
    marginBottom: 3,
    fontFamily: 'Nunito_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: colors.bordeaux,
  },
  card: {
    minHeight: 260,
    paddingVertical: 28,
    paddingHorizontal: 22,
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
});
