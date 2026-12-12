import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

const CHANNEL_ID = "moneyme-uncategorized";
const REMINDER_NOTIFICATION_ID = "moneyme-uncategorized-reminder";

let configurePromise: Promise<void> | null = null;
let hasAskedPermission = false;
let notificationGeneration = 0;

export function configureLocalNotifications(): Promise<void> {
  if (configurePromise) {
    return configurePromise;
  }

  configurePromise = (async () => {
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: "Uncategorized Recipients",
          importance: Notifications.AndroidImportance.DEFAULT,
          enableVibrate: false,
          showBadge: true,
        });
      }
    } catch {
      configurePromise = null;
    }
  })();

  return configurePromise;
}

async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return true;
    }
    if (!current.canAskAgain || hasAskedPermission) {
      return false;
    }
    hasAskedPermission = true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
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
 * Schedules a single deduplicated local notification when one or more
 * recipients need categorization. Fails silently if permissions are denied.
 */
export async function notifyUncategorizedRecipients(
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
    await Notifications.dismissNotificationAsync(REMINDER_NOTIFICATION_ID).catch(
      () => undefined
    );
    if (generation !== notificationGeneration) {
      return;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_NOTIFICATION_ID,
      content: {
        title: "MoneyMe · Categorization needed",
        body: buildUncategorizedNotificationBody(
          pendingRecipientCount,
          latestRecipientName
        ),
        data: { route: "/categories?tab=rules" },
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
    });
  } catch {
    // Notifications are best-effort; the in-app badge remains primary.
  }
}

export async function clearUncategorizedNotification(): Promise<void> {
  notificationGeneration += 1;
  try {
    await Notifications.dismissNotificationAsync(REMINDER_NOTIFICATION_ID);
  } catch {
    // Ignore when no notification is active.
  }
}
