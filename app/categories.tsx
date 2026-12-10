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
  CloseIcon,
  PillButton,
  SectionLabel,
  SegmentedControl,
  StatusDot,
  StatusPill,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatMinorCurrency } from "@/utils/formatters";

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
  const { colors, radii, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();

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
          <>
            {uncategorizedRecipients.length > 0 ? (
              <StatusPill
                label={`${uncategorizedRecipients.length} pending`}
                tone="warning"
              />
            ) : null}
            <PillButton
              label="+ New"
              variant="primary"
              size="sm"
              onPress={handleOpenCreate}
            />
          </>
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
                <SectionLabel tight>Needs Category</SectionLabel>
                {uncategorizedRecipients.map((recipient) => (
                  <SurfaceCard key={recipient.id} attention>
                    <View style={styles.titleLine}>
                      <StatusDot size={7} tone="warning" />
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
                      · {formatMinorCurrency(recipient.totalAmountMinor)}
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
                  </SurfaceCard>
                ))}
              </View>
            ) : null}

            <SectionLabel tight={uncategorizedRecipients.length === 0}>
              Learned Rules
            </SectionLabel>

            {learnedRecipients.length === 0 ? (
              <SurfaceCard>
                <Text
                  style={[typography.body, { color: colors.textSecondary }]}
                >
                  No learned rules yet. Assign a category above or in a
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
                        <View style={styles.listRowMain}>
                          <StatusDot
                            size={7}
                            color={rule.categoryColor ?? colors.success}
                          />
                          <View style={styles.listRowLeft}>
                            <Text
                              style={[
                                typography.rowTitle,
                                { color: colors.text },
                              ]}
                              numberOfLines={1}
                            >
                              {rule.displayName}
                            </Text>
                            <Text
                              style={[
                                typography.rowSub,
                                styles.rowSubGap,
                                { color: colors.textSecondary },
                              ]}
                            >
                              {rule.categoryName} · {rule.transactionCount}{" "}
                              {rule.transactionCount === 1
                                ? "entry"
                                : "entries"}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.catActions}>
                          <PillButton
                            label={isExpanded ? "Done" : "Edit"}
                            variant="secondary"
                            size="sm"
                            onPress={() =>
                              setEditingRuleId(isExpanded ? null : rule.id)
                            }
                          />
                          <PillButton
                            label="Delete"
                            variant="danger"
                            size="sm"
                            onPress={() => {
                              clearLearnedRecipientCategory(rule.id);
                              if (isExpanded) {
                                setEditingRuleId(null);
                              }
                            }}
                          />
                        </View>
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
                                  variant={selected ? "primary" : "secondary"}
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
                  <View style={styles.listRowMain}>
                    <StatusDot
                      size={7}
                      color={cat.color ?? colors.textTertiary}
                    />
                    <View style={styles.listRowLeft}>
                      <Text
                        style={[typography.rowTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {cat.name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.catActions}>
                    <PillButton
                      label="Edit"
                      variant="secondary"
                      size="sm"
                      onPress={() => handleOpenEdit(cat)}
                    />
                    <PillButton
                      label="Delete"
                      variant="danger"
                      size="sm"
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
                  backgroundColor: colors.card,
                  borderTopLeftRadius: radii.sheet,
                  borderTopRightRadius: radii.sheet,
                  paddingBottom: Math.max(insets.bottom, 22),
                },
              ]}
            >
              <View style={styles.sheetTop}>
                <View
                  style={[
                    styles.sheetHandle,
                    {
                      backgroundColor: colors.borderStrong,
                      borderRadius: radii.pill,
                    },
                  ]}
                />
                <Pressable
                  onPress={closeSheet}
                  accessibilityLabel="Close"
                  style={({ pressed }) => [
                    styles.sheetClose,
                    {
                      backgroundColor: pressed
                        ? colors.borderStrong
                        : colors.surface,
                      borderColor: colors.separator,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <CloseIcon size={12} color={colors.textSecondary} />
                </Pressable>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {editingCategory ? "Edit Category" : "New Category"}
                </Text>
              </View>

              <SectionLabel tight>Name</SectionLabel>
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="e.g. Subscriptions, Fuel"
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

              <SectionLabel>Color</SectionLabel>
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

              <PillButton
                label={editingCategory ? "Save Changes" : "Create Category"}
                variant="primary"
                size="lg"
                fullWidth
                disabled={!nameInput.trim()}
                onPress={handleSaveCategory}
              />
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
    paddingTop: 4,
  },
  heroTitle: {
    marginBottom: 12,
  },
  tabSegment: {
    marginBottom: 14,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pendingTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    flexShrink: 1,
  },
  pendingSub: {
    marginLeft: 15,
    marginTop: 2,
    marginBottom: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  listRowWrapper: {
    paddingVertical: 11,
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
  listRowMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    flex: 1,
    minWidth: 0,
  },
  listRowLeft: {
    flex: 1,
    minWidth: 0,
  },
  rowSubGap: {
    marginTop: 2,
  },
  ruleDrawer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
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
  sheetTop: {
    position: "relative",
    alignItems: "center",
    marginBottom: 10,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    marginBottom: 10,
  },
  sheetClose: {
    position: "absolute",
    right: 0,
    top: 2,
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    marginTop: 2,
  },
  textInput: {
    height: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 2,
    marginBottom: 18,
  },
  swatch: {
    width: 28,
    height: 28,
  },
});
