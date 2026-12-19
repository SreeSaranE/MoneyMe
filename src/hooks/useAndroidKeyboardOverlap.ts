import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { Keyboard, Platform, View } from "react-native";

import { computeKeyboardOverlap } from "@/utils/keyboardAvoidance";

/**
 * Tracks live keyboard visibility and the vertical overlap (in DIPs) between a
 * target container's bottom edge and the visible software keyboard.
 *
 * On Android, defers `measureInWindow` with a double-`requestAnimationFrame`
 * so `adjustResize` finishes before computing overlap, preventing transient
 * double-padding bounces.
 */
export function useAndroidKeyboardOverlap(
  targetRef: RefObject<ComponentRef<typeof View> | null>,
  enabled: boolean = true
): {
  overlap: number;
  keyboardVisible: boolean;
  onLayout: () => void;
} {
  const keyboardScreenYRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const [overlap, setOverlap] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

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
      setOverlap((prev) => (prev === 0 ? prev : 0));
      return;
    }

    const expectedScreenY = keyboardScreenYRef.current;
    targetRef.current?.measureInWindow((_x, y, _width, height) => {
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
      setOverlap((prev) => (prev === next ? prev : next));
    });
  }, [targetRef]);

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
      if (!enabled) {
        setKeyboardVisible(false);
        setOverlap(0);
        return;
      }
      const showSub = Keyboard.addListener("keyboardWillShow", (e) => {
        setKeyboardVisible(true);
        const h = Math.round(e.endCoordinates.height);
        setOverlap(Number.isFinite(h) && h > 0 ? h : 0);
      });
      const hideSub = Keyboard.addListener("keyboardWillHide", () => {
        setKeyboardVisible(false);
        setOverlap(0);
      });
      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }

    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      keyboardScreenYRef.current = e.endCoordinates.screenY;
      if (enabledRef.current) {
        setKeyboardVisible(true);
        scheduleMeasure();
      }
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      keyboardScreenYRef.current = null;
      cancelScheduledMeasure();
      setKeyboardVisible(false);
      setOverlap((prev) => (prev === 0 ? prev : 0));
    });

    return () => {
      cancelScheduledMeasure();
      showSub.remove();
      hideSub.remove();
    };
  }, [enabled, cancelScheduledMeasure, scheduleMeasure]);

  useEffect(() => {
    if (Platform.OS === "ios") {
      return;
    }
    if (!enabled) {
      cancelScheduledMeasure();
      setKeyboardVisible(false);
      setOverlap((prev) => (prev === 0 ? prev : 0));
      return;
    }
    if (keyboardScreenYRef.current !== null) {
      setKeyboardVisible(true);
      scheduleMeasure();
    }
  }, [enabled, cancelScheduledMeasure, scheduleMeasure]);

  const onLayout = useCallback(() => {
    if (
      Platform.OS !== "ios" &&
      enabledRef.current &&
      keyboardScreenYRef.current !== null
    ) {
      measureAndSyncOverlap();
    }
  }, [measureAndSyncOverlap]);

  return { overlap, keyboardVisible, onLayout };
}
