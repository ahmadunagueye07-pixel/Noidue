// « La frase a metà » : les débuts et les fins, et comment deux moitiés écrites
// sans se voir font une seule phrase. Les textes sont dans content/frasi.it.json :
// on n'y ajoute qu'à la fin, une phrase déjà écrite garde ainsi ses mots.
import frasi from '../../../../content/frasi.it.json';
import { daysBetween } from './day';

export interface Prompt {
  id: string;
  /** « Quando torni a casa, io », then the words of the one who begins. */
  start: string;
  /** « perché tu », then the words of the one who ends. */
  end: string;
}

/** An odd number of them: who begins then changes every single week. */
export const PROMPTS: readonly Prompt[] = frasi.frasi;

/** The same for every couple in a given week, in turn; back again, the roles are swapped. */
export function weekPrompt(week: string): { prompt: Prompt; openerBegins: boolean } {
  const n = Math.floor(daysBetween('2026-01-05', week) / 7); // a Monday
  const turn = Math.floor(n / PROMPTS.length);
  const index = n - turn * PROMPTS.length;
  return { prompt: PROMPTS[index]!, openerBegins: (index + turn) % 2 !== 0 };
}

/** Letters in a half: with its first words it stays a sentence to read at once. */
export const HALF_MAX = 46;

/** A half as it goes into the sentence, without the marks around it; null when it cannot. */
export function cleanHalf(text: string): string | null {
  if (/[\p{Cc}\u2028\u2029]/u.test(text)) return null;
  const half = text
    .replace(/\s+/g, ' ')
    .replace(/^[ .,;:…]+/, '')
    .replace(/[ .,;:!?…–—-]+$/, '');
  return half && half.length <= HALF_MAX ? half : null;
}

export function wholeOf(prompt: Prompt, first: string, second: string): string {
  return `${prompt.start} ${first}, ${prompt.end} ${second}.`;
}
