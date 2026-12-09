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

  useEffect(() => {
    bootstrap();
    void configureLocalNotifications();
  }, [bootstrap]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const route = response.notification.request.content.data?.route;
        if (route === "/categories?tab=rules" || route === "/categorize") {
          router.push({ pathname: "/categories", params: { tab: "rules" } });
        }
      }
    );

    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (error) {
      showToast("error", `Share error: ${error}`);
    }
  }, [error, showToast]);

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

    if (outcome.kind === "unmatched") {
      router.push("/transaction-form?mode=fallback");
    }
  }, [hasShareIntent, shareIntent, handleIncomingShare, resetShareIntent]);

  return null;
}
