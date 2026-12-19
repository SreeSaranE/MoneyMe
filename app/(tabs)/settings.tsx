import { useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getFloatingNavBottomPadding } from "@/components/BottomNav";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";
import {
  ChevronIcon,
  PillButton,
  SectionLabel,
  SurfaceCard,
} from "@/components/ui";
import {
  pickBackupJsonFile,
  type PickedBackupFile,
} from "@/features/backup/backupFiles";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

interface SettingsRowProps {
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

function SettingsRow({
  title,
  subtitle,
  value,
  onPress,
  right,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: SettingsRowProps) {
  const { colors, radii, typography } = useTheme();

  const content = (
    <View
      style={[
        styles.rowInner,
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
        showTopDivider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        },
      ]}
    >
      <View style={styles.rowText}>
        <Text style={[typography.rowTitle, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.rowSub, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.rowRight}>
        {value ? (
          <Text
            style={[styles.rowValue, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {value}
          </Text>
        ) : null}
        {right}
        {onPress && !right ? (
          <ChevronIcon
            size={13}
            color={colors.textTertiary}
            direction="right"
          />
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        style={({ pressed }) => [
          {
            borderRadius: radii.sm,
            opacity: pressed ? 0.68 : 1,
          },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

export default function SettingsScreen() {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  const transactionCount = useTransactionStore((s) => s.transactions.length);
  const categoryCount = useTransactionStore((s) => s.categories.length);
  const learnedRuleCount = useTransactionStore(
    (s) => s.learnedRecipients.length
  );
  const accountCount = useTransactionStore((s) => s.accounts.length);
  const userName = useTransactionStore((s) => s.userName);
  const hideBalanceOnStartup = useTransactionStore(
    (s) => s.hideBalanceOnStartup
  );
  const setHideBalanceOnStartup = useTransactionStore(
    (s) => s.setHideBalanceOnStartup
  );
  const reopenOnboarding = useTransactionStore((s) => s.reopenOnboarding);
  const exportBackup = useTransactionStore((s) => s.exportBackup);
  const restoreBackup = useTransactionStore((s) => s.restoreBackup);
  const showToast = useTransactionStore((s) => s.showToast);

  type BusyOperation = "export" | "pick" | "restore" | "confirm-replace" | null;
  const [busyOp, setBusyOp] = useState<BusyOperation>(null);
  const [pendingRestore, setPendingRestore] = useState<PickedBackupFile | null>(
    null
  );

  const isBusyRef = useRef(false);
  const isBusy = busyOp !== null;

  const handleExport = async () => {
    if (isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("export");
    try {
      await exportBackup();
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handlePickRestoreFile = async () => {
    if (isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("pick");
    try {
      const picked = await pickBackupJsonFile();
      if (picked) {
        setPendingRestore(picked);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast("error", message);
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handleRestoreMerge = () => {
    if (!pendingRestore || isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("restore");
    try {
      const res = restoreBackup(pendingRestore.backup, "merge");
      if (res) {
        setPendingRestore(null);
      }
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handleRestoreReplace = () => {
    if (!pendingRestore || isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("confirm-replace");
    const backupToRestore = pendingRestore.backup;
    let resolved = false;
    const release = () => {
      if (resolved) {
        return;
      }
      resolved = true;
      isBusyRef.current = false;
      setBusyOp(null);
    };

    Alert.alert(
      "Replace all local data?",
      "This will permanently delete your current local transactions, categories, and learned rules before restoring the backup file.",
      [
        { text: "Cancel", style: "cancel", onPress: release },
        {
          text: "Replace All",
          style: "destructive",
          onPress: () => {
            if (resolved) {
              return;
            }
            resolved = true;
            setBusyOp("restore");
            try {
              const res = restoreBackup(backupToRestore, "replace");
              if (res) {
                setPendingRestore(null);
              }
            } finally {
              isBusyRef.current = false;
              setBusyOp(null);
            }
          },
        },
      ],
      { cancelable: true, onDismiss: release }
    );
  };

  return (
    <View
      style={[
        styles.safeArea,
        { backgroundColor: colors.bg, paddingTop: headerHeight },
      ]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: Math.max(
              spacing.screenBottom,
              getFloatingNavBottomPadding(insets.bottom)
            ),
          },
        ]}
      >
        <SectionLabel tight>Preferences</SectionLabel>
        <SurfaceCard>
          <SettingsRow
            title="Accounts"
            value={`${accountCount} active`}
            onPress={() => router.push("/manage-accounts")}
            isFirst
          />
          <SettingsRow
            title="Categories & Rules"
            value={`${categoryCount} · ${learnedRuleCount} rules`}
            onPress={() => router.push("/categories")}
            showTopDivider
          />
          <SettingsRow
            title="Hide Balance on Startup"
            subtitle="Mask amounts each time you open the app"
            showTopDivider
            right={
              <Switch
                value={hideBalanceOnStartup}
                onValueChange={setHideBalanceOnStartup}
                accessibilityLabel="Hide balance on startup"
                trackColor={{
                  false: colors.separator,
                  true: colors.accent,
                }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <SettingsRow
            title="Profile & Setup"
            subtitle="Name & onboarding wizard"
            value={userName || "Not set"}
            onPress={reopenOnboarding}
            showTopDivider
            isLast
          />
        </SurfaceCard>

        <SectionLabel>Backup &amp; Restore</SectionLabel>
        <SurfaceCard style={styles.backupCard}>
          <Text style={[styles.backupDesc, { color: colors.textSecondary }]}>
            Export or restore an offline JSON snapshot with duplicate
            protection.
          </Text>

          <View style={styles.backupActionRow}>
            <PillButton
              label={busyOp === "export" ? "Exporting..." : "Export JSON"}
              variant="primary"
              size="md"
              style={styles.backupActionBtn}
              disabled={isBusy}
              onPress={handleExport}
            />
            <PillButton
              label="Import JSON"
              variant="outline"
              size="md"
              style={styles.backupActionBtn}
              disabled={isBusy}
              onPress={handlePickRestoreFile}
            />
          </View>

          {pendingRestore ? (
            <SurfaceCard soft style={styles.previewBox}>
              <Text style={[styles.previewTitle, { color: colors.text }]}>
                Ready to restore: {pendingRestore.fileName}
              </Text>
              <Text
                style={[styles.previewMeta, { color: colors.textSecondary }]}
              >
                Exported: {pendingRestore.backup.exportedAt}
                {"\n"}
                {pendingRestore.backup.data.transactions.length} transactions ·{" "}
                {pendingRestore.backup.data.recipients.length} recipients ·{" "}
                {pendingRestore.backup.data.categories.length} categories
              </Text>

              <PillButton
                label="Merge (Skip Duplicates)"
                variant="primary"
                size="md"
                fullWidth
                disabled={isBusy}
                onPress={handleRestoreMerge}
              />

              <PillButton
                label="Replace All Local Data"
                variant="danger"
                size="md"
                fullWidth
                disabled={isBusy}
                onPress={handleRestoreReplace}
              />

              <PillButton
                label="Cancel"
                variant="ghost"
                size="sm"
                fullWidth
                disabled={isBusy}
                onPress={() => setPendingRestore(null)}
              />
            </SurfaceCard>
          ) : null}
        </SurfaceCard>

        <SectionLabel>Local Storage</SectionLabel>
        <SurfaceCard style={styles.statsCard}>
          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {transactionCount}
              </Text>
              <Text
                style={[styles.statLabel, { color: colors.textSecondary }]}
              >
                Transactions
              </Text>
            </View>
            <View
              style={[
                styles.statDivider,
                { backgroundColor: colors.separator },
              ]}
            />
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {categoryCount}
              </Text>
              <Text
                style={[styles.statLabel, { color: colors.textSecondary }]}
              >
                Categories
              </Text>
            </View>
            <View
              style={[
                styles.statDivider,
                { backgroundColor: colors.separator },
              ]}
            />
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {learnedRuleCount}
              </Text>
              <Text
                style={[styles.statLabel, { color: colors.textSecondary }]}
              >
                Rules
              </Text>
            </View>
          </View>
        </SurfaceCard>

        <SectionLabel>Diagnostics</SectionLabel>
        <SurfaceCard>
          <SettingsRow
            title="Share Payload Probe"
            subtitle="Inspect Android share intent metadata"
            onPress={() => router.push("/probe")}
            isFirst
            isLast
          />
        </SurfaceCard>

        <Text style={[styles.footerText, { color: colors.textTertiary }]}>
          MoneyMe v{appVersion} · 100% Offline SQLite
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 4,
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    minHeight: 46,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  rowValue: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13.5,
    lineHeight: 18,
    maxWidth: 140,
  },
  backupCard: {
    gap: 12,
  },
  backupDesc: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
  },
  backupActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  backupActionBtn: {
    flex: 1,
    height: 44,
  },
  previewBox: {
    marginTop: 2,
    marginBottom: 0,
    gap: 10,
  },
  previewTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  previewMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  statsCard: {
    paddingVertical: 14,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  statCol: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
  },
  statValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  footerText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 12,
  },
});
