import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { AccountLogo } from "@/components/ui";
import type { CashflowDirection } from "@/features/parser/types";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";
import {
  FallbackPreviewCard,
  StepSummaryChips,
  sharedStyles,
} from "./shared";

interface AccountStepProps {
  step: "from" | "to";
  fallback: PendingShareFallback | null;
  fallbackQueueCount?: number;
  direction: CashflowDirection;
  amountMinor: number;
  currency: string;
  account: string;
  counterparty: string;
  availableAccounts: readonly string[];
  frequentAccounts: readonly string[];
  otherAccounts: readonly string[];
  validationError: string | null;
  onGoToAmount: () => void;
  onGoToFrom: () => void;
  onSelectAccount: (account: string) => void;
  onNext: () => void;
}

export const AccountStep = memo(function AccountStep({
  step,
  fallback,
  fallbackQueueCount,
  direction,
  amountMinor,
  currency,
  account,
  counterparty,
  availableAccounts,
  frequentAccounts,
  otherAccounts,
  validationError,
  onGoToAmount,
  onGoToFrom,
  onSelectAccount,
  onNext,
}: AccountStepProps) {
  const { colors, isDark, radii } = useTheme();
  const stepTitle = step === "from" ? "From" : "To";
  const cardShadow = isDark ? undefined : sharedStyles.lightCardShadow;

  const renderAccountChip = (src: string) => {
    const active = src === account;
    return (
      <Pressable
        key={src}
        onPress={() => onSelectAccount(src)}
        accessibilityRole="button"
        accessibilityLabel={src}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          sharedStyles.tagCard,
          {
            backgroundColor: active ? colors.text : colors.surface,
            borderRadius: radii.pill,
            opacity: pressed ? 0.76 : 1,
          },
        ]}
      >
        <AccountLogo name={src} size={24} shape="circle" selected={active} />
        <Text
          style={[
            sharedStyles.tagLabel,
            { color: active ? colors.bg : colors.text },
          ]}
          numberOfLines={1}
        >
          {src}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[sharedStyles.stepContainer, styles.root]}>
      <FallbackPreviewCard
        fallback={fallback}
        compact
        remainingCount={fallbackQueueCount}
      />

      <StepSummaryChips
        step={step}
        direction={direction}
        amountMinor={amountMinor}
        currency={currency}
        account={account}
        counterparty={counterparty}
        onGoToAmount={onGoToAmount}
        onGoToFrom={onGoToFrom}
      />

      <Text style={[sharedStyles.stepHeading, { color: colors.text }]}>
        {stepTitle}
      </Text>

      {frequentAccounts.length > 0 ? (
        <View style={styles.accountStepBody}>
          <ScrollView
            style={styles.accountListScrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.accountListScroll}
          >
            {otherAccounts.length > 0 ? (
              <View
                style={[
                  sharedStyles.bottomPickerTray,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                  },
                ]}
              >
                <Text style={[sharedStyles.cardTitle, { color: colors.text }]}>
                  More
                </Text>
                <View style={sharedStyles.tagGrid}>
                  {otherAccounts.map(renderAccountChip)}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <View
            style={[
              sharedStyles.bottomPickerTray,
              styles.frequentBottomSection,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <Text style={[sharedStyles.cardTitle, { color: colors.text }]}>
              Frequently used
            </Text>
            <View style={sharedStyles.tagGrid}>
              {frequentAccounts.map(renderAccountChip)}
            </View>
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.tagStepScrollView}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.tagStepScroll}
        >
          <View
            style={[
              sharedStyles.bottomPickerTray,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <Text style={[sharedStyles.cardTitle, { color: colors.text }]}>
              Accounts
            </Text>
            <View style={sharedStyles.tagGrid}>
              {availableAccounts.map(renderAccountChip)}
            </View>
          </View>
        </ScrollView>
      )}

      <View style={sharedStyles.stepFooter}>
        {validationError ? (
          <Text style={[sharedStyles.errorText, { color: colors.danger }]}>
            {validationError}
          </Text>
        ) : null}
        <Pressable
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel="Next"
          style={({ pressed }) => [
            sharedStyles.primaryBtn,
            {
              backgroundColor: colors.inkIsland,
              borderColor: colors.inkIslandBorder,
              borderWidth: isDark ? 1 : 0,
              borderRadius: radii.pill,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[
              sharedStyles.primaryBtnText,
              { color: colors.inkIslandText },
            ]}
          >
            Next
          </Text>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  accountStepBody: {
    flex: 1,
    minHeight: 0,
  },
  accountListScrollView: {
    flex: 1,
  },
  accountListScroll: {
    paddingBottom: 16,
    gap: 12,
  },
  frequentBottomSection: {
    marginTop: 8,
    marginBottom: 16,
  },
  tagStepScrollView: {
    flex: 1,
  },
  tagStepScroll: {
    flexGrow: 1,
    justifyContent: "flex-end",
    paddingBottom: 16,
  },
});
