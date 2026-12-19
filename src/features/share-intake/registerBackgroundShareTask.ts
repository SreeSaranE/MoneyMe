import { AppRegistry } from "react-native";

import { notifyShareIntakeResult } from "@/features/categorization/notifications";
import { BACKGROUND_SHARE_TASK_NAME } from "@/features/share-intake/backgroundSharePayload";
import { createBackgroundShareRunner } from "@/features/share-intake/backgroundShareRunner";
import { useTransactionStore } from "@/store/useTransactionStore";

export const runBackgroundShareTask = createBackgroundShareRunner({
  handleIncomingShareDetailed: (shareIntent, options) =>
    useTransactionStore.getState().handleIncomingShareDetailed(shareIntent, options),
  notifyShareIntakeResult,
});

AppRegistry.registerHeadlessTask(
  BACKGROUND_SHARE_TASK_NAME,
  () => runBackgroundShareTask
);
