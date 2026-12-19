import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { router, useSegments } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";

import {
  configureLocalNotifications,
  requestNotificationPermission,
} from "@/features/categorization/notifications";
import { createShareIntentDeduplicator } from "@/features/share-intake/shareDeduplicator";
import {
  createDeferredFallbackRouter,
  createDeferredNotificationRouter,
  isMainAppReadyForShareRoute,
  resolveSupportedNotificationRoute,
  type PendingNotificationRoute,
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
  const [notificationRouter] = useState(() =>
    createDeferredNotificationRouter()
  );

  const mainAppReady = isMainAppReadyForShareRoute({
    onboardingCompleted,
    initError,
    firstSegment,
  });
  const mainAppReadyRef = useRef(mainAppReady);
  mainAppReadyRef.current = mainAppReady;

  const dispatchNotificationRoute = useCallback(
    (target: PendingNotificationRoute) => {
      if (target.pathname === "/transaction-form" && target.fallback) {
        const state = useTransactionStore.getState();
        if (state.pendingFallbackQueue.length === 0) {
          state.enqueuePendingFallback(target.fallback);
        }
      }

      if (target.params) {
        router.navigate({ pathname: target.pathname, params: target.params });
      } else {
        router.navigate(target.pathname);
      }

      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Ignore if unsupported on platform.
      }
    },
    []
  );

  useEffect(() => {
    bootstrap();
    void configureLocalNotifications();
  }, [bootstrap]);

  const hasRequestedNotifPermissionRef = useRef(false);
  useEffect(() => {
    if (!mainAppReady || hasRequestedNotifPermissionRef.current) {
      return;
    }
    hasRequestedNotifPermissionRef.current = true;
    void requestNotificationPermission();
  }, [mainAppReady]);

  useEffect(() => {
    const routeFromResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) {
        return;
      }
      const dedupeKey = `${response.notification.request.identifier}:${response.notification.date}`;
      const rawData = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const route = resolveSupportedNotificationRoute(
        rawData?.route,
        dedupeKey,
        rawData
      );
      const immediate = notificationRouter.onNotificationResponse(
        route,
        mainAppReadyRef.current
      );
      if (immediate) {
        dispatchNotificationRoute(immediate);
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
  }, [dispatchNotificationRoute, notificationRouter]);

  useEffect(() => {
    const flushed = notificationRouter.flush(mainAppReady);
    if (flushed) {
      dispatchNotificationRoute(flushed);
    }
  }, [dispatchNotificationRoute, mainAppReady, notificationRouter]);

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
