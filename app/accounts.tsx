import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  AccountLogo,
  AnimatedPaneTransition,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  ChevronIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
} from "@/components/ui";
import {
  computeAccountSummaries,
  getAvailableMonths,
} from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

type PeriodMode = "all" | "month";

const PERIOD_MODES: readonly { key: PeriodMode; label: string }[] = [
  { key: "all", label: "All time" },
  { key: "month", label: "Monthly" },
];

export default function AccountsScreen() {
  const { colors, isDark, radii } = useTheme();
  const transactions = useTransactionStore((s) => s.transactions);
  const accounts = useTransactionStore((s) => s.accounts);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const toggleHideAmounts = useTransactionStore((s) => s.toggleHideAmounts);
  const refresh = useTransactionStore((s) => s.refresh);

  const [clockTick, setClockTick] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setClockTick(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const navigatingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
    }, [])
  );

  const pushGuarded = useCallback((target: Href) => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    router.push(target);
  }, []);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const handleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      clearTimeout(refreshTimerRef.current);
    }
    setRefreshing(true);
    setClockTick(Date.now());
    refresh();
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      setRefreshing(false);
    }, 220);
  }, [refresh]);

  const months = useMemo(
    () => getAvailableMonths(transactions, clockTick),
    [transactions, clockTick]
  );

  const [periodMode, setPeriodMode] = useState<PeriodMode>("all");
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    () => months[0]?.key ?? ""
  );

  useEffect(() => {
    if (months.length > 0 && !months.some((m) => m.key === selectedMonthKey)) {
      setSelectedMonthKey(months[0].key);
    }
  }, [months, selectedMonthKey]);

  const activeMonth = useMemo(
    () => months.find((m) => m.key === selectedMonthKey) ?? months[0] ?? null,
    [months, selectedMonthKey]
  );

  const activeMonthIdx = activeMonth
    ? months.findIndex((m) => m.key === activeMonth.key)
    : -1;
  const canGoOlder = activeMonthIdx >= 0 && activeMonthIdx < months.length - 1;
  const canGoNewer = activeMonthIdx > 0;

  const selectedMonth = periodMode === "month" ? activeMonth : null;

  const accountSummary = useMemo(
    () => computeAccountSummaries(transactions, accounts, selectedMonth),
    [transactions, accounts, selectedMonth]
  );

  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const heroLabel =
    periodMode === "month" && selectedMonth
      ? `Net flow · ${selectedMonth.label}`
      : "Total net · All time";
  const heroFormatted = formatTrimmedCurrency(accountSummary.netMinor);
  const incomeFormatted = formatTrimmedCurrency(
    accountSummary.totalCreditMinor
  );
  const spendingFormatted = formatTrimmedCurrency(
    accountSummary.totalDebitMinor
  );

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
            Accounts
          </Text>
        </View>

        <Pressable
          onPress={toggleHideAmounts}
          accessibilityRole="button"
          accessibilityLabel={hideAmounts ? "Show amounts" : "Hide amounts"}
          accessibilityState={{ selected: hideAmounts }}
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          {hideAmounts ? (
            <EyeOffIcon size={20} color={colors.textSecondary} />
          ) : (
            <EyeIcon size={20} color={colors.text} />
          )}
        </Pressable>
      </View>

      {/* 2-Pill Period Toggle */}
      <View style={[styles.subTabsRow, { backgroundColor: colors.canvas }]}>
        {PERIOD_MODES.map((mode) => {
          const isActive = periodMode === mode.key;
          return (
            <Pressable
              key={mode.key}
              onPress={() => setPeriodMode(mode.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={({ pressed }) => [
                styles.subTabPill,
                {
                  borderRadius: radii.pill,
                  backgroundColor: isActive ? colors.inkIsland : "transparent",
                  borderWidth: isActive && isDark ? 1 : 0,
                  borderColor: colors.inkIslandBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.subTabText,
                  {
                    color: isActive
                      ? colors.inkIslandText
                      : colors.textSecondary,
                    fontFamily: isActive
                      ? FONT_FAMILY.semiBold
                      : FONT_FAMILY.medium,
                  },
                ]}
              >
                {mode.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.text]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <AnimatedPaneTransition
          transitionKey={periodMode}
          orderIndex={periodMode === "all" ? 0 : 1}
          distance={14}
        >
        {/* Hero Balance Card */}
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
          <View style={styles.heroHead}>
            <Text
              style={[styles.heroLabel, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {heroLabel}
            </Text>

            {periodMode === "month" && activeMonth ? (
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => {
                    if (canGoOlder) {
                      setSelectedMonthKey(months[activeMonthIdx + 1].key);
                    }
                  }}
                  disabled={!canGoOlder}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Previous month"
                  accessibilityState={{ disabled: !canGoOlder }}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.pill,
                      opacity: !canGoOlder ? 0.3 : pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <ChevronIcon
                    size={12}
                    color={colors.text}
                    direction="left"
                  />
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (canGoNewer) {
                      setSelectedMonthKey(months[activeMonthIdx - 1].key);
                    }
                  }}
                  disabled={!canGoNewer}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Next month"
                  accessibilityState={{ disabled: !canGoNewer }}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.pill,
                      opacity: !canGoNewer ? 0.3 : pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <ChevronIcon
                    size={12}
                    color={colors.text}
                    direction="right"
                  />
                </Pressable>
              </View>
            ) : null}
          </View>

          <Text
            style={[styles.heroAmount, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {formatMaskedCurrency(heroFormatted, hideAmounts)}
          </Text>

          {/* Nested Flow Pod */}
          <View
            style={[
              styles.flowPill,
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
                  size={18}
                  color={colors.flowPodIconFg}
                  strokeWidth={2.2}
                />
              </View>
              <View style={styles.flowMeta}>
                <Text
                  style={[styles.flowLabel, { color: colors.flowPodMuted }]}
                  numberOfLines={1}
                >
                  Income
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
                  size={18}
                  color={colors.flowPodIconFg}
                  strokeWidth={2.2}
                />
              </View>
              <View style={styles.flowMeta}>
                <Text
                  style={[styles.flowLabel, { color: colors.flowPodMuted }]}
                  numberOfLines={1}
                >
                  Spending
                </Text>
                <Text
                  style={[styles.flowValue, { color: colors.flowPodText }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMaskedCurrency(spendingFormatted, hideAmounts)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Unified Accounts Card */}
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
          <View style={styles.sectionCardHead}>
            <Text style={[styles.sectionCardTitle, { color: colors.text }]}>
              Your accounts
            </Text>
            <Text
              style={[styles.sectionCardMeta, { color: colors.textSecondary }]}
            >
              {`${accountSummary.items.length}`}
            </Text>
          </View>

          {accountSummary.items.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No accounts configured
              </Text>
              <Text
                style={[styles.emptySub, { color: colors.textSecondary }]}
              >
                Choose your payment methods and banks to track income and
                expenses per account.
              </Text>
              <Pressable
                onPress={() => pushGuarded("/manage-accounts")}
                accessibilityRole="button"
                accessibilityLabel="Manage Accounts"
                style={({ pressed }) => [
                  styles.emptyCta,
                  {
                    backgroundColor: colors.inkIsland,
                    borderRadius: radii.pill,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.inkIslandBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.emptyCtaText,
                    { color: colors.inkIslandText },
                  ]}
                >
                  Manage Accounts
                </Text>
              </Pressable>
            </View>
          ) : (
            accountSummary.items.map((item, idx) => {
              const isEmpty = item.transactionCount === 0;
              const isFirst = idx === 0;
              const isLast = idx === accountSummary.items.length - 1;
              const netFormatted = formatTrimmedCurrency(item.netMinor);

              const subtitle = isEmpty
                ? "No activity"
                : hideAmounts
                  ? `${item.transactionCount} ${
                      item.transactionCount === 1
                        ? "transaction"
                        : "transactions"
                    }`
                  : [
                      item.totalCreditMinor > 0
                        ? `In ${formatTrimmedCurrency(item.totalCreditMinor)}`
                        : null,
                      item.totalDebitMinor > 0
                        ? `Out ${formatTrimmedCurrency(item.totalDebitMinor)}`
                        : null,
                      item.transferCount > 0
                        ? `Transfer ${formatTrimmedCurrency(
                            item.transferInMinor + item.transferOutMinor
                          )}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");

              return (
                <Pressable
                  key={item.account.toLowerCase()}
                  onPress={
                    isEmpty
                      ? () =>
                          pushGuarded({
                            pathname: "/transaction-form",
                            params: { direction: "debit" },
                          })
                      : () =>
                          pushGuarded({
                            pathname: "/transactions",
                            params: selectedMonth
                              ? {
                                  account: item.account,
                                  month: selectedMonth.key,
                                }
                              : { account: item.account },
                          })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEmpty
                      ? `${item.account}, no activity. Add transaction`
                      : `View ${item.account} transactions, ${
                          hideAmounts ? "amount hidden" : netFormatted
                        }`
                  }
                  style={({ pressed }) => [
                    styles.acctRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    isFirst && styles.acctRowFirst,
                    isLast && styles.acctRowLast,
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <View style={styles.acctLeft}>
                    <AccountLogo
                      name={item.account}
                      size={36}
                      shape="rounded"
                    />
                    <View style={styles.acctTextCol}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[styles.acctName, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {item.account}
                        </Text>
                        {!item.isOwned ? (
                          <View
                            style={[
                              styles.otherPill,
                              {
                                backgroundColor: colors.surface,
                                borderRadius: radii.pill,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.otherPillText,
                                { color: colors.textSecondary },
                              ]}
                            >
                              Other
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.acctSub,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {subtitle}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.acctRight}>
                    {isEmpty ? (
                      <>
                        <View
                          style={[
                            styles.addGreenPill,
                            {
                              backgroundColor: colors.accentGreen,
                              borderRadius: radii.pill,
                            },
                          ]}
                        >
                          <Text style={[styles.addGreenText, { color: colors.onAccentGreen }]}>Add</Text>
                        </View>
                        <ChevronIcon
                          size={14}
                          color={colors.textTertiary}
                          direction="right"
                        />
                      </>
                    ) : (
                      <>
                        <Text
                          style={[styles.acctVal, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {formatMaskedCurrency(netFormatted, hideAmounts)}
                        </Text>
                        <ChevronIcon
                          size={14}
                          color={colors.textTertiary}
                          direction="right"
                        />
                      </>
                    )}
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        {accountSummary.items.length > 0 ? (
          <Pressable
            onPress={() => pushGuarded("/manage-accounts")}
            accessibilityRole="button"
            accessibilityLabel="Add or manage accounts"
            style={({ pressed }) => [
              styles.manageCard,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.manageIconCircle,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <PlusIcon size={18} color={colors.text} strokeWidth={2} />
            </View>
            <View style={styles.manageTextCol}>
              <Text style={[styles.manageTitle, { color: colors.text }]}>
                Add or manage accounts
              </Text>
              <Text
                style={[styles.manageSub, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                Payment apps, banks &amp; custom accounts
              </Text>
            </View>
            <ChevronIcon
              size={14}
              color={colors.textTertiary}
              direction="right"
            />
          </Pressable>
        ) : null}
        </AnimatedPaneTransition>
      </ScrollView>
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
  subTabsRow: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  subTabPill: {
    height: 36,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  subTabText: {
    fontSize: 14,
    lineHeight: 18,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 28,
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
    marginBottom: 14,
  },
  heroHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 30,
    paddingLeft: 2,
  },
  heroLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 18,
    flexShrink: 1,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  heroAmount: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -1.5,
    fontVariant: ["tabular-nums"],
    paddingLeft: 2,
    marginTop: 2,
  },
  flowPill: {
    borderRadius: 22,
    borderCurve: "continuous",
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginTop: 18,
    flexDirection: "row",
    gap: 10,
  },
  flowItem: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 2,
  },
  flowCircle: {
    width: 40,
    height: 40,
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
    fontSize: 12,
    lineHeight: 15,
  },
  flowValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 20,
    letterSpacing: -0.3,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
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
  sectionCardMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  manageCard: {
    marginTop: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  manageIconCircle: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  manageTextCol: {
    flex: 1,
    minWidth: 0,
  },
  manageTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  manageSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  acctRow: {
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  acctRowFirst: {
    paddingTop: 4,
  },
  acctRowLast: {
    paddingBottom: 6,
  },
  acctLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  acctTextCol: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  acctName: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  otherPill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    flexShrink: 0,
  },
  otherPillText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 10.5,
    lineHeight: 14,
  },
  acctSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  acctRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  acctVal: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
  },
  addGreenPill: {
    height: 26,
    paddingHorizontal: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  addGreenText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  emptySub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 4,
  },
  emptyCta: {
    height: 38,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCtaText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
  },
});
