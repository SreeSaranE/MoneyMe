import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";

import { configureLocalNotifications } from "@/features/categorization/notifications";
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

  const lastProcessedRef = useRef<string>("");
  const handledNotificationRef = useRef<string | null>(null);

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
    if (error) {
      showToast("error", `Share error: ${error}`);
      resetShareIntent();
    }
  }, [error, showToast, resetShareIntent]);

  useEffect(() => {
    if (!hasShareIntent) {
      lastProcessedRef.current = "";
      return;
    }

    const signature = JSON.stringify(shareIntent);
    if (signature === lastProcessedRef.current) {
      return;
    }
    lastProcessedRef.current = signature;

    const outcome = handleIncomingShare(shareIntent);
    resetShareIntent();

    if (
      outcome.kind === "unmatched" &&
      useTransactionStore.getState().onboardingCompleted !== false
    ) {
      router.navigate("/transaction-form?mode=fallback");
    }
  }, [hasShareIntent, shareIntent, handleIncomingShare, resetShareIntent]);

  return null;
}
