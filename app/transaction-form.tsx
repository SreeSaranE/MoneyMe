import { useMemo, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { parseAmountToMinorUnits } from "@/features/parser/normalizer";
import type { TransactionDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import {
  formatTransactionDate,
  minorUnitsToEditableString,
} from "@/utils/formatters";

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const isFallback = params.mode === "fallback";

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const pendingFallback = useTransactionStore((s) => s.pendingFallback);
  const addManualTransaction = useTransactionStore(
    (s) => s.addManualTransaction
  );
  const editTransaction = useTransactionStore((s) => s.editTransaction);
  const removeTransaction = useTransactionStore((s) => s.removeTransaction);
  const clearPendingFallback = useTransactionStore(
    (s) => s.clearPendingFallback
  );

  const existingTx = useMemo(() => {
    if (editingId === null || Number.isNaN(editingId)) {
      return null;
    }
    return transactions.find((tx) => tx.id === editingId) ?? null;
  }, [editingId, transactions]);

  const isEditMode = existingTx !== null;

  const [recipient, setRecipient] = useState<string>(
    existingTx?.recipientDisplayName ?? ""
  );
  const [amountInput, setAmountInput] = useState<string>(
    existingTx ? minorUnitsToEditableString(existingTx.amountMinor) : ""
  );
  const [direction, setDirection] = useState<TransactionDirection>(
    existingTx?.direction ?? "debit"
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    existingTx?.categoryId ?? null
  );
  const [rememberForRecipient, setRememberForRecipient] = useState<boolean>(
    !isEditMode || existingTx?.categoryId === null
  );
  const [occurredAt] = useState<number>(existingTx?.occurredAt ?? Date.now());
  const [validationError, setValidationError] = useState<string | null>(null);

  const screenTitle = isEditMode
    ? "Edit Transaction"
    : isFallback
      ? "Complete Shared Receipt"
      : "Add Transaction";

  const handleSave = () => {
    setValidationError(null);

    const amountMinor = parseAmountToMinorUnits(amountInput);
    if (amountMinor === null) {
      setValidationError("Enter a valid positive amount (up to 2 decimals).");
      return;
    }

    if (isEditMode && existingTx) {
      const ok = editTransaction(existingTx.id, {
        amountMinor,
        direction,
        occurredAt,
        categoryId: selectedCategoryId,
        rememberForRecipient:
          selectedCategoryId !== null ? rememberForRecipient : false,
      });
      if (ok) {
        router.back();
      }
      return;
    }

    const trimmedRecipient = recipient.trim();
    if (!trimmedRecipient) {
      setValidationError("Enter the recipient or merchant name.");
      return;
    }

    const ok = addManualTransaction({
      recipientDisplayName: trimmedRecipient,
      amountMinor,
      direction,
      occurredAt,
      categoryId: selectedCategoryId,
      rememberForRecipient:
        selectedCategoryId !== null ? rememberForRecipient : false,
      rawShareTitle: isFallback ? (pendingFallback?.rawTitle ?? null) : null,
    });

    if (ok) {
      clearPendingFallback();
      router.back();
    }
  };

  const handleDelete = () => {
    if (!existingTx) {
      return;
    }

    Alert.alert(
      "Delete transaction?",
      `Remove ${existingTx.recipientDisplayName} from your transaction history?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (removeTransaction(existingTx.id)) {
              router.back();
            }
          },
        },
      ]
    );
  };

  const handleCancel = () => {
    if (isFallback) {
      clearPendingFallback();
    }
    router.back();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <Stack.Screen options={{ title: screenTitle }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          {isFallback && pendingFallback ? (
            <View style={styles.fallbackCard}>
              <Text style={styles.fallbackTitle}>
                Shared image did not match GPay filename format
              </Text>
              <Text style={styles.fallbackReason}>
                {pendingFallback.rawTitle
                  ? `Received title: "${pendingFallback.rawTitle}"`
                  : pendingFallback.reason}
              </Text>
              {pendingFallback.imageUri ? (
                <Image
                  source={{ uri: pendingFallback.imageUri }}
                  style={styles.fallbackImage}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          ) : null}

          {/* Direction toggle */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Type</Text>
            <View style={styles.segmentRow}>
              <Pressable
                style={[
                  styles.segmentButton,
                  direction === "debit" && styles.segmentActive,
                ]}
                onPress={() => setDirection("debit")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    direction === "debit" && styles.segmentTextActive,
                  ]}
                >
                  Paid (Debit)
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.segmentButton,
                  direction === "credit" && styles.segmentActiveCredit,
                ]}
                onPress={() => setDirection("credit")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    direction === "credit" && styles.segmentTextActive,
                  ]}
                >
                  Received (Credit)
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Recipient */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Recipient</Text>
            {isEditMode ? (
              <View style={styles.readonlyBox}>
                <Text style={styles.readonlyText}>{recipient}</Text>
              </View>
            ) : (
              <TextInput
                style={styles.input}
                value={recipient}
                onChangeText={setRecipient}
                placeholder="e.g. K M STORES"
                placeholderTextColor="#94A3B8"
                autoCapitalize="words"
                returnKeyType="next"
              />
            )}
          </View>

          {/* Amount */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Amount (₹)</Text>
            <TextInput
              style={styles.input}
              value={amountInput}
              onChangeText={setAmountInput}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              returnKeyType="done"
            />
          </View>

          {/* Timestamp */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Timestamp</Text>
            <View style={styles.readonlyBox}>
              <Text style={styles.readonlyText}>
                {formatTransactionDate(occurredAt)}
              </Text>
            </View>
          </View>

          {/* Category Chips */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Category (optional)</Text>
            <View style={styles.chipGrid}>
              <Pressable
                style={[
                  styles.chip,
                  selectedCategoryId === null && styles.chipSelected,
                ]}
                onPress={() => setSelectedCategoryId(null)}
              >
                <Text
                  style={[
                    styles.chipText,
                    selectedCategoryId === null && styles.chipTextSelected,
                  ]}
                >
                  Uncategorized
                </Text>
              </Pressable>

              {categories.map((cat) => {
                const selected = selectedCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setSelectedCategoryId(cat.id)}
                  >
                    {cat.color ? (
                      <View
                        style={[
                          styles.chipDot,
                          { backgroundColor: cat.color },
                        ]}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {selectedCategoryId !== null ? (
            <View style={styles.rememberRow}>
              <View style={styles.rememberTextGroup}>
                <Text style={styles.rememberTitle}>
                  Remember for future payments
                </Text>
                <Text style={styles.rememberHint}>
                  Auto-assign this category whenever this recipient appears
                  again.
                </Text>
              </View>
              <Switch
                value={rememberForRecipient}
                onValueChange={setRememberForRecipient}
                trackColor={{ false: "#CBD5E1", true: "#0F172A" }}
                thumbColor="#FFFFFF"
              />
            </View>
          ) : null}

          {validationError ? (
            <Text style={styles.errorText}>{validationError}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable style={styles.primaryButton} onPress={handleSave}>
              <Text style={styles.primaryButtonText}>
                {isEditMode ? "Save Changes" : "Save Transaction"}
              </Text>
            </Pressable>

            <Pressable style={styles.secondaryButton} onPress={handleCancel}>
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>

            {isEditMode ? (
              <Pressable style={styles.deleteButton} onPress={handleDelete}>
                <Text style={styles.deleteButtonText}>Delete Transaction</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  flex: {
    flex: 1,
  },
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  fallbackCard: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  fallbackTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#92400E",
  },
  fallbackReason: {
    fontSize: 12,
    color: "#B45309",
  },
  fallbackImage: {
    width: "100%",
    height: 180,
    borderRadius: 8,
    backgroundColor: "#FEF3C7",
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  segmentRow: {
    flexDirection: "row",
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  segmentActive: {
    backgroundColor: "#0F172A",
    borderColor: "#0F172A",
  },
  segmentActiveCredit: {
    backgroundColor: "#15803D",
    borderColor: "#15803D",
  },
  segmentText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  segmentTextActive: {
    color: "#FFFFFF",
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0F172A",
  },
  readonlyBox: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readonlyText: {
    fontSize: 15,
    color: "#334155",
    fontWeight: "500",
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  chipSelected: {
    backgroundColor: "#0F172A",
    borderColor: "#0F172A",
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  chipTextSelected: {
    color: "#FFFFFF",
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rememberTextGroup: {
    flex: 1,
    gap: 2,
  },
  rememberTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  rememberHint: {
    fontSize: 12,
    color: "#64748B",
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#DC2626",
  },
  actions: {
    gap: 10,
    marginTop: 6,
  },
  primaryButton: {
    backgroundColor: "#0F172A",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "600",
  },
  deleteButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  deleteButtonText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
});
