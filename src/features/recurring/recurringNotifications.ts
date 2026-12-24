import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

import type { RecurringPaymentWithDetails } from "@/data/db/types";
import { RECURRING_REMINDER_CHANNEL_ID } from "@/features/categorization/notificationController";
import { configureLocalNotifications } from "@/features/categorization/notifications";
import { computeNextReminderTriggerMs } from "@/features/recurring/recurringService";
import { formatTrimmedCurrency } from "@/utils/formatters";

const RECURRING_NOTIF_PREFIX = "moneyme-recurring-";

function dueWhenLabel(daysBefore: 0 | 1 | 3): string {
  if (daysBefore === 0) {
    return "today";
  }
  if (daysBefore === 1) {
    return "tomorrow";
  }
  return `in ${daysBefore} days`;
}

/**
 * Re-synchronizes local due-date reminder notifications for all active
 * recurring payments. Best-effort and never throws if permissions are denied.
 */
export async function syncRecurringReminders(
  items: readonly RecurringPaymentWithDetails[],
  nowMs: number = Date.now()
): Promise<void> {
  try {
    await configureLocalNotifications();

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (req.identifier.startsWith(RECURRING_NOTIF_PREFIX)) {
        await Notifications.cancelScheduledNotificationAsync(
          req.identifier
        ).catch(() => undefined);
      }
    }

    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) {
      return;
    }

    for (const item of items) {
      if (item.isPaused || item.reminderDaysBefore === null) {
        continue;
      }

      const triggerMs = computeNextReminderTriggerMs(item, nowMs);
      if (triggerMs === null) {
        continue;
      }

      const amountLabel = formatTrimmedCurrency(
        item.amountMinor,
        item.currency
      );
      const title =
        item.direction === "credit"
          ? "MoneyMe · Expected income"
          : "MoneyMe · Payment due";
      const whenText = dueWhenLabel(item.reminderDaysBefore);
      const body =
        item.direction === "credit"
          ? `${item.name} (${amountLabel}) is expected ${whenText}.`
          : `${item.name} (${amountLabel}) is due ${whenText}.`;

      await Notifications.scheduleNotificationAsync({
        identifier: `${RECURRING_NOTIF_PREFIX}${item.id}`,
        content: {
          title,
          body,
          data: { route: "/recurring", recurringId: item.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(triggerMs),
          ...(Platform.OS === "android"
            ? { channelId: RECURRING_REMINDER_CHANNEL_ID }
            : {}),
        },
      }).catch(() => undefined);
    }
  } catch {
    // Reminders are best-effort; in-app countdown badges remain primary.
  }
}
