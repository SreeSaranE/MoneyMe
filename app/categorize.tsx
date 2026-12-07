import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTransactionStore } from "@/store/useTransactionStore";
import {
  formatMinorCurrency,
  formatTransactionDate,
} from "@/utils/formatters";

export default function CategorizeScreen() {
  const categories = useTransactionStore((s) => s.categories);
  const uncategorizedRecipients = useTransactionStore(
    (s) => s.uncategorizedRecipients
  );
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
  const assignCategoryToRecipient = useTransactionStore(
    (s) => s.assignCategoryToRecipient
  );
  const clearLearnedRecipientCategory = useTransactionStore(
    (s) => s.clearLearnedRecipientCategory
  );
  const refresh = useTransactionStore((s) => s.refresh);

  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refresh} />
        }
      >
        {/* Needs Categorization Queue */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Needs Categorization</Text>
          <View
            style={[
              styles.countBadge,
              uncategorizedRecipients.length > 0 && styles.countBadgePending,
            ]}
          >
            <Text
              style={[
                styles.countBadgeText,
                uncategorizedRecipients.length > 0 &&
                  styles.countBadgeTextPending,
              ]}
            >
              {uncategorizedRecipients.length}
            </Text>
          </View>
        </View>

        {uncategorizedRecipients.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>All caught up</Text>
            <Text style={styles.emptyBody}>
              Every recipient has a category assigned. New recipients from
              future Google Pay shares will appear here automatically.
            </Text>
          </View>
        ) : (
          uncategorizedRecipients.map((recipient) => (
            <View key={recipient.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <Text style={styles.recipientName}>
                    {recipient.displayName}
                  </Text>
                  <Text style={styles.recipientMeta}>
                    {recipient.transactionCount}{" "}
                    {recipient.transactionCount === 1
                      ? "transaction"
                      : "transactions"}{" "}
                    · {formatMinorCurrency(recipient.totalAmountMinor)} ·{" "}
                    {formatTransactionDate(recipient.lastSeenAt)}
                  </Text>
                </View>
              </View>

              <Text style={styles.promptLabel}>
                Tap a category to assign and remember for future payments:
              </Text>

              <View style={styles.chipGrid}>
                {categories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    style={({ pressed }) => [
                      styles.chip,
                      pressed && styles.chipPressed,
                    ]}
                    onPress={() =>
                      assignCategoryToRecipient(recipient.id, cat.id)
                    }
                  >
                    {cat.color ? (
                      <View
                        style={[
                          styles.chipDot,
                          { backgroundColor: cat.color },
                        ]}
                      />
                    ) : null}
                    <Text style={styles.chipText}>{cat.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}

        {/* Learned Recipient Memory */}
        <View style={[styles.sectionHeader, styles.learnedHeader]}>
          <Text style={styles.sectionTitle}>Learned Memory</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {learnedRecipients.length}
            </Text>
          </View>
        </View>

        {learnedRecipients.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyBody}>
              No learned recipients yet. Assign a category above and MoneyMe
              will auto-categorize future payments to that recipient offline.
            </Text>
          </View>
        ) : (
          learnedRecipients.map((rule) => {
            const isExpanded = editingRuleId === rule.id;
            return (
              <View key={rule.id} style={styles.ruleCard}>
                <Pressable
                  style={styles.ruleRow}
                  onPress={() =>
                    setEditingRuleId(isExpanded ? null : rule.id)
                  }
                >
                  <View style={styles.cardTitleGroup}>
                    <Text style={styles.ruleName}>{rule.displayName}</Text>
                    <Text style={styles.recipientMeta}>
                      {rule.transactionCount}{" "}
                      {rule.transactionCount === 1
                        ? "transaction"
                        : "transactions"}
                    </Text>
                  </View>

                  <View style={styles.rulePill}>
                    {rule.categoryColor ? (
                      <View
                        style={[
                          styles.chipDot,
                          { backgroundColor: rule.categoryColor },
                        ]}
                      />
                    ) : null}
                    <Text style={styles.rulePillText}>
                      {rule.categoryName}
                    </Text>
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View style={styles.ruleEditor}>
                    <Text style={styles.promptLabel}>Change category:</Text>
                    <View style={styles.chipGrid}>
                      {categories.map((cat) => {
                        const selected = cat.id === rule.categoryId;
                        return (
                          <Pressable
                            key={cat.id}
                            style={[
                              styles.chip,
                              selected && styles.chipSelected,
                            ]}
                            onPress={() => {
                              assignCategoryToRecipient(rule.id, cat.id);
                              setEditingRuleId(null);
                            }}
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
                    <Pressable
                      style={styles.forgetButton}
                      onPress={() => {
                        clearLearnedRecipientCategory(rule.id);
                        setEditingRuleId(null);
                      }}
                    >
                      <Text style={styles.forgetButtonText}>
                        Forget learned rule
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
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
    paddingBottom: 40,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  learnedHeader: {
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  countBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countBadgePending: {
    backgroundColor: "#FEF3C7",
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  countBadgeTextPending: {
    color: "#92400E",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 18,
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptyBody: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 19,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitleGroup: {
    flex: 1,
    gap: 2,
  },
  recipientName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  recipientMeta: {
    fontSize: 12,
    color: "#64748B",
  },
  promptLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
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
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  chipPressed: {
    backgroundColor: "#F1F5F9",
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
  ruleCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    gap: 10,
  },
  ruleName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  rulePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  rulePillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
  },
  ruleEditor: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    padding: 14,
    backgroundColor: "#F8FAFC",
    gap: 10,
  },
  forgetButton: {
    alignSelf: "flex-start",
    paddingVertical: 6,
  },
  forgetButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
  },
});
