import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { router, useSegments } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";

import { configureLocalNotifications } from "@/features/categorization/notifications";
import { createShareIntentDeduplicator } from "@/features/share-intake/shareDeduplicator";
import {
  createDeferredFallbackRouter,
  isMainAppReadyForShareRoute,
} from "@/features/share-intake/shareRouting";
import { useTransactionStore } from "@/store/useTransactionStore";

/**
 * Global non-visual listener that initializes the database and local
 * notifications on startup, and routes incoming Android Share Intents into
 * the parser + SQLite pipeline.
 */
export function ShareIntentListener() {
  const { hasShareIntent, shareIntent, resetShareIntent, error } =
    useShareIntentContext();

  const bootstrap = useTransactionStore((s) => s.bootstrap);
  const handleIncomingShare = useTransactionStore((s) => s.handleIncomingShare);
  const showToast = useTransactionStore((s) => s.showToast);
  const onboardingCompleted = useTransactionStore((s) => s.onboardingCompleted);
  const initError = useTransactionStore((s) => s.initError);
  const pendingFallbackCount = useTransactionStore(
    (s) => s.pendingFallbackQueue.length
  );

  const segments = useSegments();
  const firstSegment = segments[0];
  const firstSegmentRef = useRef<string | undefined>(firstSegment);
  firstSegmentRef.current = firstSegment;

  const [deduplicator] = useState(() => createShareIntentDeduplicator());
  const [fallbackRouter] = useState(() => createDeferredFallbackRouter());
  const handledNotificationRef = useRef<string | null>(null);

  const mainAppReady = isMainAppReadyForShareRoute({
    onboardingCompleted,
    initError,
    firstSegment,
  });

  useEffect(() => {
    bootstrap();
    void configureLocalNotifications();
  }, [bootstrap]);

  useEffect(() => {
    const routeFromResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) {
        return;
      }
      const dedupeKey = `${response.notification.request.identifier}:${response.notification.date}`;
      if (handledNotificationRef.current === dedupeKey) {
        return;
      }

      const route = response.notification.request.content.data?.route;
      if (route === "/categories?tab=rules" || route === "/categorize") {
        if (useTransactionStore.getState().onboardingCompleted === false) {
          return;
        }
        router.navigate({ pathname: "/categories", params: { tab: "rules" } });
        handledNotificationRef.current = dedupeKey;
        try {
          Notifications.clearLastNotificationResponse();
        } catch {
          // Ignore if unsupported on platform.
        }
      }
    };

    try {
      routeFromResponse(Notifications.getLastNotificationResponse());
    } catch {
      // Ignore on unsupported environments.
    }

    const sub =
      Notifications.addNotificationResponseReceivedListener(routeFromResponse);

    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (prevState !== "background" && nextState === "background") {
        deduplicator.reset();
      }
      prevState = nextState;
    });
    return () => {
      sub.remove();
    };
  }, [deduplicator]);

  useEffect(() => {
    if (error) {
      showToast("error", `Share error: ${error}`);
      resetShareIntent();
    }
  }, [error, showToast, resetShareIntent]);

  useEffect(() => {
    if (!hasShareIntent) {
      return;
    }

    if (!deduplicator.shouldProcess(shareIntent)) {
      resetShareIntent();
      return;
    }

    const outcome = handleIncomingShare(shareIntent);
    resetShareIntent();

    if (outcome.kind === "unmatched") {
      const state = useTransactionStore.getState();
      const ready = isMainAppReadyForShareRoute({
        onboardingCompleted: state.onboardingCompleted,
        initError: state.initError,
        firstSegment: firstSegmentRef.current,
      });
      if (fallbackRouter.onUnmatchedShare(ready)) {
        router.navigate("/transaction-form?mode=fallback");
      }
    }
  }, [
    hasShareIntent,
    shareIntent,
    deduplicator,
    fallbackRouter,
    handleIncomingShare,
    resetShareIntent,
  ]);

  useEffect(() => {
    if (fallbackRouter.flush(mainAppReady, pendingFallbackCount)) {
      router.navigate("/transaction-form?mode=fallback");
    }
  }, [fallbackRouter, mainAppReady, pendingFallbackCount]);

  return null;
}
