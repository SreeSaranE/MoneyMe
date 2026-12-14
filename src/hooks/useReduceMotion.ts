import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

type ReduceMotionListener = (enabled: boolean) => void;

let currentReduceMotion = false;
let hasFetchedInitial = false;
const listeners = new Set<ReduceMotionListener>();
let nativeSubscription: { remove: () => void } | null = null;

function notifyAll(enabled: boolean) {
  currentReduceMotion = enabled;
  for (const listener of listeners) {
    listener(enabled);
  }
}

function ensureSubscribed() {
  if (!hasFetchedInitial) {
    hasFetchedInitial = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (enabled !== currentReduceMotion) {
          notifyAll(enabled);
        }
      })
      .catch(() => {});
  }

  if (!nativeSubscription) {
    nativeSubscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        notifyAll(enabled);
      }
    );
  }
}

/**
 * Shares a single AccessibilityInfo reduce-motion subscription across components.
 */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(currentReduceMotion);

  useEffect(() => {
    const listener: ReduceMotionListener = (enabled) => setReduceMotion(enabled);
    listeners.add(listener);
    ensureSubscribed();

    setReduceMotion((prev) =>
      prev === currentReduceMotion ? prev : currentReduceMotion
    );

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && nativeSubscription) {
        nativeSubscription.remove();
        nativeSubscription = null;
        hasFetchedInitial = false;
      }
    };
  }, []);

  return reduceMotion;
}
