import { memo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { StatusDot } from "@/components/ui";
import type { CashflowDirection } from "@/features/parser/types";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatTrimmedCurrency } from "@/utils/formatters";

export type FormStep = "amount" | "from" | "to" | "details";

export interface ProductDraft {
  id: number;
  name: string;
  amount: string;
}

export function formatBigAmount(
  amountMinor: number,
  direction: CashflowDirection,
  currency: string = "INR"
): string {
  const formatted = formatTrimmedCurrency(amountMinor, currency);
  return direction === "credit" ? `+${formatted}` : formatted;
}

export const FallbackPreviewCard = memo(function FallbackPreviewCard({
  fallback,
  compact,
  remainingCount,
}: {
  fallback: PendingShareFallback | null;
  compact: boolean;
  remainingCount?: number;
}) {
  const { colors, isDark } = useTheme();
  if (!fallback) {
    return null;
  }

  const title =
    remainingCount !== undefined && remainingCount > 1
      ? `Shared image did not match GPay format · ${remainingCount} remaining`
      : "Shared image did not match GPay format";

  return (
    <View
      style={[
        sharedStyles.fallbackCard,
        !isDark && sharedStyles.lightCardShadow,
        {
          backgroundColor: colors.card,
          borderColor: colors.cardBorderSoft,
        },
      ]}
    >
      <View style={sharedStyles.fallbackTitleRow}>
        <StatusDot size={7} tone="warning" />
        <Text style={[sharedStyles.fallbackTitle, { color: colors.warning }]}>
          {title}
        </Text>
      </View>
      <Text
        style={[sharedStyles.fallbackReason, { color: colors.textSecondary }]}
      >
        {fallback.rawTitle
          ? `Received title: "${fallback.rawTitle}"`
          : fallback.reason}
      </Text>
      {fallback.imageUri ? (
        <Image
          source={{ uri: fallback.imageUri }}
          style={[
            compact
              ? sharedStyles.fallbackImageCompact
              : sharedStyles.fallbackImage,
            { backgroundColor: colors.surface },
          ]}
          resizeMode="contain"
        />
      ) : null}
    </View>
  );
});

export const StepSummaryChips = memo(function StepSummaryChips({
  step,
  direction,
  amountMinor,
  currency,
  account,
  counterparty,
  onGoToAmount,
  onGoToFrom,
}: {
  step: "from" | "to";
  direction: CashflowDirection;
  amountMinor: number;
  currency: string;
  account: string;
  counterparty: string;
  onGoToAmount: () => void;
  onGoToFrom?: () => void;
}) {
  const { colors, isDark, radii } = useTheme();
  const isCredit = direction === "credit";
  const chipShadow = isDark ? undefined : sharedStyles.lightCardShadow;

  return (
    <View style={sharedStyles.stepSummaryRow}>
      <Pressable
        onPress={onGoToAmount}
        style={({ pressed }) => [
          sharedStyles.summaryChip,
          chipShadow,
          {
            backgroundColor: pressed ? colors.surface : colors.card,
            borderColor: colors.cardBorderSoft,
            borderRadius: radii.pill,
          },
        ]}
      >
        <Text
          style={[
            sharedStyles.summaryChipText,
            { color: isCredit ? colors.accentGreen : colors.text },
          ]}
        >
          {formatBigAmount(amountMinor, direction, currency)}
        </Text>
      </Pressable>
      {step === "to" ? (
        onGoToFrom ? (
          <Pressable
            onPress={onGoToFrom}
            style={({ pressed }) => [
              sharedStyles.summaryChip,
              chipShadow,
              {
                backgroundColor: pressed ? colors.surface : colors.card,
                borderColor: colors.cardBorderSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text
              style={[
                sharedStyles.summaryChipText,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              From: {isCredit ? counterparty : account}
            </Text>
          </Pressable>
        ) : (
          <View
            style={[
              sharedStyles.summaryChip,
              chipShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text
              style={[
                sharedStyles.summaryChipText,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              From: {isCredit ? counterparty : account}
            </Text>
          </View>
        )
      ) : null}
    </View>
  );
});

export const sharedStyles = StyleSheet.create({
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  fallbackCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 16,
    gap: 6,
    marginBottom: 12,
  },
  fallbackTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  fallbackTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    flexShrink: 1,
  },
  fallbackReason: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  fallbackImage: {
    width: "100%",
    height: 140,
    borderRadius: 12,
    marginTop: 4,
  },
  fallbackImageCompact: {
    width: "100%",
    height: 96,
    borderRadius: 12,
    marginTop: 4,
  },
  stepContainer: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 18,
  },
  stepSummaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  summaryChip: {
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 13,
    maxWidth: "100%",
  },
  summaryChipText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    fontVariant: ["tabular-nums"],
  },
  stepHeading: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 22,
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  bottomPickerTray: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 18,
    gap: 12,
  },
  trayLabel: {
    marginTop: 0,
    marginBottom: 0,
  },
  tagGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tagCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    height: 44,
    maxWidth: "100%",
  },
  tagAvatar: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  tagAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
  },
  tagLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    flexShrink: 1,
  },
  stepFooter: {
    paddingTop: 12,
  },
  primaryBtn: {
    height: 50,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  errorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    marginBottom: 8,
  },
});
