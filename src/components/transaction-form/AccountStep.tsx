import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { PillButton, SectionLabel } from "@/components/ui";
import { TRANSACTION_ACCOUNTS } from "@/data/db/types";
import type { TransactionDirection } from "@/features/parser/types";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";
import {
  ACCOUNT_META,
  FallbackPreviewCard,
  StepSummaryChips,
  sharedStyles,
} from "./shared";

interface AccountStepProps {
  step: "from" | "to";
  fallback: PendingShareFallback | null;
  fallbackQueueCount?: number;
  direction: TransactionDirection;
  amountMinor: number;
  currency: string;
  account: string;
  counterparty: string;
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
  frequentAccounts,
  otherAccounts,
  validationError,
  onGoToAmount,
  onGoToFrom,
  onSelectAccount,
  onNext,
}: AccountStepProps) {
  const { colors, radii, spacing } = useTheme();
  const stepTitle = step === "from" ? "From" : "To";

  const renderAccountChip = (src: string, onTray: boolean) => {
    const active = src === account;
    const meta = ACCOUNT_META[src] ?? {
      badge: (src[0] || "A").toUpperCase(),
      isGpayTone: false,
    };
    return (
      <Pressable
        key={src}
        onPress={() => onSelectAccount(src)}
        style={({ pressed }) => [
          sharedStyles.tagCard,
          {
            backgroundColor: active
              ? colors.accentSoft
              : pressed
                ? onTray
                  ? colors.bg
                  : colors.surface
                : colors.card,
            borderColor: active ? colors.accent : colors.separator,
            borderRadius: radii.md,
          },
        ]}
      >
        <View
          style={[
            sharedStyles.tagAvatar,
            {
              borderRadius: radii.sm,
              backgroundColor: active
                ? colors.accent
                : meta.isGpayTone
                  ? colors.gpayBg
                  : colors.surface,
            },
          ]}
        >
          <Text
            style={[
              sharedStyles.tagAvatarText,
              {
                color: active
                  ? colors.onAccent
                  : meta.isGpayTone
                    ? colors.gpayText
                    : colors.text,
              },
            ]}
          >
            {meta.badge}
          </Text>
        </View>
        <Text
          style={[
            sharedStyles.tagLabel,
            { color: active ? colors.accent : colors.text },
          ]}
        >
          {src}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        sharedStyles.stepContainer,
        {
          paddingHorizontal: spacing.screenX,
          paddingBottom: 18,
        },
      ]}
    >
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
              <View style={styles.accountSection}>
                <SectionLabel tight>More</SectionLabel>
                <View style={sharedStyles.tagGrid}>
                  {otherAccounts.map((src) => renderAccountChip(src, false))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <View
            style={[
              sharedStyles.bottomPickerTray,
              styles.frequentBottomSection,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                borderRadius: radii.card,
                marginBottom: 28,
              },
            ]}
          >
            <SectionLabel tight style={sharedStyles.trayLabel}>
              Frequently Used
            </SectionLabel>
            <View style={sharedStyles.tagGrid}>
              {frequentAccounts.map((src) => renderAccountChip(src, true))}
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
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                borderRadius: radii.card,
              },
            ]}
          >
            <SectionLabel tight style={sharedStyles.trayLabel}>
              Accounts
            </SectionLabel>
            <View style={sharedStyles.tagGrid}>
              {TRANSACTION_ACCOUNTS.map((src) => renderAccountChip(src, true))}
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
        <PillButton
          label="Next"
          variant="primary"
          size="lg"
          fullWidth
          onPress={onNext}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  accountStepBody: {
    flex: 1,
    minHeight: 0,
  },
  accountListScrollView: {
    flex: 1,
  },
  accountListScroll: {
    paddingBottom: 16,
    gap: 14,
  },
  accountSection: {
    gap: 8,
  },
  frequentBottomSection: {
    marginTop: 8,
  },
  tagStepScrollView: {
    flex: 1,
  },
  tagStepScroll: {
    flexGrow: 1,
    justifyContent: "flex-end",
    paddingBottom: 28,
  },
});
