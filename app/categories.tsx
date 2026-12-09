import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  BorderedCard,
  MetricChip,
  PillButton,
  SectionLabel,
  SegmentedControl,
  StatusDot,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";
import {
  formatMinorCurrency,
  formatShortTransactionDate,
} from "@/utils/formatters";

const COLOR_SWATCHES = [
  "#EA580C",
  "#16A34A",
  "#2563EB",
  "#9333EA",
  "#CA8A04",
  "#DC2626",
  "#DB2777",
  "#0891B2",
  "#4F46E5",
  "#64748B",
] as const;

type CategoriesTab = "rules" | "manage";

export default function CategoriesScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors, isDark, radii, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const uncategorizedCount = useTransactionStore((s) => s.uncategorizedCount);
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
  const addCategory = useTransactionStore((s) => s.addCategory);
  const editCategory = useTransactionStore((s) => s.editCategory);
  const removeCategory = useTransactionStore((s) => s.removeCategory);
  const refresh = useTransactionStore((s) => s.refresh);

  const [activeTab, setActiveTab] = useState<CategoriesTab>(
    params.tab === "manage" ? "manage" : "rules"
  );
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>(COLOR_SWATCHES[0]);

  useEffect(() => {
    if (params.tab === "manage") {
      setActiveTab("manage");
    } else if (params.tab === "rules") {
      setActiveTab("rules");
    }
  }, [params.tab]);

  const autoPct =
    transactions.length === 0
      ? "100%"
      : `${Math.round(
          ((transactions.length - uncategorizedCount) / transactions.length) *
            100
        )}%`;

  const closeSheet = () => {
    setSheetVisible(false);
    setEditingCategory(null);
    setNameInput("");
    setSelectedColor(COLOR_SWATCHES[0]);
  };

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setNameInput("");
    setSelectedColor(COLOR_SWATCHES[0]);
    setSheetVisible(true);
  };

  const handleOpenEdit = (cat: CategoryRecord) => {
    setEditingCategory(cat);
    setNameInput(cat.name);
    setSelectedColor(cat.color ?? COLOR_SWATCHES[9]);
    setSheetVisible(true);
  };

  const handleSaveCategory = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      return;
    }

    const ok = editingCategory
      ? editCategory(editingCategory.id, {
          name: trimmed,
          color: selectedColor,
        })
      : addCategory({ name: trimmed, color: selectedColor });

    if (ok) {
      closeSheet();
    }
  };

  const handleConfirmDelete = (category: CategoryRecord) => {
    Alert.alert(
      `Delete "${category.name}"?`,
      "Existing transactions and learned recipients using this category will become Uncategorized.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (
              removeCategory(category.id) &&
              editingCategory?.id === category.id
            ) {
              closeSheet();
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant="back"
        onBack={() => router.back()}
        right={
          <PillButton
            label="+ New"
            variant="primary"
            size="sm"
            onPress={handleOpenCreate}
          />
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
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={refresh}
            tintColor={colors.textSecondary}
          />
        }
      >
        <Text
          style={[
            typography.heroTitle,
            styles.heroTitle,
            { color: colors.text },
          ]}
        >
          Categories
        </Text>

        <View style={styles.chipsRow}>
          <MetricChip
            dotTone="success"
            value={autoPct}
            label={`auto-sorted · ${learnedRecipients.length} ${
              learnedRecipients.length === 1 ? "rule" : "rules"
            }`}
          />
          {uncategorizedRecipients.length > 0 ? (
            <MetricChip
              dotTone="warning"
              value={uncategorizedRecipients.length}
              label="pending"
            />
          ) : null}
        </View>

        <SegmentedControl
          options={[
            {
              value: "rules",
              label: "Queue & Rules",
              dotTone:
                uncategorizedRecipients.length > 0 ? "warning" : undefined,
            },
            {
              value: "manage",
              label: `All Categories (${categories.length})`,
            },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          style={styles.tabSegment}
        />

        {activeTab === "rules" ? (
          <View>
            {uncategorizedRecipients.length > 0 ? (
              <View>
                <SectionLabel style={styles.firstSectionLabel}>
                  Needs Category
                </SectionLabel>
                {uncategorizedRecipients.map((recipient) => (
                  <BorderedCard key={recipient.id} warning>
                    <View style={styles.titleLine}>
                      <StatusDot size={8} tone="warning" />
                      <Text
                        style={[
                          styles.pendingTitle,
                          { color: colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {recipient.displayName}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.pendingSub,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {recipient.transactionCount}{" "}
                      {recipient.transactionCount === 1
                        ? "transaction"
                        : "transactions"}{" "}
                      · {formatMinorCurrency(recipient.totalAmountMinor)} · Last
                      seen {formatShortTransactionDate(recipient.lastSeenAt)}
                    </Text>

                    <View style={styles.chipWrap}>
                      {categories.map((cat) => (
                        <PillButton
                          key={cat.id}
                          label={cat.name}
                          variant="secondary"
                          size="sm"
                          leadingDotColor={cat.color ?? undefined}
                          onPress={() =>
                            assignCategoryToRecipient(recipient.id, cat.id)
                          }
                        />
                      ))}
                    </View>
                  </BorderedCard>
                ))}
              </View>
            ) : null}

            <SectionLabel
              style={
                uncategorizedRecipients.length === 0
                  ? styles.firstSectionLabel
                  : undefined
              }
            >
              Learned Memory
            </SectionLabel>

            {learnedRecipients.length === 0 ? (
              <SurfaceCard>
                <Text
                  style={[typography.body, { color: colors.textSecondary }]}
                >
                  No learned recipients yet. Assign a category above or in a
                  transaction to auto-categorize future payments offline.
                </Text>
              </SurfaceCard>
            ) : (
              <SurfaceCard>
                {learnedRecipients.map((rule, idx) => {
                  const isExpanded = editingRuleId === rule.id;
                  const isFirst = idx === 0;
                  const isLast = idx === learnedRecipients.length - 1;

                  return (
                    <View
                      key={rule.id}
                      style={[
                        styles.listRowWrapper,
                        idx > 0 && {
                          borderTopWidth: 1,
                          borderTopColor: colors.separator,
                        },
                        isFirst && styles.firstRow,
                        isLast && !isExpanded && styles.lastRow,
                      ]}
                    >
                      <View style={styles.listRow}>
                        <View style={styles.listRowLeft}>
                          <View style={styles.titleLine}>
                            <StatusDot
                              size={8}
                              color={rule.categoryColor ?? colors.success}
                            />
                            <Text
                              style={[
                                typography.rowTitle,
                                { color: colors.text, flexShrink: 1 },
                              ]}
                              numberOfLines={1}
                            >
                              {rule.displayName}
                            </Text>
                          </View>
                          <Text
                            style={[
                              typography.rowSub,
                              styles.indentedSub,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {rule.categoryName} · {rule.transactionCount}{" "}
                            {rule.transactionCount === 1 ? "entry" : "entries"}
                          </Text>
                        </View>

                        <PillButton
                          label={isExpanded ? "Done" : "Edit"}
                          variant="card"
                          size="sm"
                          onPress={() =>
                            setEditingRuleId(isExpanded ? null : rule.id)
                          }
                        />
                      </View>

                      {isExpanded ? (
                        <View
                          style={[
                            styles.ruleDrawer,
                            { borderTopColor: colors.separator },
                          ]}
                        >
                          <View style={styles.chipWrap}>
                            {categories.map((cat) => {
                              const selected = cat.id === rule.categoryId;
                              return (
                                <PillButton
                                  key={cat.id}
                                  label={cat.name}
                                  variant={selected ? "primary" : "card"}
                                  size="sm"
                                  leadingDotColor={
                                    selected
                                      ? undefined
                                      : (cat.color ?? undefined)
                                  }
                                  onPress={() => {
                                    assignCategoryToRecipient(rule.id, cat.id);
                                    setEditingRuleId(null);
                                  }}
                                />
                              );
                            })}
                          </View>
                          <View style={styles.forgetWrap}>
                            <PillButton
                              label="Forget rule"
                              variant="danger"
                              size="sm"
                              onPress={() => {
                                clearLearnedRecipientCategory(rule.id);
                                setEditingRuleId(null);
                              }}
                            />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </SurfaceCard>
            )}
          </View>
        ) : (
          <SurfaceCard>
            {categories.map((cat, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === categories.length - 1;

              return (
                <View
                  key={cat.id}
                  style={[
                    styles.listRow,
                    styles.listRowWrapper,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.separator,
                    },
                    isFirst && styles.firstRow,
                    isLast && styles.lastRow,
                  ]}
                >
                  <View style={styles.listRowLeft}>
                    <View style={styles.titleLine}>
                      <StatusDot
                        size={8}
                        color={cat.color ?? colors.textTertiary}
                      />
                      <Text
                        style={[
                          typography.rowTitle,
                          { color: colors.text, flexShrink: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {cat.name}
                      </Text>
                    </View>
                    <Text
                      style={[
                        typography.rowSub,
                        styles.indentedSub,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {cat.isDefault ? "Default" : "Custom"}
                    </Text>
                  </View>

                  <View style={styles.catActions}>
                    <PillButton
                      label="Edit"
                      variant="card"
                      size="sm"
                      onPress={() => handleOpenEdit(cat)}
                    />
                    <PillButton
                      label="Delete"
                      variant="danger"
                      size="sm"
                      style={{
                        backgroundColor: isDark ? colors.pill : colors.card,
                      }}
                      onPress={() => handleConfirmDelete(cat)}
                    />
                  </View>
                </View>
              );
            })}
          </SurfaceCard>
        )}
      </ScrollView>

      <Modal
        visible={sheetVisible}
        transparent
        animationType="fade"
        onRequestClose={closeSheet}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
          onPress={closeSheet}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.sheetKav}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.sheetPanel,
                {
                  backgroundColor: colors.bg,
                  borderTopLeftRadius: radii.sheet,
                  borderTopRightRadius: radii.sheet,
                  paddingBottom: Math.max(insets.bottom, 28),
                },
              ]}
            >
              <View
                style={[
                  styles.sheetHandle,
                  {
                    backgroundColor: colors.separator,
                    borderRadius: radii.pill,
                  },
                ]}
              />

              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                {editingCategory ? "Edit Category" : "New Category"}
              </Text>

              <Text
                style={[styles.fieldLabel, { color: colors.textTertiary }]}
              >
                Name
              </Text>
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="e.g. Subscriptions, Fuel, Rent"
                placeholderTextColor={colors.textTertiary}
                returnKeyType="done"
                onSubmitEditing={handleSaveCategory}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.sm,
                    color: colors.text,
                  },
                ]}
              />

              <Text
                style={[styles.fieldLabel, { color: colors.textTertiary }]}
              >
                Color
              </Text>
              <View style={styles.swatchRow}>
                {COLOR_SWATCHES.map((hex) => {
                  const selected = hex === selectedColor;
                  return (
                    <Pressable
                      key={hex}
                      onPress={() => setSelectedColor(hex)}
                      accessibilityLabel={`Color ${hex}`}
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: hex,
                          borderRadius: radii.pill,
                        },
                        selected && {
                          borderWidth: 2.5,
                          borderColor: colors.text,
                        },
                      ]}
                    />
                  );
                })}
              </View>

              <View style={styles.sheetFooter}>
                <PillButton
                  label="Cancel"
                  variant="secondary"
                  size="md"
                  onPress={closeSheet}
                />
                <PillButton
                  label={editingCategory ? "Save" : "Create"}
                  variant="accent"
                  size="md"
                  disabled={!nameInput.trim()}
                  onPress={handleSaveCategory}
                />
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 8,
  },
  heroTitle: {
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
    marginBottom: 14,
  },
  tabSegment: {
    marginBottom: 14,
  },
  firstSectionLabel: {
    marginTop: 4,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pendingTitle: {
    fontSize: 16,
    fontWeight: "600",
    flexShrink: 1,
  },
  pendingSub: {
    marginLeft: 16,
    marginTop: 2,
    marginBottom: 12,
    fontSize: 12,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  listRowWrapper: {
    paddingVertical: 12,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  listRowLeft: {
    flex: 1,
    minWidth: 0,
  },
  indentedSub: {
    marginLeft: 16,
    marginTop: 2,
  },
  ruleDrawer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  forgetWrap: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  catActions: {
    flexDirection: "row",
    gap: 6,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetKav: {
    width: "100%",
  },
  sheetPanel: {
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 6,
  },
  textInput: {
    height: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  swatch: {
    width: 28,
    height: 28,
  },
  sheetFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 18,
  },
});
