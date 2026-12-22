import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

interface KeyboardAwareViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  enabled?: boolean;
}

/**
 * Wraps screens/forms with `react-native-keyboard-controller`'s native
 * `KeyboardAvoidingView` for smooth 1:1 IME tracking on Android and iOS.
 */
export function KeyboardAwareView({
  children,
  style,
  enabled = true,
}: KeyboardAwareViewProps) {
  return (
    <KeyboardAvoidingView
      style={style}
      behavior="padding"
      enabled={enabled}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
