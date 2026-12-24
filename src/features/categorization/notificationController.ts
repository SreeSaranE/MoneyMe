export const CHANNEL_ID = "moneyme-uncategorized";
export const SHARE_RESULT_CHANNEL_ID = "moneyme-share-intake";
export const RECURRING_REMINDER_CHANNEL_ID = "moneyme-recurring-reminders";
export const REMINDER_NOTIFICATION_ID = "moneyme-uncategorized-reminder";

export interface NotificationPlatformAdapter {
  isAndroid: boolean;
  setNotificationHandler: () => void;
  setNotificationChannelAsync: (channelId: string) => Promise<void>;
  getPermissionsAsync: () => Promise<{
    granted: boolean;
    canAskAgain: boolean;
  }>;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  dismissNotificationAsync: (identifier: string) => Promise<void>;
  scheduleNotificationAsync: (input: {
    identifier: string;
    title: string;
    body: string;
    route: string;
    channelId: string;
    data?: Record<string, unknown>;
  }) => Promise<void>;
}

export function buildUncategorizedNotificationBody(
  pendingRecipientCount: number,
  latestRecipientName?: string
): string {
  if (pendingRecipientCount === 1 && latestRecipientName) {
    return `1 recipient needs categorization (${latestRecipientName}). Tap to assign a category.`;
  }
  if (pendingRecipientCount === 1) {
    return "1 recipient needs categorization. Tap to assign a category.";
  }
  return `${pendingRecipientCount} recipients need categorization. Tap to review.`;
}

/**
 * Pure concurrency-safe local notification controller.
 * Keeps channel setup, first-time permission prompts, and schedule/clear races
 * deterministic and Node-testable.
 */
export function createNotificationController(
  adapter: NotificationPlatformAdapter
) {
  let configurePromise: Promise<void> | null = null;
  let permissionRequestPromise: Promise<boolean> | null = null;
  let permissionRequestEpoch = 0;
  let hasAskedPermission = false;
  let notificationGeneration = 0;
  let lastClearGeneration = 0;
  let shareResultSeq = 0;

  function configureLocalNotifications(): Promise<void> {
    if (configurePromise) {
      return configurePromise;
    }

    let failedSynchronously = false;
    let pending: Promise<void> | null = null;
    pending = (async () => {
      try {
        adapter.setNotificationHandler();

        if (adapter.isAndroid) {
          await adapter.setNotificationChannelAsync(CHANNEL_ID);
          await adapter.setNotificationChannelAsync(SHARE_RESULT_CHANNEL_ID);
          await adapter.setNotificationChannelAsync(
            RECURRING_REMINDER_CHANNEL_ID
          );
        }
      } catch {
        failedSynchronously = true;
        if (configurePromise === pending) {
          configurePromise = null;
        }
      }
    })();

    configurePromise = failedSynchronously ? null : pending;
    return pending;
  }

  async function ensureNotificationPermission(): Promise<boolean> {
    try {
      if (permissionRequestPromise) {
        return permissionRequestPromise;
      }

      const epochBeforeCheck = permissionRequestEpoch;
      const current = await adapter.getPermissionsAsync();
      if (current.granted) {
        return true;
      }
      if (permissionRequestPromise) {
        return permissionRequestPromise;
      }
      if (permissionRequestEpoch !== epochBeforeCheck) {
        const refreshed = await adapter.getPermissionsAsync();
        return refreshed.granted;
      }
      if (!current.canAskAgain || hasAskedPermission) {
        return false;
      }
      hasAskedPermission = true;
      let settledSynchronously = false;
      let pending: Promise<boolean> | null = null;
      pending = (async () => {
        try {
          const requested = await adapter.requestPermissionsAsync();
          permissionRequestEpoch += 1;
          return requested.granted;
        } catch {
          hasAskedPermission = false;
          return false;
        } finally {
          settledSynchronously = true;
          if (permissionRequestPromise === pending) {
            permissionRequestPromise = null;
          }
        }
      })();

      permissionRequestPromise = settledSynchronously ? null : pending;
      return pending;
    } catch {
      return false;
    }
  }

  async function clearUncategorizedNotification(): Promise<void> {
    const clearGen = ++notificationGeneration;
    lastClearGeneration = clearGen;
    try {
      await adapter.dismissNotificationAsync(REMINDER_NOTIFICATION_ID);
    } catch {
      // Ignore when no notification is active.
    }
  }

  async function notifyUncategorizedRecipients(
    pendingRecipientCount: number,
    latestRecipientName?: string
  ): Promise<void> {
    if (pendingRecipientCount <= 0) {
      await clearUncategorizedNotification();
      return;
    }

    const generation = ++notificationGeneration;
    await configureLocalNotifications();
    if (generation !== notificationGeneration) {
      return;
    }

    const granted = await ensureNotificationPermission();
    if (!granted || generation !== notificationGeneration) {
      return;
    }

    try {
      await adapter
        .dismissNotificationAsync(REMINDER_NOTIFICATION_ID)
        .catch(() => undefined);
      if (generation !== notificationGeneration) {
        return;
      }

      await adapter.scheduleNotificationAsync({
        identifier: REMINDER_NOTIFICATION_ID,
        title: "MoneyMe · Categorization needed",
        body: buildUncategorizedNotificationBody(
          pendingRecipientCount,
          latestRecipientName
        ),
        route: "/categories?tab=rules",
        channelId: CHANNEL_ID,
      });

      if (
        lastClearGeneration === notificationGeneration &&
        lastClearGeneration > generation
      ) {
        await adapter
          .dismissNotificationAsync(REMINDER_NOTIFICATION_ID)
          .catch(() => undefined);
      }
    } catch {
      // Notifications are best-effort; the in-app badge remains primary.
    }
  }

  async function requestNotificationPermission(): Promise<boolean> {
    await configureLocalNotifications();
    return ensureNotificationPermission();
  }

  /**
   * Headless-safe notification dispatch for background share intake results.
   * Only checks existing notification permission — never prompts in headless mode.
   */
  async function notifyShareIntakeResult(input: {
    title: string;
    body: string;
    route: string;
    data?: Record<string, unknown>;
  }): Promise<boolean> {
    await configureLocalNotifications();

    let granted = false;
    try {
      const current = await adapter.getPermissionsAsync();
      granted = current.granted;
    } catch {
      return false;
    }

    if (!granted) {
      return false;
    }

    shareResultSeq += 1;
    const identifier = `moneyme-share-result-${Date.now()}-${shareResultSeq}`;
    try {
      await adapter.scheduleNotificationAsync({
        identifier,
        title: input.title,
        body: input.body,
        route: input.route,
        data: input.data,
        channelId: SHARE_RESULT_CHANNEL_ID,
      });
      return true;
    } catch {
      return false;
    }
  }

  return {
    configureLocalNotifications,
    requestNotificationPermission,
    notifyUncategorizedRecipients,
    notifyShareIntakeResult,
    clearUncategorizedNotification,
  };
}
