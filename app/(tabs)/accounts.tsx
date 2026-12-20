import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getFloatingNavBottomPadding } from "@/components/BottomNav";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";

import {
  AccountLogo,
  ChevronIcon,
  PillButton,
  SegmentedControl,
  SurfaceCard,
  TransferIcon,
  type SegmentOption,
} from "@/components/ui";
import {
  computeAccountSummaries,
  getAvailableMonths,
} from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatCompactInr,
  formatMaskedCurrency,
  formatMinorCurrency,
} from "@/utils/formatters";

export default function AccountsScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const transactions = useTransactionStore((s) => s.transactions);
  const accounts = useTransactionStore((s) => s.accounts);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const refresh = useTransactionStore((s) => s.refresh);

  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setClockTick(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  const handleRefresh = useCallback(() => {
    setClockTick(Date.now());
    refresh();
  }, [refresh]);

  const months = useMemo(
    () => getAvailableMonths(transactions, clockTick),
    [transactions, clockTick]
  );

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(
    () => months[0]?.key ?? "all"
  );

  useEffect(() => {
    if (
      selectedPeriodKey !== "all" &&
      months.length > 0 &&
      !months.some((m) => m.key === selectedPeriodKey)
    ) {
      setSelectedPeriodKey(months[0].key);
    }
  }, [months, selectedPeriodKey]);

  const periodOptions = useMemo<readonly SegmentOption<string>[]>(
    () => [
      { value: "all", label: "All Time" },
      ...[...months].reverse().map((m) => ({ value: m.key, label: m.label })),
    ],
    [months]
  );

  const selectedMonth = useMemo(() => {
    if (selectedPeriodKey === "all") {
      return null;
    }
    return months.find((m) => m.key === selectedPeriodKey) ?? months[0] ?? null;
  }, [months, selectedPeriodKey]);

  const activePeriodValue =
    selectedPeriodKey === "all" ? "all" : (selectedMonth?.key ?? "all");

  const accountSummary = useMemo(
    () => computeAccountSummaries(transactions, accounts, selectedMonth),
    [transactions, accounts, selectedMonth]
  );

  return (
    <View
      style={[
        styles.safeArea,
        { backgroundColor: colors.bg, paddingTop: headerHeight },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: Math.max(
              spacing.screenBottom,
              getFloatingNavBottomPadding(insets.bottom)
            ),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <SegmentedControl
          options={periodOptions}
          value={activePeriodValue}
          onChange={setSelectedPeriodKey}
          scrollable={periodOptions.length > 3}
          initialScrollPosition="end"
          style={styles.periodSegment}
        />

        {accountSummary.items.length === 0 ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={[typography.rowTitle, { color: colors.text }]}>
              No accounts configured
            </Text>
            <Text
              style={[
                typography.body,
                styles.emptyBody,
                { color: colors.textSecondary },
              ]}
            >
              Choose your payment methods and banks to track income and
              expenses per account.
            </Text>
            <PillButton
              label="Manage Accounts"
              variant="primary"
              size="md"
              onPress={() => router.push("/manage-accounts")}
            />
          </SurfaceCard>
        ) : (
          accountSummary.items.map((item) => {
            const countLabel =
              item.transactionCount === 0
                ? "No activity"
                : `${item.transactionCount} ${
                    item.transactionCount === 1 ? "transaction" : "transactions"
                  }`;

            const incomeColor =
              item.totalCreditMinor > 0 && !hideAmounts
                ? colors.success
                : colors.text;
            const expenseColor =
              item.totalDebitMinor > 0 && !hideAmounts
                ? colors.danger
                : colors.text;
            const netFormatted = formatCompactInr(item.netMinor, {
              signed: true,
              compactThresholdRupees: 100000,
            });
            const netBadgeBg =
              hideAmounts || item.netMinor === 0
                ? colors.surface
                : item.netMinor > 0
                  ? colors.successSoft
                  : colors.dangerSoft;
            const netBadgeFg =
              hideAmounts || item.netMinor === 0
                ? colors.textSecondary
                : item.netMinor > 0
                  ? colors.success
                  : colors.danger;

            return (
              <Pressable
                key={item.account.toLowerCase()}
                onPress={() =>
                  router.push({
                    pathname: "/transactions",
                    params: selectedMonth
                      ? { account: item.account, month: selectedMonth.key }
                      : { account: item.account },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`View ${item.account} transactions`}
                style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
              >
                <SurfaceCard style={styles.accountCard}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <AccountLogo
                        name={item.account}
                        size={36}
                        shape="rounded"
                      />
                      <View style={styles.cardTitleText}>
                        <View style={styles.nameRow}>
                          <Text
                            style={[
                              typography.rowTitle,
                              styles.accountName,
                              { color: colors.text },
                            ]}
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
                            typography.rowSub,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {countLabel}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cardHeaderRight}>
                      {item.transactionCount > 0 ? (
                        <View
                          style={[
                            styles.netBadge,
                            {
                              backgroundColor: netBadgeBg,
                              borderRadius: radii.pill,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.netBadgeText,
                              { color: netBadgeFg },
                            ]}
                            numberOfLines={1}
                          >
                            {formatMaskedCurrency(netFormatted, hideAmounts)}
                          </Text>
                        </View>
                      ) : null}
                      <ChevronIcon
                        size={14}
                        color={colors.textTertiary}
                        direction="right"
                      />
                    </View>
                  </View>

                  <View
                    style={[
                      styles.metricsRow,
                      { borderTopColor: colors.separator },
                    ]}
                  >
                    <View style={styles.metricCol}>
                      <Text
                        style={[
                          typography.bentoCaption,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Income
                      </Text>
                      <Text
                        style={[styles.metricValue, { color: incomeColor }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        {formatMaskedCurrency(
                          formatMinorCurrency(item.totalCreditMinor),
                          hideAmounts
                        )}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.metricDivider,
                        { backgroundColor: colors.separator },
                      ]}
                    />

                    <View style={styles.metricCol}>
                      <Text
                        style={[
                          typography.bentoCaption,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Expense
                      </Text>
                      <Text
                        style={[styles.metricValue, { color: expenseColor }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        {formatMaskedCurrency(
                          formatMinorCurrency(item.totalDebitMinor),
                          hideAmounts
                        )}
                      </Text>
                    </View>
                  </View>

                  {item.transferCount > 0 ? (
                    <View
                      style={[
                        styles.transferRow,
                        { borderTopColor: colors.separator },
                      ]}
                    >
                      <View style={styles.transferLabelGroup}>
                        <TransferIcon size={13} color={colors.accent} />
                        <Text
                          style={[
                            typography.bentoCaption,
                            { color: colors.textSecondary },
                          ]}
                        >
                          Transfers
                        </Text>
                      </View>
                      <Text
                        style={[styles.transferValue, { color: colors.accent }]}
                        numberOfLines={1}
                      >
                        {hideAmounts
                          ? formatMaskedCurrency("", true)
                          : [
                              item.transferInMinor > 0
                                ? `In ${formatMinorCurrency(item.transferInMinor)}`
                                : null,
                              item.transferOutMinor > 0
                                ? `Out ${formatMinorCurrency(item.transferOutMinor)}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                      </Text>
                    </View>
                  ) : null}
                </SurfaceCard>
              </Pressable>
            );
          })
        )}

        <Pressable
          onPress={() => router.push("/manage-accounts")}
          accessibilityRole="button"
          accessibilityLabel="Manage Accounts"
          style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
        >
          <SurfaceCard soft style={styles.manageCard}>
            <View style={styles.manageRow}>
              <View style={styles.manageText}>
                <Text style={[typography.rowTitle, { color: colors.text }]}>
                  Manage Accounts
                </Text>
                <Text
                  style={[styles.manageSub, { color: colors.textSecondary }]}
                >
                  Add or remove payment methods and banks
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
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 4,
  },
  periodSegment: {
    marginTop: 4,
    marginBottom: 14,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  emptyBody: {
    textAlign: "center",
    marginBottom: 6,
  },
  accountCard: {
    paddingVertical: 14,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cardTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  cardTitleText: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  accountName: {
    flexShrink: 1,
  },
  otherPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  otherPillText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 11,
    lineHeight: 15,
  },
  cardHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  netBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  netBadgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 12,
  },
  metricCol: {
    flex: 1,
    gap: 2,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
  },
  metricValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    fontVariant: ["tabular-nums"],
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  transferLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  transferValue: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  manageCard: {
    marginTop: 4,
    paddingVertical: 14,
  },
  manageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  manageText: {
    flex: 1,
  },
  manageSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
});
