// « On écrit » : le champ a le curseur et le clavier est levé. La page peut alors
// se réduire à la question, à la réponse et à son bouton.
import { useCallback, useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** The web preview has no keyboard of its own to follow. */
const WEB = Platform.OS === 'web';

/**
 * `active`: the field is on the page. On Android the back gesture closes the
 * keyboard and leaves the cursor in the field: both are needed to be writing.
 */
export function useTyping(active: boolean) {
  const [focused, setFocused] = useState(false);
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shows = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setUp(true),
    );
    const hides = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      shows.remove();
      hides.remove();
    };
  }, []);
  // The field left with the cursor in it: it says nothing on its way out.
  useEffect(() => {
    if (!active) setFocused(false);
  }, [active]);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  return { focused, typing: active && focused && (up || WEB), onFocus, onBlur };
}
