import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BottomSheetModal,
  CloseIcon,
  SearchIcon,
  SectionLabel,
  StatusDot,
} from "@/components/ui";
import type { RecipientSummary } from "@/data/repositories/recipientRepository";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { CashflowDirection } from "@/features/parser/types";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface RecipientSelection {
  displayName: string;
  categoryId: number | null;
  isExisting: boolean;
}

export interface RecipientPickerModalProps {
  visible: boolean;
  direction: CashflowDirection;
  recipients: RecipientSummary[];
  onSelect: (selection: RecipientSelection) => void;
  onClose: () => void;
}

const EMPTY_RECIPIENTS: RecipientSummary[] = [];

const RecipientRowItem = memo(function RecipientRowItem({
  item,
  direction,
  onPick,
}: {
  item: RecipientSummary;
  direction: CashflowDirection;
  onPick: (recipient: RecipientSummary) => void;
}) {
  const { colors, radii } = useTheme();
  const catName =
    direction === "credit" ? item.creditCategoryName : item.categoryName;
  const catColor =
    direction === "credit" ? item.creditCategoryColor : item.categoryColor;

  return (
    <Pressable
      onPress={() => onPick(item)}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: colors.separator,
          backgroundColor: pressed ? colors.surface : "transparent",
          borderRadius: pressed ? radii.sm : 0,
        },
      ]}
    >
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.avatar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.separator,
              borderRadius: radii.pill,
            },
          ]}
        >
          <Text style={[styles.avatarText, { color: colors.text }]}>
            {(item.displayName[0] || "?").toUpperCase()}
          </Text>
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
            {item.displayName}
          </Text>
          <View style={styles.rowMeta}>
            {catName ? (
              <>
                <StatusDot size={7} color={catColor ?? colors.success} />
                <Text
                  style={[styles.rowMetaText, { color: colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {catName}
                </Text>
              </>
            ) : (
              <Text style={[styles.rowMetaText, { color: colors.textTertiary }]}>
                Uncategorized
              </Text>
            )}
          </View>
        </View>
      </View>

      <Text style={[styles.rowCount, { color: colors.textTertiary }]}>
        {item.transactionCount}×
      </Text>
    </Pressable>
  );
});

