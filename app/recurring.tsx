import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  BottomSheetModal,
  CategoryBadge,
  PlusIcon,
  RepeatIcon,
  useConfirmDialog,
} from "@/components/ui";
import type { RecurringPaymentWithDetails } from "@/data/db/types";
import {
  computeRecurringSummary,
  formatDueCountdown,
  formatIntervalLabel,
  formatPayDateLabel,
  isPaidForCurrentCycle,
  sortRecurringPayments,
} from "@/features/recurring/recurringService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export default function RecurringScreen() {
  const { colors, isDark, radii } = useTheme();
  const { confirm } = useConfirmDialog();
  const insets = useSafeAreaInsets();
  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  const recurringPayments = useTransactionStore((s) => s.recurringPayments);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const logRecurringPaymentNow = useTransactionStore(
    (s) => s.logRecurringPaymentNow
  );
  const setRecurringPaymentPaused = useTransactionStore(
    (s) => s.setRecurringPaymentPaused
  );
  const removeRecurringPayment = useTransactionStore(
    (s) => s.removeRecurringPayment
  );

  const [clockTick, setClockTick] = useState(() => Date.now());
  const [selectedItem, setSelectedItem] =
    useState<RecurringPaymentWithDetails | null>(null);
  const navigatingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
      setClockTick(Date.now());
    }, [])
  );

  const pushGuarded = useCallback((href: Parameters<typeof router.push>[0]) => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    router.push(href);
  }, []);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const handleAdd = useCallback(() => {
    pushGuarded("/recurring-form");
  }, [pushGuarded]);

  const summary = useMemo(
    () => computeRecurringSummary(recurringPayments, clockTick),
    [recurringPayments, clockTick]
  );

  const sortedItems = useMemo(
    () => sortRecurringPayments(recurringPayments, clockTick),
    [recurringPayments, clockTick]
  );

  const shortMonth = SHORT_MONTHS[new Date(clockTick).getMonth()] ?? "";
  const netFormatted = formatTrimmedCurrency(summary.monthlyNetMinor);
  const incomeFormatted = formatTrimmedCurrency(summary.monthlyIncomeMinor);
  const expenseFormatted = formatTrimmedCurrency(summary.monthlyExpenseMinor);

  const activeSheetItem = useMemo(() => {
    if (!selectedItem) {
      return null;
    }
    return (
      recurringPayments.find((r) => r.id === selectedItem.id) ?? selectedItem
    );
  }, [selectedItem, recurringPayments]);

  const handleCloseSheet = useCallback(() => {
    setSelectedItem(null);
  }, []);

  const handleMarkPaid = useCallback(() => {
    if (!activeSheetItem) {
      return;
    }
    const targetId = activeSheetItem.id;
    setSelectedItem(null);
    logRecurringPaymentNow(targetId);
  }, [activeSheetItem, logRecurringPaymentNow]);

  const handleEditSelected = useCallback(() => {
    if (!activeSheetItem) {
      return;
    }
    const targetId = activeSheetItem.id;
    setSelectedItem(null);
    pushGuarded({
      pathname: "/recurring-form",
      params: { id: String(targetId) },
    });
  }, [activeSheetItem, pushGuarded]);

  const handleTogglePause = useCallback(() => {
    if (!activeSheetItem) {
      return;
    }
    const targetId = activeSheetItem.id;
    const nextPaused = !activeSheetItem.isPaused;
    setSelectedItem(null);
    setRecurringPaymentPaused(targetId, nextPaused);
  }, [activeSheetItem, setRecurringPaymentPaused]);

  const handleDeleteSelected = useCallback(() => {
    if (!activeSheetItem) {
      return;
    }
    const target = activeSheetItem;
    setSelectedItem(null);
    confirm({
      title: `Delete "${target.name}"?`,
      message:
        "Remove this recurring payment from your schedule? Past logged transactions are kept.",
      actions: [
        { label: "Cancel", tone: "cancel" },
        {
          label: "Delete",
          tone: "danger",
          onPress: () => {
            removeRecurringPayment(target.id);
          },
        },
      ],
    });
  }, [activeSheetItem, confirm, removeRecurringPayment]);

  const sheetIsPaid = activeSheetItem
    ? isPaidForCurrentCycle(activeSheetItem, clockTick)
    : false;
  const sheetSubtitle = activeSheetItem
    ? [
        formatMaskedCurrency(
          `${activeSheetItem.direction === "credit" ? "+" : ""}${formatTrimmedCurrency(
            activeSheetItem.amountMinor,
            activeSheetItem.currency
          )}`,
          hideAmounts
        ),
        formatPayDateLabel(activeSheetItem),
        formatIntervalLabel(activeSheetItem.interval),
        activeSheetItem.account,
        activeSheetItem.categoryName,
        activeSheetItem.note,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const tonalBg = isDark ? colors.surface : colors.separator;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.root, { backgroundColor: colors.canvas }]}
    >
      {/* Centered Header Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Recurring
          </Text>
        </View>

        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
      >
        {/* Summary Hero Card (flowPod style) */}
        <View
          style={[
            styles.heroCard,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
            {`Net recurring · ${shortMonth}`}
          </Text>
          <Text
            style={[styles.heroAmount, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {formatMaskedCurrency(netFormatted, hideAmounts)}
          </Text>

          <View
            style={[
              styles.flowPod,
              {
                backgroundColor: colors.flowPodBg,
                borderColor: colors.flowPodBorder,
                borderWidth: isDark ? 1 : 0,
              },
            ]}
          >
            <View style={styles.flowItem}>
              <View
                style={[
                  styles.flowCircle,
                  {
                    backgroundColor: colors.flowPodIconBg,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <ArrowDownIcon
                  size={17}
                  color={colors.flowPodIconFg}
                  strokeWidth={2.2}
                />
              </View>
              <View style={styles.flowMeta}>
                <Text
                  style={[styles.flowLabel, { color: colors.flowPodMuted }]}
                  numberOfLines={1}
                >
                  Income / mo
                </Text>
                <Text
                  style={[styles.flowValue, { color: colors.flowPodText }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMaskedCurrency(incomeFormatted, hideAmounts)}
                </Text>
              </View>
            </View>

            <View style={styles.flowItem}>
              <View
                style={[
                  styles.flowCircle,
                  {
                    backgroundColor: colors.flowPodIconBg,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <ArrowUpIcon
                  size={17}
                  color={colors.flowPodIconFg}
                  strokeWidth={2.2}
                />
              </View>
              <View style={styles.flowMeta}>
                <Text
                  style={[styles.flowLabel, { color: colors.flowPodMuted }]}
                  numberOfLines={1}
                >
                  Bills / mo
                </Text>
                <Text
                  style={[styles.flowValue, { color: colors.flowPodText }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMaskedCurrency(expenseFormatted, hideAmounts)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Add Button (underSummary placement) */}
        <Pressable
          onPress={handleAdd}
          accessibilityRole="button"
          accessibilityLabel="Add recurring payment"
          style={({ pressed }) => [
            styles.addPrimaryBtn,
            {
              backgroundColor: colors.inkIsland,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <PlusIcon size={17} color={colors.inkIslandText} strokeWidth={2.4} />
          <Text
            style={[
              styles.addPrimaryBtnText,
              { color: colors.inkIslandText },
            ]}
          >
            Add recurring payment
          </Text>
        </Pressable>

        {/* Scheduled List Card (countdown row style, no filter tabs) */}
        <View
          style={[
            styles.sectionCard,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          {sortedItems.length === 0 ? (
            <View style={styles.emptyState}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: tonalBg, borderRadius: radii.pill },
                ]}
              >
                <RepeatIcon
                  size={22}
                  color={colors.textSecondary}
                  strokeWidth={1.9}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No recurring payments
              </Text>
              <Text
                style={[styles.emptySub, { color: colors.textSecondary }]}
              >
                Track rent, bills, subscriptions, or salary so you always know
                what’s due each month.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.sectionCardHead}>
                <Text
                  style={[styles.sectionCardTitle, { color: colors.text }]}
                >
                  Scheduled
                </Text>
                <Text
                  style={[
                    styles.sectionCardCount,
                    { color: colors.textSecondary },
                  ]}
                >
                  {sortedItems.length}{" "}
                  {sortedItems.length === 1 ? "item" : "items"}
                </Text>
              </View>

              {sortedItems.map((item, idx) => {
                const isCredit = item.direction === "credit";
                const countdown = formatDueCountdown(item, clockTick);
                const rawAmount = formatTrimmedCurrency(
                  item.amountMinor,
                  item.currency
                );
                const amountDisplay = formatMaskedCurrency(
                  isCredit ? `+${rawAmount}` : rawAmount,
                  hideAmounts
                );
                const subParts = [
                  formatPayDateLabel(item),
                  formatIntervalLabel(item.interval),
                ];
                if (item.categoryName) {
                  subParts.push(item.categoryName);
                }
                if (item.autoLog) {
                  subParts.push("Auto-log");
                }
                const subtitle = subParts.join(" · ");

                const chipBg =
                  countdown.tone === "paid"
                    ? colors.accentGreenSoft
                    : countdown.tone === "dueSoon"
                      ? colors.warningSoft
                      : tonalBg;
                const chipFg =
                  countdown.tone === "paid"
                    ? colors.accentGreen
                    : countdown.tone === "dueSoon"
                      ? colors.warning
                      : colors.textSecondary;

                const hasCategoryIcon = Boolean(item.categoryIcon);

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedItem(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name}, ${amountDisplay}, ${subtitle}, ${countdown.label}`}
                    style={({ pressed }) => [
                      styles.row,
                      idx === 0 && styles.rowFirst,
                      idx === sortedItems.length - 1 && styles.rowLast,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.separator,
                      },
                      item.isPaused && styles.rowPaused,
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View style={styles.rowLeft}>
                      {hasCategoryIcon ? (
                        <CategoryBadge
                          icon={item.categoryIcon}
                          color={item.categoryColor}
                          size={38}
                        />
                      ) : (
                        <View
                          style={[
                            styles.rowBadge,
                            { backgroundColor: colors.surface },
                          ]}
                        >
                          <Text
                            style={[
                              styles.rowMonogram,
                              { color: colors.text },
                            ]}
                          >
                            {item.name.slice(0, 1).toUpperCase()}
                          </Text>
                        </View>
                      )}

                      <View style={styles.rowMeta}>
                        <Text
                          style={[styles.rowTitle, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text
                          style={[
                            styles.rowSub,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {subtitle}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rowRight}>
                      <Text
                        style={[
                          styles.rowAmount,
                          {
                            color: isCredit ? colors.accentGreen : colors.text,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {amountDisplay}
                      </Text>
                      <View
                        style={[
                          styles.countdownPill,
                          {
                            backgroundColor: chipBg,
                            borderRadius: radii.pill,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.countdownText,
                            { color: chipFg },
                          ]}
                        >
                          {countdown.label}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </>
          )}
        </View>
      </ScrollView>

      {/* Item Quick Actions Bottom Sheet */}
      <BottomSheetModal
        visible={selectedItem !== null}
        onClose={handleCloseSheet}
        backdropAccessibilityLabel="Close recurring payment actions"
        sheetStyle={[
          styles.sheet,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.separator,
            paddingBottom: Math.max(insets.bottom, 22),
          },
        ]}
      >
        <View
          style={[
            styles.sheetHandle,
            { backgroundColor: colors.borderStrong, borderRadius: radii.pill },
          ]}
        />

        {activeSheetItem ? (
          <View style={styles.sheetContent}>
            <View style={styles.sheetHeader}>
              <Text
                style={[styles.sheetTitle, { color: colors.text }]}
                numberOfLines={1}
              >
                {activeSheetItem.name}
              </Text>
              <Text
                style={[styles.sheetSub, { color: colors.textSecondary }]}
                numberOfLines={2}
              >
                {sheetSubtitle}
              </Text>
            </View>

            <Pressable
              onPress={handleMarkPaid}
              accessibilityRole="button"
              accessibilityLabel={
                sheetIsPaid ? "Log again into history" : "Mark paid and log now"
              }
              style={({ pressed }) => [
                styles.sheetAction,
                {
                  backgroundColor: colors.inkIsland,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetActionPrimaryText,
                  { color: colors.inkIslandText },
                ]}
              >
                {sheetIsPaid
                  ? "Log again into history"
                  : "Mark paid & log now"}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleEditSelected}
              accessibilityRole="button"
              accessibilityLabel="Edit details"
              style={({ pressed }) => [
                styles.sheetAction,
                {
                  backgroundColor: pressed ? colors.borderStrong : tonalBg,
                },
              ]}
            >
              <Text
                style={[styles.sheetActionText, { color: colors.text }]}
              >
                Edit details
              </Text>
            </Pressable>

            <Pressable
              onPress={handleTogglePause}
              accessibilityRole="button"
              accessibilityLabel={
                activeSheetItem.isPaused
                  ? "Resume recurring"
                  : "Pause recurring"
              }
              style={({ pressed }) => [
                styles.sheetAction,
                {
                  backgroundColor: pressed ? colors.borderStrong : tonalBg,
                },
              ]}
            >
              <Text
                style={[styles.sheetActionText, { color: colors.text }]}
              >
                {activeSheetItem.isPaused
                  ? "Resume recurring"
                  : "Pause recurring"}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDeleteSelected}
              accessibilityRole="button"
              accessibilityLabel="Delete recurring payment"
              style={({ pressed }) => [
                styles.sheetAction,
                {
                  backgroundColor: colors.dangerSoft,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[styles.sheetActionDangerText, { color: colors.danger }]}
              >
                Delete
              </Text>
            </Pressable>
          </View>
        ) : null}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    minHeight: 54,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  topBarBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  topBarSpacer: {
    width: 44,
    height: 44,
    flexShrink: 0,
  },
  topBarCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  topBarTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  heroCard: {
    borderRadius: 26,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingTop: 20,
    paddingHorizontal: 18,
    paddingBottom: 16,
    marginBottom: 12,
  },
  heroLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 18,
    marginBottom: 4,
  },
  heroAmount: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -1.4,
    fontVariant: ["tabular-nums"],
  },
  flowPod: {
    borderRadius: 22,
    borderCurve: "continuous",
    paddingVertical: 15,
    paddingHorizontal: 14,
    marginTop: 16,
    flexDirection: "row",
    gap: 10,
  },
  flowItem: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  flowCircle: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  flowMeta: {
    flex: 1,
    minWidth: 0,
  },
  flowLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    lineHeight: 15,
  },
  flowValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.3,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  addPrimaryBtn: {
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 14,
  },
  addPrimaryBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  sectionCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  sectionCardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sectionCardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  sectionCardCount: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  emptyState: {
    paddingVertical: 30,
    paddingHorizontal: 16,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 21,
  },
  emptySub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    maxWidth: 250,
  },
  row: {
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowFirst: {
    paddingTop: 6,
  },
  rowLast: {
    paddingBottom: 6,
  },
  rowPaused: {
    opacity: 0.55,
  },
  rowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowMonogram: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  rowMeta: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  rowRight: {
    alignItems: "flex-end",
    gap: 4,
    flexShrink: 0,
  },
  rowAmount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
  },
  countdownPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countdownText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10.5,
    lineHeight: 14,
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetContent: {
    gap: 10,
  },
  sheetHeader: {
    marginBottom: 4,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  sheetSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  sheetAction: {
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetActionPrimaryText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
  },
  sheetActionText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
  },
  sheetActionDangerText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
  },
});
