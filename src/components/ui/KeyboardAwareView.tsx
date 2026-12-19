import { useRef, type ComponentRef, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";

interface KeyboardAwareViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  enabled?: boolean;
}

/**
 * Avoids the Android `KeyboardAvoidingView` bounce glitch when running under
 * `adjustResize`, where `keyboardDidShow` fires before `_onLayout` receives the
 * resized frame and temporarily applies duplicate bottom padding.
 */
export function KeyboardAwareView({
  children,
  style,
  enabled = true,
}: KeyboardAwareViewProps) {
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const { overlap: paddingBottom, onLayout: handleLayout } =
    useAndroidKeyboardOverlap(containerRef, Platform.OS !== "ios" && enabled);

  if (Platform.OS === "ios") {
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

  return (
    <View
      ref={containerRef}
      style={[style, paddingBottom > 0 ? { paddingBottom } : null]}
      onLayout={handleLayout}
    >
      {children}
    </View>
  );
}
