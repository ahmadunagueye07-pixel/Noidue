import * as Crypto from 'expo-crypto';
import { useRef } from 'react';
import { SendMark } from '../lib/invio';

/** The marks of one kind of addition: see `lib/invio.ts`. */
export function useSendMark(): SendMark {
  const mark = useRef<SendMark | null>(null);
  return (mark.current ??= new SendMark(() => Crypto.randomUUID()));
}
