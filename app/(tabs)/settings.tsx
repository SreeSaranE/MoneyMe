import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ChevronIcon,
  KeyValueRow,
  PillButton,
  SectionLabel,
  SegmentedControl,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import {
  pickBackupJsonFile,
  type PickedBackupFile,
} from "@/features/backup/backupFiles";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

export default function SettingsScreen() {
  const { colors, spacing, typography } = useTheme();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
  const themeMode = useTransactionStore((s) => s.themeMode);
  const setThemeMode = useTransactionStore((s) => s.setThemeMode);
  const exportBackup = useTransactionStore((s) => s.exportBackup);
  const restoreBackup = useTransactionStore((s) => s.restoreBackup);
  const showToast = useTransactionStore((s) => s.showToast);

  const [isExporting, setIsExporting] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PickedBackupFile | null>(
    null
  );

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportBackup();
    } finally {
      setIsExporting(false);
    }
  };

  const handlePickRestoreFile = async () => {
    try {
      const picked = await pickBackupJsonFile();
      if (picked) {
        setPendingRestore(picked);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast("error", message);
    }
  };

  const handleRestoreMerge = () => {
    if (!pendingRestore) {
      return;
    }
    const res = restoreBackup(pendingRestore.backup, "merge");
    if (res) {
      setPendingRestore(null);
    }
  };

  const handleRestoreReplace = () => {
    if (!pendingRestore) {
      return;
    }
    Alert.alert(
      "Replace all local data?",
      "This will permanently delete your current local transactions, categories, and learned rules before restoring the backup file.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Replace All",
          style: "destructive",
          onPress: () => {
            const res = restoreBackup(pendingRestore.backup, "replace");
            if (res) {
              setPendingRestore(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top"]}
    >
      <TopBar
        variant="title"
        title="Settings"
        right={
          <Text style={[styles.versionText, { color: colors.textTertiary }]}>
            v{appVersion}
          </Text>
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: spacing.screenBottom,
          },
        ]}
      >
        <SectionLabel tight>Appearance</SectionLabel>
        <SurfaceCard style={styles.appearanceCard}>
          <SegmentedControl
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            value={themeMode}
            onChange={setThemeMode}
          />
        </SurfaceCard>

        <SectionLabel>Local Storage</SectionLabel>
        <SurfaceCard>
          <KeyValueRow
            label="Engine"
            value="SQLite (WAL) · Offline"
            isFirst
          />
          <KeyValueRow
            label="Transactions"
            value={`${transactions.length} ${
              transactions.length === 1 ? "entry" : "entries"
            }`}
            showTopDivider
          />
          <KeyValueRow
            label="Learned Rules"
            value={`${learnedRecipients.length} ${
              learnedRecipients.length === 1 ? "recipient" : "recipients"
            }`}
            showTopDivider
          />
          <KeyValueRow
            label="Categories"
            value={`${categories.length} total`}
            showTopDivider
            isLast
          />
        </SurfaceCard>

        <SectionLabel>Offline Backup</SectionLabel>
        <SurfaceCard style={styles.backupCard}>
          <Text style={[styles.backupDesc, { color: colors.textSecondary }]}>
            Export a portable JSON snapshot to device storage or restore with
            automatic duplicate skipping.
          </Text>

          <PillButton
            label={isExporting ? "Preparing Backup..." : "Export JSON Backup"}
            variant="primary"
            size="lg"
            fullWidth
            disabled={isExporting}
            onPress={handleExport}
          />

          <PillButton
            label="Import Backup (.json)"
            variant="outline"
            size="md"
            fullWidth
            onPress={handlePickRestoreFile}
          />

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
                onPress={handleRestoreMerge}
              />

              <PillButton
                label="Replace All Local Data"
                variant="danger"
                size="md"
                fullWidth
                onPress={handleRestoreReplace}
              />

              <PillButton
                label="Cancel"
                variant="ghost"
                size="sm"
                fullWidth
                onPress={() => setPendingRestore(null)}
              />
            </SurfaceCard>
          ) : null}
        </SurfaceCard>

        <SectionLabel>Diagnostics</SectionLabel>
        <Pressable onPress={() => router.push("/probe")}>
          <SurfaceCard style={styles.diagCard}>
            <View style={styles.diagRow}>
              <View style={styles.diagText}>
                <Text style={[typography.rowTitle, { color: colors.text }]}>
                  GPay Share Payload Probe
                </Text>
                <Text
                  style={[styles.diagSub, { color: colors.textSecondary }]}
                >
                  Inspect raw Android Share Intent metadata
                </Text>
              </View>
              <ChevronIcon
                size={14}
                color={colors.textTertiary}
                direction="right"
              />
            </View>
          </SurfaceCard>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  versionText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  content: {
    paddingTop: 4,
  },
  appearanceCard: {
    padding: 10,
  },
  backupCard: {
    gap: 10,
  },
  backupDesc: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  previewBox: {
    marginTop: 4,
    marginBottom: 0,
    gap: 10,
  },
  previewTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  previewMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 18,
  },
  diagCard: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  diagRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  diagText: {
    flex: 1,
  },
  diagSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    marginTop: 2,
  },
});
