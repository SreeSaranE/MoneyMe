import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { HomeTransactionRow } from "@/components/home/HomeTransactionRow";
import {
  AccountLogo,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  NumberFlowText,
  RepeatIcon,
  TransferIcon,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import type {
  AccountSummaryItem,
  MonthlySummary,
} from "@/features/analytics/summaryService";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatMinorCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

export interface HomeOverviewPaneProps {
  monthSummary: MonthlySummary;
  accountItems: readonly AccountSummaryItem[];
  recentTransactions: readonly TransactionWithDetails[];
  hideAmounts: boolean;
  onOpenSummary: () => void;
  onOpenIncome: () => void;
  onOpenSpending: () => void;
  onOpenAllTransactions: () => void;
  onOpenAccounts: () => void;
  onOpenAccountTransactions: (accountName: string) => void;
  onAddExpense: () => void;
  onAddIncome: () => void;
  onAddTransfer: () => void;
  recurringActiveCount: number;
  recurringNextDueHint: string | null;
  onOpenRecurring: () => void;
  onOpenManageAccounts: () => void;
  onEditTransaction: (tx: TransactionWithDetails) => void;
  onQuickCategorize: (tx: TransactionWithDetails) => void;
}

export function HomeOverviewPane({
  monthSummary,
  accountItems,
  recentTransactions,
  hideAmounts,
  onOpenSummary,
  onOpenIncome,
  onOpenSpending,
  onOpenAllTransactions,
  onOpenAccounts,
  onOpenAccountTransactions,
  onAddExpense,
  onAddIncome,
  onAddTransfer,
  recurringActiveCount,
  recurringNextDueHint,
  onOpenRecurring,
  onOpenManageAccounts,
  onEditTransaction,
  onQuickCategorize,
}: HomeOverviewPaneProps) {
  const { colors, isDark, radii } = useTheme();
  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);

  const shortMonth = monthSummary.month.label.split(" ")[0] ?? monthSummary.month.label;
  const heroFormatted = formatTrimmedCurrency(monthSummary.netMinor);
  const incomeFormatted = formatTrimmedCurrency(monthSummary.totalCreditMinor);
  const spendingFormatted = formatTrimmedCurrency(monthSummary.totalDebitMinor);

  const visibleAccounts = accountItems;
  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  const handleToggleAccount = (accountName: string) => {
    setExpandedAccount((prev) => (prev === accountName ? null : accountName));
  };

  return (
    <View>
      {/* Hero Card */}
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
        <Pressable
          onPress={onOpenSummary}
          accessibilityRole="button"
          accessibilityLabel={`Net flow for ${monthSummary.month.label}, ${
            hideAmounts
              ? "amount hidden"
              : formatMinorCurrency(monthSummary.netMinor)
          }. View summary`}
          style={({ pressed }) => [
            styles.heroTopPress,
            pressed && { opacity: 0.72 },
          ]}
        >
          <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
            {`Net flow · ${shortMonth}`}
          </Text>
          <NumberFlowText
            value={monthSummary.netMinor}
            formatted={heroFormatted}
            masked={hideAmounts}
            color={colors.text}
          />
        </Pressable>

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
          <Pressable
            onPress={onOpenIncome}
            accessibilityRole="button"
            accessibilityLabel={`Income ${
              hideAmounts ? "amount hidden" : incomeFormatted
            }. View income transactions`}
            style={({ pressed }) => [
              styles.flowItem,
              pressed && { opacity: 0.75 },
            ]}
          >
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
          </Pressable>

          <Pressable
            onPress={onOpenSpending}
            accessibilityRole="button"
            accessibilityLabel={`Spending ${
              hideAmounts ? "amount hidden" : spendingFormatted
            }. View spending transactions`}
            style={({ pressed }) => [
              styles.flowItem,
              pressed && { opacity: 0.75 },
            ]}
          >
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
          </Pressable>
        </View>
      </View>

      {/* Quick Action Strip */}
      <View style={styles.quickActionRow}>
        <Pressable
          onPress={onAddExpense}
          accessibilityRole="button"
          accessibilityLabel="Add Expense"
          style={({ pressed }) => [
            styles.quickActionPill,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
              borderRadius: radii.pill,
              opacity: pressed ? 0.76 : 1,
            },
          ]}
        >
          <ArrowUpIcon size={15} color={colors.text} strokeWidth={2.1} />
          <Text
            style={[styles.quickActionLabel, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            Expense
          </Text>
        </Pressable>

        <Pressable
          onPress={onAddIncome}
          accessibilityRole="button"
          accessibilityLabel="Add Income"
          style={({ pressed }) => [
            styles.quickActionPill,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
              borderRadius: radii.pill,
              opacity: pressed ? 0.76 : 1,
            },
          ]}
        >
          <ArrowDownIcon
            size={15}
            color={colors.accentGreen}
            strokeWidth={2.1}
          />
          <Text
            style={[styles.quickActionLabel, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            Income
          </Text>
        </Pressable>

        <Pressable
          onPress={onAddTransfer}
          accessibilityRole="button"
          accessibilityLabel="Add Self Transfer"
          style={({ pressed }) => [
            styles.quickActionPill,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
              borderRadius: radii.pill,
              opacity: pressed ? 0.76 : 1,
            },
          ]}
        >
          <TransferIcon size={15} color={colors.text} strokeWidth={2} />
          <Text
            style={[styles.quickActionLabel, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            Transfer
          </Text>
        </Pressable>
      </View>

      {/* Recurring Entry Bar (nextDue style) */}
      <Pressable
        onPress={onOpenRecurring}
        accessibilityRole="button"
        accessibilityLabel={`Recurring payments, ${recurringActiveCount} active${
          recurringNextDueHint ? `. ${recurringNextDueHint}` : ""
        }`}
        style={({ pressed }) => [
          styles.recurringEntry,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
            borderRadius: radii.pill,
            opacity: pressed ? 0.76 : 1,
          },
        ]}
      >
        <View style={styles.recurringEntryLeft}>
          <RepeatIcon size={16} color={colors.text} strokeWidth={2} />
          <View style={styles.recurringEntryText}>
            <Text
              style={[styles.recurringEntryTitle, { color: colors.text }]}
              numberOfLines={1}
            >
              Recurring
            </Text>
            <Text
              style={[
                styles.recurringEntryHint,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {recurringNextDueHint ?? "Schedule bills & salary"}
            </Text>
          </View>
        </View>
        <View style={styles.recurringEntryRight}>
          <View
            style={[
              styles.recurringCountBadge,
              {
                backgroundColor: isDark ? colors.surface : colors.separator,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text style={[styles.recurringCountText, { color: colors.text }]}>
              {recurringActiveCount}
            </Text>
          </View>
          <ChevronIcon
            size={12}
            color={colors.textTertiary}
            direction="right"
          />
        </View>
      </Pressable>

      {/* Accounts Card */}
      <View
        style={[
          styles.sectionCard,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
            marginBottom: 14,
          },
        ]}
      >
        <View style={styles.sectionCardHead}>
          <Text style={[styles.sectionCardTitle, { color: colors.text }]}>
            Accounts
          </Text>
          <Pressable
            onPress={onOpenAccounts}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Manage accounts"
            style={({ pressed }) => [
              styles.headerActionBtn,
              pressed && { opacity: 0.65 },
            ]}
          >
            <Text
              style={[styles.headerActionText, { color: colors.textSecondary }]}
            >
              Manage
            </Text>
            <ChevronIcon
              size={12}
              color={colors.textSecondary}
              direction="right"
            />
          </Pressable>
        </View>

        {visibleAccounts.length === 0 ? (
          <Pressable
            onPress={onOpenManageAccounts}
            accessibilityRole="button"
            accessibilityLabel="Add Account"
            style={({ pressed }) => [
              styles.acctRow,
              styles.acctRowFirst,
              styles.acctRowLast,
              pressed && { opacity: 0.72 },
            ]}
          >
            <View style={styles.acctLeft}>
              <AccountLogo name="GPay" size={28} shape="rounded" />
              <Text
                style={[styles.acctName, { color: colors.text }]}
                numberOfLines={1}
              >
                Add Account
              </Text>
            </View>
            <View style={styles.acctRight}>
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
              <ChevronIcon size={15} color={colors.text} direction="right" />
            </View>
          </Pressable>
        ) : (
          visibleAccounts.map((item, idx) => {
            const isEmpty = item.transactionCount === 0;
            const isExpanded = expandedAccount === item.account && !isEmpty;
            const isFirst = idx === 0;
            const isLast = idx === visibleAccounts.length - 1;
            const netFormatted = formatTrimmedCurrency(item.netMinor);
            const inFormatted = formatTrimmedCurrency(item.totalCreditMinor);
            const outFormatted = formatTrimmedCurrency(item.totalDebitMinor);
            const transferTotal = item.transferInMinor + item.transferOutMinor;
            const transferFormatted = formatTrimmedCurrency(transferTotal);

            return (
              <View
                key={item.account}
                style={
                  idx > 0
                    ? {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.separator,
                      }
                    : undefined
                }
              >
                <Pressable
                  onPress={
                    isEmpty
                      ? onAddExpense
                      : () => handleToggleAccount(item.account)
                  }
                  accessibilityRole="button"
                  accessibilityState={
                    isEmpty ? undefined : { expanded: isExpanded }
                  }
                  accessibilityLabel={
                    isEmpty
                      ? `${item.account}, no transactions. Add transaction`
                      : `${item.account}, ${
                          hideAmounts ? "amount hidden" : netFormatted
                        }`
                  }
                  style={({ pressed }) => [
                    styles.acctRow,
                    isFirst && styles.acctRowFirst,
                    isLast && !isExpanded && styles.acctRowLast,
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <View style={styles.acctLeft}>
                    <AccountLogo name={item.account} size={28} shape="rounded" />
                    <Text
                      style={[styles.acctName, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {item.account}
                    </Text>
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
                          size={15}
                          color={colors.text}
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
                        <View
                          style={
                            isExpanded
                              ? { transform: [{ rotate: "180deg" }] }
                              : undefined
                          }
                        >
                          <ChevronIcon
                            size={15}
                            color={colors.text}
                            direction="down"
                          />
                        </View>
                      </>
                    )}
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View
                    style={[
                      styles.acctExpand,
                      isLast && styles.acctExpandLast,
                      { borderTopColor: colors.separator },
                    ]}
                  >
                    <View style={styles.bdRow}>
                      <View style={styles.bdItem}>
                        <Text
                          style={[
                            styles.bdLabel,
                            { color: colors.textSecondary },
                          ]}
                        >
                          In
                        </Text>
                        <Text
                          style={[styles.bdVal, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {formatMaskedCurrency(inFormatted, hideAmounts)}
                        </Text>
                      </View>
                      <View style={styles.bdItem}>
                        <Text
                          style={[
                            styles.bdLabel,
                            { color: colors.textSecondary },
                          ]}
                        >
                          Out
                        </Text>
                        <Text
                          style={[styles.bdVal, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {formatMaskedCurrency(outFormatted, hideAmounts)}
                        </Text>
                      </View>
                      <View style={styles.bdItem}>
                        <Text
                          style={[
                            styles.bdLabel,
                            { color: colors.textSecondary },
                          ]}
                        >
                          Transfers
                        </Text>
                        <Text
                          style={[styles.bdVal, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {formatMaskedCurrency(transferFormatted, hideAmounts)}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => onOpenAccountTransactions(item.account)}
                      accessibilityRole="button"
                      accessibilityLabel={`View transactions for ${item.account}`}
                      style={({ pressed }) => [
                        styles.viewAcctLink,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.viewAcctText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        View transactions
                      </Text>
                      <ChevronIcon
                        size={12}
                        color={colors.textSecondary}
                        direction="right"
                      />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      {/* Transactions Card */}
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
            Recent Transactions
          </Text>
          <Pressable
            onPress={onOpenAllTransactions}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Show all transactions"
            style={({ pressed }) => [
              styles.headerActionBtn,
              pressed && { opacity: 0.65 },
            ]}
          >
            <Text
              style={[styles.headerActionText, { color: colors.textSecondary }]}
            >
              Show all
            </Text>
            <ChevronIcon
              size={12}
              color={colors.textSecondary}
              direction="right"
            />
          </Pressable>
        </View>

        {recentTransactions.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No transactions yet
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Share a Google Pay receipt screenshot or tap Expense above to log
              your first entry offline.
            </Text>
            <Pressable
              onPress={onAddExpense}
              accessibilityRole="button"
              accessibilityLabel="Add Transaction"
              style={({ pressed }) => [
                styles.emptyCta,
                {
                  backgroundColor: colors.inkIsland,
                  borderRadius: radii.pill,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[styles.emptyCtaText, { color: colors.inkIslandText }]}
              >
                Add Transaction
              </Text>
            </Pressable>
          </View>
        ) : (
          recentTransactions.map((tx, idx) => (
            <HomeTransactionRow
              key={tx.id}
              transaction={tx}
              onPress={onEditTransaction}
              onPressUncategorizedBadge={onQuickCategorize}
              hideAmounts={hideAmounts}
              showTopDivider={idx > 0}
              isFirst={idx === 0}
              isLast={idx === recentTransactions.length - 1}
            />
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  quickActionRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  recurringEntry: {
    minHeight: 50,
    borderWidth: 1,
    paddingVertical: 9,
    paddingLeft: 16,
    paddingRight: 14,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  recurringEntryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  recurringEntryText: {
    flex: 1,
    minWidth: 0,
  },
  recurringEntryTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.15,
  },
  recurringEntryHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    lineHeight: 15,
    marginTop: 1,
  },
  recurringEntryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  recurringCountBadge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  recurringCountText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  quickActionPill: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  quickActionLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.15,
    flexShrink: 1,
  },
  heroTopPress: {
    paddingLeft: 2,
  },
  heroLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 18,
    marginBottom: 4,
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
  headerActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  headerActionText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    flex: 1,
    minWidth: 0,
  },
  acctName: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  acctRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  acctVal: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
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
  acctExpand: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
  },
  acctExpandLast: {
    paddingBottom: 6,
  },
  bdRow: {
    flexDirection: "row",
    gap: 8,
  },
  bdItem: {
    flex: 1,
    minWidth: 0,
  },
  bdLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11,
    lineHeight: 14,
    marginBottom: 2,
  },
  bdVal: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  viewAcctLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingVertical: 2,
  },
  viewAcctText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 16,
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
