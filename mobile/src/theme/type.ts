// L'échelle de texte de Noidue, la seule : un écran choisit un nom, jamais une
// taille. Cormorant Garamond pour les titres et ce que le couple écrit, Nunito
// pour tout le reste. Sans couleur : elle dépend du fond, chaque style la dit.
// Les règles (rien sous 13, chiffres alignés…) sont dans type.test.ts.
import type { TextStyle } from 'react-native';

export const font = {
  title: 'CormorantGaramond_600SemiBold',
  said: 'CormorantGaramond_600SemiBold_Italic',
  initial: 'CormorantGaramond_700Bold',
  text: 'Nunito_400Regular',
  strong: 'Nunito_700Bold',
  bold: 'Nunito_800ExtraBold',
} as const;

// Cormorant writes old figures by default: « 1 » reads as an « I », « 0 » as an « o ».
const TITLE = { fontFamily: font.title, fontVariant: ['lining-nums'] } satisfies TextStyle;
const SAID = { fontFamily: font.said, fontVariant: ['lining-nums'] } satisfies TextStyle;

export const type = {
  // ── Titles ──
  /** The name of the app, an invitation. */
  display: { ...TITLE, fontSize: 40, lineHeight: 44 },
  /** A moment: a welcome, two answers that open. */
  hero: { ...TITLE, fontSize: 34, lineHeight: 38 },
  /** The title of a page, the same everywhere. */
  page: { ...TITLE, fontSize: 32, lineHeight: 36 },
  /** A section, a sheet. */
  title: { ...TITLE, fontSize: 27, lineHeight: 31 },
  /** The title of a card. */
  card: { ...TITLE, fontSize: 23, lineHeight: 27 },
  /** A price, a count, a key of the lock. */
  figure: { ...TITLE, fontSize: 30, lineHeight: 34 },
  /** The invitation code. */
  code: { ...TITLE, fontSize: 38, lineHeight: 46, letterSpacing: 2 },
  timer: { ...TITLE, fontSize: 64, lineHeight: 72 },

  // ── What the couple says ──
  /** The sentence written by two. */
  verse: { ...SAID, fontSize: 30, lineHeight: 37 },
  quoteBig: { ...SAID, fontSize: 24, lineHeight: 31 },
  /** An answer, a caption. */
  quote: { ...SAID, fontSize: 21, lineHeight: 28 },

  // ── Interface ──
  /** The first words of a page. */
  lead: { fontFamily: font.text, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: font.text, fontSize: 16, lineHeight: 23 },
  /** The title of a row. */
  bodyBold: { fontFamily: font.bold, fontSize: 16, lineHeight: 22 },
  text: { fontFamily: font.text, fontSize: 15, lineHeight: 21 },
  textStrong: { fontFamily: font.strong, fontSize: 15, lineHeight: 21 },
  /** A name, a link. */
  textBold: { fontFamily: font.bold, fontSize: 15, lineHeight: 21 },
  /** A date, a count: never a whole sentence to read. */
  small: { fontFamily: font.text, fontSize: 14, lineHeight: 19 },
  smallStrong: { fontFamily: font.strong, fontSize: 14, lineHeight: 19 },
  /** What announces a block, a tab. */
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 17 },
  meta: { fontFamily: font.strong, fontSize: 13, lineHeight: 17 },

  // ── To touch, to write in ──
  button: { fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  /** One line to write on: without a line height, or iOS sets the words low. */
  input: { fontFamily: font.text, fontSize: 16 },
} satisfies Record<string, TextStyle>;

/** Tonight's question, from the shortest to the longest (`questionSize`, lib/settimana.ts). */
export const questionSteps = [
  { fontSize: 30, lineHeight: 36 },
  { fontSize: 27, lineHeight: 33 },
  { fontSize: 24, lineHeight: 29 },
  { fontSize: 22, lineHeight: 27 },
] as const;

/** The letter in a round, until there is a photo: half of it. */
export const initial = (size: number) =>
  ({ fontFamily: font.initial, fontSize: Math.round(size * 0.54) }) satisfies TextStyle;
