import type { ShareIntent } from "expo-share-intent";

import {
  buildBackgroundShareNotification,
  parseNativeBackgroundSharePayload,
} from "@/features/share-intake/backgroundSharePayload";
import {
  createShareIntentDeduplicator,
  type ShareIntentDeduplicator,
} from "@/features/share-intake/shareDeduplicator";
import type {
  HandleIncomingShareOptions,
  IncomingShareBatchResult,
} from "@/store/transactionStoreCore";

export interface BackgroundShareRunnerDeps {
  handleIncomingShareDetailed: (
    shareIntent: ShareIntent,
    options?: HandleIncomingShareOptions
  ) => IncomingShareBatchResult;
  notifyShareIntakeResult: (input: {
    title: string;
    body: string;
    route: string;
    data?: Record<string, unknown>;
  }) => Promise<boolean>;
  deduplicator?: ShareIntentDeduplicator;
}

/**
 * Creates the pure, Node-testable async handler invoked by Android's
 * HeadlessJsTaskService when the user shares a receipt from Google Pay.
 */
export function createBackgroundShareRunner(
  deps: BackgroundShareRunnerDeps
): (rawTaskData: unknown) => Promise<void> {
  const deduplicator = deps.deduplicator ?? createShareIntentDeduplicator();

  const safeNotify = async (input: {
    title: string;
    body: string;
    route: string;
    data?: Record<string, unknown>;
  }): Promise<void> => {
    try {
      await deps.notifyShareIntakeResult(input);
    } catch {
      // Notifications are best-effort; never fail the headless task uncaught.
    }
  };

  return async (rawTaskData: unknown): Promise<void> => {
    const parsed = parseNativeBackgroundSharePayload(rawTaskData);
    if (!parsed.ok) {
      const notif = buildBackgroundShareNotification({
        outcomes: [],
        errorMessage: parsed.error,
      });
      await safeNotify({
        title: notif.title,
        body: notif.body,
        route: notif.route,
        data: notif.fallback ? { fallback: notif.fallback } : undefined,
      });
      return;
    }

    if (!deduplicator.shouldProcess(parsed.shareIntent)) {
      return;
    }

    const result = deps.handleIncomingShareDetailed(parsed.shareIntent, {
      suppressUncategorizedReminder: true,
    });
    const notif = buildBackgroundShareNotification({
      outcomes: result.outcomes,
      errorMessage: result.errorMessage,
    });

    await safeNotify({
      title: notif.title,
      body: notif.body,
      route: notif.route,
      data: notif.fallback ? { fallback: notif.fallback } : undefined,
    });
  };
}
