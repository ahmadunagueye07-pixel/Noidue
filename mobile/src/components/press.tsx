// Un appui se voit : ce qu'on touche cède à peine, le temps du doigt. Quand le
// téléphone demande moins de mouvement, seule la teinte change.
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReducedMotion } from './motion';

const Touch = Animated.createAnimatedComponent(Pressable);
const GIVES = 0.97;

export function Press({
  style,
  disabled,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const still = useReducedMotion();
  const down = useRef(new Animated.Value(0)).current;
  const go = (toValue: 0 | 1) =>
    Animated.timing(down, {
      toValue,
      duration: still ? 0 : toValue ? 90 : 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  // Turned off under the finger (« Un attimo… »): it comes back all the same.
  useEffect(() => {
    if (disabled) down.setValue(0);
  }, [disabled, down]);
  return (
    <Touch
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        go(1);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        go(0);
        onPressOut?.(e);
      }}
      style={[
        style,
        {
          opacity: down.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }),
          transform: [
            {
              scale: down.interpolate({ inputRange: [0, 1], outputRange: [1, still ? 1 : GIVES] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Touch>
  );
}
