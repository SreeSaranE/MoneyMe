import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { computeKeyboardOverlap } from "@/utils/keyboardAvoidance";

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
  const keyboardScreenYRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const [paddingBottom, setPaddingBottom] = useState(0);

  const cancelScheduledMeasure = useCallback(() => {
    if (raf1Ref.current !== null) {
      cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
  }, []);

  const measureAndSyncOverlap = useCallback(() => {
    if (!enabledRef.current || keyboardScreenYRef.current === null) {
      setPaddingBottom((prev) => (prev === 0 ? prev : 0));
      return;
    }

    const expectedScreenY = keyboardScreenYRef.current;
    containerRef.current?.measureInWindow((_x, y, _width, height) => {
      if (
        !enabledRef.current ||
        keyboardScreenYRef.current !== expectedScreenY
      ) {
        return;
      }
      if (!Number.isFinite(y) || !Number.isFinite(height) || height <= 0) {
        return;
      }
      const next = computeKeyboardOverlap(y + height, expectedScreenY);
      setPaddingBottom((prev) => (prev === next ? prev : next));
    });
  }, []);

  const scheduleMeasure = useCallback(() => {
    cancelScheduledMeasure();
    raf1Ref.current = requestAnimationFrame(() => {
      raf1Ref.current = null;
      raf2Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = null;
        measureAndSyncOverlap();
      });
    });
  }, [cancelScheduledMeasure, measureAndSyncOverlap]);

  useEffect(() => {
    if (Platform.OS === "ios") {
      return;
    }

    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      keyboardScreenYRef.current = e.endCoordinates.screenY;
      scheduleMeasure();
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      keyboardScreenYRef.current = null;
      cancelScheduledMeasure();
      setPaddingBottom((prev) => (prev === 0 ? prev : 0));
    });

    return () => {
      cancelScheduledMeasure();
      showSub.remove();
      hideSub.remove();
    };
  }, [cancelScheduledMeasure, scheduleMeasure]);

  useEffect(() => {
    if (Platform.OS === "ios") {
      return;
    }
    if (!enabled) {
      cancelScheduledMeasure();
      setPaddingBottom((prev) => (prev === 0 ? prev : 0));
      return;
    }
    if (keyboardScreenYRef.current !== null) {
      scheduleMeasure();
    }
  }, [enabled, cancelScheduledMeasure, scheduleMeasure]);

  const handleLayout = useCallback(() => {
    if (
      Platform.OS !== "ios" &&
      enabledRef.current &&
      keyboardScreenYRef.current !== null
    ) {
      measureAndSyncOverlap();
    }
  }, [measureAndSyncOverlap]);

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
