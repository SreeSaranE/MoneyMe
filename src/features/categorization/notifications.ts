import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

import {
  createNotificationController,
  RECURRING_REMINDER_CHANNEL_ID,
  SHARE_RESULT_CHANNEL_ID,
} from "./notificationController";

const controller = createNotificationController({
  isAndroid: Platform.OS === "android",
  setNotificationHandler() {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  },
  async setNotificationChannelAsync(channelId) {
    if (channelId === SHARE_RESULT_CHANNEL_ID) {
      await Notifications.setNotificationChannelAsync(channelId, {
        name: "Share Intake Updates",
        importance: Notifications.AndroidImportance.HIGH,
        enableVibrate: true,
        showBadge: true,
      });
      return;
    }
    if (channelId === RECURRING_REMINDER_CHANNEL_ID) {
      await Notifications.setNotificationChannelAsync(channelId, {
        name: "Recurring Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
        enableVibrate: false,
        showBadge: true,
      });
      return;
    }
    await Notifications.setNotificationChannelAsync(channelId, {
      name: "Uncategorized Recipients",
      importance: Notifications.AndroidImportance.DEFAULT,
      enableVibrate: false,
      showBadge: true,
    });
  },
  async getPermissionsAsync() {
    const current = await Notifications.getPermissionsAsync();
    return {
      granted: current.granted,
      canAskAgain: current.canAskAgain,
    };
  },
  async requestPermissionsAsync() {
    const requested = await Notifications.requestPermissionsAsync();
    return { granted: requested.granted };
  },
  async dismissNotificationAsync(identifier) {
    await Notifications.dismissNotificationAsync(identifier);
  },
  async scheduleNotificationAsync(input) {
    await Notifications.scheduleNotificationAsync({
      identifier: input.identifier,
      content: {
        title: input.title,
        body: input.body,
        data: { ...(input.data ?? {}), route: input.route },
      },
      trigger:
        Platform.OS === "android" ? { channelId: input.channelId } : null,
    });
  },
});

export function configureLocalNotifications(): Promise<void> {
  return controller.configureLocalNotifications();
}

export function requestNotificationPermission(): Promise<boolean> {
  return controller.requestNotificationPermission();
}

export function notifyShareIntakeResult(input: {
  title: string;
  body: string;
  route: string;
  data?: Record<string, unknown>;
}): Promise<boolean> {
  return controller.notifyShareIntakeResult(input);
}

/**
 * Schedules a single deduplicated local notification when one or more
 * recipients need categorization. Fails silently if permissions are denied.
 */
export function notifyUncategorizedRecipients(
  pendingRecipientCount: number,
  latestRecipientName?: string
): Promise<void> {
  return controller.notifyUncategorizedRecipients(
    pendingRecipientCount,
    latestRecipientName
  );
}

export function clearUncategorizedNotification(): Promise<void> {
  return controller.clearUncategorizedNotification();
}
