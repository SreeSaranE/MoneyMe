import { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  BorderedCard,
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
import { useTheme } from "@/theme";

export default function SettingsScreen() {
  const { colors, isDark, spacing, typography } = useTheme();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
  const themeMode = useTransactionStore((s) => s.themeMode);
  const displayName = useTransactionStore((s) => s.displayName);
  const setThemeMode = useTransactionStore((s) => s.setThemeMode);
  const setDisplayName = useTransactionStore((s) => s.setDisplayName);
  const exportBackup = useTransactionStore((s) => s.exportBackup);
  const restoreBackup = useTransactionStore((s) => s.restoreBackup);
  const showToast = useTransactionStore((s) => s.showToast);

  const [isExporting, setIsExporting] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PickedBackupFile | null>(
    null
  );
  const [nameDraft, setNameDraft] = useState(displayName);

  useEffect(() => {
    setNameDraft(displayName);
  }, [displayName]);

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
        variant="brand"
        right={
          <Text style={[styles.versionText, { color: colors.textSecondary }]}>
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
        <Text
          style={[
            typography.heroTitle,
            styles.heroTitle,
            { color: colors.text },
          ]}
        >
          Settings
        </Text>

        <SectionLabel style={styles.firstSectionLabel}>Appearance</SectionLabel>
        <SurfaceCard style={styles.appearanceCard}>
          <SegmentedControl
            inverted
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            value={themeMode}
            onChange={setThemeMode}
          />

          <View
            style={[
              styles.nameRow,
              { borderTopColor: colors.separator },
            ]}
          >
            <Text style={[styles.nameLabel, { color: colors.textSecondary }]}>
              Greeting Name
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              onEndEditing={() => setDisplayName(nameDraft)}
              onSubmitEditing={() => setDisplayName(nameDraft)}
              placeholder="Optional"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="done"
              style={[styles.nameInput, { color: colors.text }]}
            />
          </View>
        </SurfaceCard>

        <SectionLabel>Local Storage</SectionLabel>
        <BorderedCard>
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
        </BorderedCard>

        <SectionLabel>Offline Backup</SectionLabel>
        <SurfaceCard style={styles.backupCard}>
          <Text style={[styles.backupDesc, { color: colors.textSecondary }]}>
            Export a versioned JSON snapshot to device storage or restore with
            automatic duplicate skipping.
          </Text>

          <PillButton
            label={isExporting ? "Preparing Backup..." : "Export JSON Backup"}
            variant="accent"
            size="md"
            fullWidth
            disabled={isExporting}
            onPress={handleExport}
            style={styles.backupBtn}
          />

          <PillButton
            label="Import Backup (.json)"
            variant="card"
            size="md"
            fullWidth
            onPress={handlePickRestoreFile}
            style={styles.backupBtn}
          />

          {pendingRestore ? (
            <BorderedCard style={styles.previewBox}>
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
                style={styles.backupBtn}
              />

              <PillButton
                label="Replace All Local Data"
                variant="danger"
                size="md"
                fullWidth
                onPress={handleRestoreReplace}
                style={[
                  styles.backupBtn,
                  { backgroundColor: isDark ? colors.pill : colors.surface },
                ]}
              />

              <PillButton
                label="Cancel"
                variant="ghost"
                size="sm"
                fullWidth
                onPress={() => setPendingRestore(null)}
              />
            </BorderedCard>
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
    fontSize: 13,
  },
  content: {
    paddingTop: 8,
  },
  heroTitle: {
    marginBottom: 4,
  },
  firstSectionLabel: {
    marginTop: 8,
  },
  appearanceCard: {
    padding: 12,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 10,
    paddingTop: 10,
    paddingHorizontal: 4,
    borderTopWidth: 1,
  },
  nameLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  nameInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "right",
    paddingVertical: 2,
  },
  backupCard: {
    gap: 10,
  },
  backupDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  backupBtn: {
    height: 44,
  },
  previewBox: {
    marginTop: 4,
    marginBottom: 0,
    gap: 10,
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  previewMeta: {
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
    fontSize: 12,
    marginTop: 2,
  },
});
