import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  pickBackupJsonFile,
  type PickedBackupFile,
} from "@/features/backup/backupFiles";
import { useTransactionStore } from "@/store/useTransactionStore";

export default function SettingsScreen() {
  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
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
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Navigation Links */}
        <Text style={styles.sectionTitle}>Manage</Text>
        <View style={styles.card}>
          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/categories")}
          >
            <View style={styles.navTextGroup}>
              <Text style={styles.navTitle}>Categories</Text>
              <Text style={styles.navSub}>
                {categories.length} local categories
              </Text>
            </View>
            <Text style={styles.navChevron}>Open</Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/categorize")}
          >
            <View style={styles.navTextGroup}>
              <Text style={styles.navTitle}>Recipient Rules</Text>
              <Text style={styles.navSub}>
                {learnedRecipients.length} learned auto-categorization rules
              </Text>
            </View>
            <Text style={styles.navChevron}>Open</Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/summary")}
          >
            <View style={styles.navTextGroup}>
              <Text style={styles.navTitle}>Monthly Summaries</Text>
              <Text style={styles.navSub}>
                {transactions.length} recorded transactions
              </Text>
            </View>
            <Text style={styles.navChevron}>Open</Text>
          </Pressable>
        </View>

        {/* Offline Backup & Restore */}
        <Text style={styles.sectionTitle}>Offline Backup & Restore</Text>
        <View style={styles.backupCard}>
          <Text style={styles.bodyText}>
            All MoneyMe data is stored locally on your device. Export a
            versioned JSON snapshot anytime to back up or transfer devices
            without any cloud account.
          </Text>

          <View style={styles.buttonStack}>
            <Pressable
              style={[styles.primaryButton, isExporting && styles.buttonDisabled]}
              onPress={handleExport}
              disabled={isExporting}
            >
              <Text style={styles.primaryButtonText}>
                {isExporting ? "Preparing Backup..." : "Export JSON Backup"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={handlePickRestoreFile}
            >
              <Text style={styles.secondaryButtonText}>
                Import Backup File (.json)
              </Text>
            </Pressable>
          </View>

          {pendingRestore ? (
            <View style={styles.previewBox}>
              <Text style={styles.previewTitle}>
                Ready to restore: {pendingRestore.fileName}
              </Text>
              <Text style={styles.previewMeta}>
                Exported: {pendingRestore.backup.exportedAt}
                {"\n"}
                {pendingRestore.backup.data.transactions.length} transactions ·{" "}
                {pendingRestore.backup.data.recipients.length} recipients ·{" "}
                {pendingRestore.backup.data.categories.length} categories
              </Text>

              <View style={styles.buttonStack}>
                <Pressable
                  style={styles.primaryButton}
                  onPress={handleRestoreMerge}
                >
                  <Text style={styles.primaryButtonText}>
                    Merge (Skip Duplicates)
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.dangerButton}
                  onPress={handleRestoreReplace}
                >
                  <Text style={styles.dangerButtonText}>
                    Replace All Local Data
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.cancelLink}
                  onPress={() => setPendingRestore(null)}
                >
                  <Text style={styles.cancelLinkText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        {/* Diagnostics */}
        <Text style={styles.sectionTitle}>Diagnostics</Text>
        <View style={styles.card}>
          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/probe")}
          >
            <View style={styles.navTextGroup}>
              <Text style={styles.navTitle}>GPay Share Payload Probe</Text>
              <Text style={styles.navSub}>
                Inspect raw Android Share Intent metadata or simulate shares
              </Text>
            </View>
            <Text style={styles.navChevron}>Open</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 36,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 6,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  navTextGroup: {
    flex: 1,
    gap: 2,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  navSub: {
    fontSize: 12,
    color: "#64748B",
  },
  navChevron: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  backupCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 14,
  },
  bodyText: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 19,
  },
  buttonStack: {
    gap: 8,
  },
  primaryButton: {
    backgroundColor: "#0F172A",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButton: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "600",
  },
  previewBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  previewMeta: {
    fontSize: 12,
    color: "#475569",
    lineHeight: 18,
  },
  dangerButton: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
  },
  dangerButtonText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
  cancelLink: {
    paddingVertical: 6,
    alignItems: "center",
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
});