export function RecipientPickerModal({
  visible,
  direction,
  recipients,
  onSelect,
  onClose,
}: RecipientPickerModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const backdropRef = useRef<ComponentRef<typeof View>>(null);
  const [query, setQuery] = useState("");
  const [keepActive, setKeepActive] = useState(visible);
  const isActive = visible || keepActive;
  const { overlap: keyboardOverlap, onLayout: handleBackdropLayout } =
    useAndroidKeyboardOverlap(backdropRef, isActive);

  useEffect(() => {
    if (visible) {
      setKeepActive(true);
      setQuery("");
    }
  }, [visible]);

  const handleDismissed = useCallback(() => {
    setKeepActive(false);
    setQuery("");
  }, []);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const trimmed = query.trim();
  const lowerQuery = trimmed.toLowerCase();
  const normalizedQuery = normalizeRecipientName(trimmed);
  const partyNoun = direction === "credit" ? "senders" : "recipients";

  const frequentRecipients = useMemo(() => {
    if (!isActive) {
      return EMPTY_RECIPIENTS;
    }
    return [...recipients]
      .sort(
        (a, b) =>
          b.transactionCount - a.transactionCount ||
          b.lastSeenAt - a.lastSeenAt
      )
      .slice(0, 5);
  }, [isActive, recipients]);

  const sortedRecipients = useMemo(() => {
    if (!isActive) {
      return EMPTY_RECIPIENTS;
    }
    return [...recipients].sort(
      (a, b) =>
        b.lastSeenAt - a.lastSeenAt || b.transactionCount - a.transactionCount
    );
  }, [isActive, recipients]);

  const recentRecipients = useMemo(() => {
    if (!isActive) {
      return EMPTY_RECIPIENTS;
    }
    if (!lowerQuery) {
      return sortedRecipients;
    }
    return sortedRecipients.filter((r) => {
      const catName =
        (direction === "credit" ? r.creditCategoryName : r.categoryName) ?? "";
      return (
        r.displayName.toLowerCase().includes(lowerQuery) ||
        r.normalizedName.includes(lowerQuery) ||
        (normalizedQuery.length > 0 &&
          r.normalizedName.includes(normalizedQuery)) ||
        catName.toLowerCase().includes(lowerQuery)
      );
    });
  }, [isActive, sortedRecipients, lowerQuery, normalizedQuery, direction]);

  const exactMatch = useMemo(() => {
    if (!isActive || !normalizedQuery) {
      return null;
    }
    return recipients.find((r) => r.normalizedName === normalizedQuery) ?? null;
  }, [isActive, recipients, normalizedQuery]);

  const hasExactMatch = !normalizedQuery || exactMatch !== null;

  const handlePickExisting = useCallback(
    (r: RecipientSummary) => {
      Keyboard.dismiss();
      onSelect({
        displayName: r.displayName,
        categoryId: direction === "credit" ? r.creditCategoryId : r.categoryId,
        isExisting: true,
      });
    },
    [onSelect, direction]
  );

  const keyExtractor = useCallback((item: RecipientSummary) => String(item.id), []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<RecipientSummary>) => (
      <RecipientRowItem
        item={item}
        direction={direction}
        onPick={handlePickExisting}
      />
    ),
    [direction, handlePickExisting]
  );

  const handleCreateNew = () => {
    if (!trimmed) {
      return;
    }
    Keyboard.dismiss();
    onSelect({
      displayName: trimmed,
      categoryId: null,
      isExisting: false,
    });
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      onDismissed={handleDismissed}
      backdropAccessibilityLabel="Close recipient picker"
      backdropRef={backdropRef}
      onBackdropLayout={handleBackdropLayout}
      sheetStyle={[
        styles.panel,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 22),
        },
      ]}
    >
      <View
        style={[
          styles.handle,
          {
            backgroundColor: colors.borderStrong,
            borderRadius: radii.pill,
          },
        ]}
      />

          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>
              {direction === "credit" ? "Select Sender" : "Select Recipient"}
            </Text>
            <Pressable
              onPress={handleClose}
              accessibilityLabel="Close recipient picker"
              style={({ pressed }) => [
                styles.closeBtn,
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
          </View>

          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.separator,
                borderRadius: radii.md,
              },
            ]}
          >
            <SearchIcon size={15} color={colors.textTertiary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search or add new name..."
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={
                trimmed
                  ? () => {
                    if (exactMatch) {
                      handlePickExisting(exactMatch);
                    } else {
                      handleCreateNew();
                    }
                  }
                  : undefined
              }
              style={[styles.searchInput, { color: colors.text }]}
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => setQuery("")}
                accessibilityLabel="Clear search"
                hitSlop={8}
              >
                <CloseIcon size={13} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {!trimmed && frequentRecipients.length > 0 ? (
            <View>
              <SectionLabel tight style={styles.sectionLabel}>
                Frequent
              </SectionLabel>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.freqRow}
              >
                {frequentRecipients.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => handlePickExisting(r)}
                    style={({ pressed }) => [
                      styles.freqPill,
                      {
                        backgroundColor: pressed
                          ? colors.borderStrong
                          : colors.surface,
                        borderColor: colors.separator,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.freqAvatar,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.separator,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.freqAvatarText, { color: colors.text }]}
                      >
                        {(r.displayName[0] || "?").toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[styles.freqName, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {r.displayName}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <SectionLabel tight={Boolean(trimmed) || frequentRecipients.length === 0}>
            {trimmed ? "Matches" : "Recent"}
          </SectionLabel>

          {trimmed && !hasExactMatch ? (
            <Pressable
              onPress={handleCreateNew}
              style={({ pressed }) => [
                styles.createRow,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent,
                  borderRadius: radii.md,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                style={[styles.createTitle, { color: colors.accent }]}
                numberOfLines={1}
              >
                + Add "{trimmed}"
              </Text>
              <Text style={[styles.createBadge, { color: colors.accent }]}>
                New
              </Text>
            </Pressable>
          ) : null}

          <FlatList
            data={recentRecipients}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={14}
            maxToRenderPerBatch={12}
            windowSize={7}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: keyboardOverlap > 0 ? keyboardOverlap + 16 : 16,
            }}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  {trimmed
                    ? `No matching saved ${partyNoun}. Tap above to add.`
                    : `No saved ${partyNoun} yet. Type a name above to add one.`}
                </Text>
              </View>
            }
          />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  panel: {
    height: "84%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  handle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    marginBottom: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 16,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  sectionLabel: {
    marginTop: 10,
  },
  freqRow: {
    gap: 8,
    paddingBottom: 4,
  },
  freqPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 11,
  },
  freqAvatar: {
    width: 22,
    height: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  freqAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 10,
  },
  freqName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    maxWidth: 130,
  },
  createRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
    gap: 8,
  },
  createTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    flexShrink: 1,
  },
  createBadge: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  avatar: {
    width: 26,
    height: 26,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  rowMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 1,
  },
  rowMetaText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    flexShrink: 1,
  },
  rowCount: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    fontVariant: ["tabular-nums"],
  },
  emptyBox: {
    paddingVertical: 20,
    alignItems: "center",
  },
  emptyText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    textAlign: "center",
  },
});
