import { memo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { StatusDot, SurfaceCard } from "@/components/ui";
import type { CashflowDirection } from "@/features/parser/types";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatMinorCurrency } from "@/utils/formatters";

export type OpenDrawer = "account" | "category" | null;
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
  const formatted = formatMinorCurrency(amountMinor, currency);
  const clean = amountMinor % 100 === 0 ? formatted.slice(0, -3) : formatted;
  return direction === "credit" ? `+${clean}` : clean;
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
  const { colors } = useTheme();
  if (!fallback) {
    return null;
  }

  const title =
    remainingCount !== undefined && remainingCount > 1
      ? `Shared image did not match GPay format · ${remainingCount} remaining`
      : "Shared image did not match GPay format";

  return (
    <SurfaceCard attention style={sharedStyles.fallbackCard}>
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
    </SurfaceCard>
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
  const { colors, radii } = useTheme();
  const isCredit = direction === "credit";

  return (
    <View style={sharedStyles.stepSummaryRow}>
      <Pressable
        onPress={onGoToAmount}
        style={({ pressed }) => [
          sharedStyles.summaryChip,
          {
            backgroundColor: pressed ? colors.surface : colors.card,
            borderColor: colors.separator,
            borderRadius: radii.pill,
          },
        ]}
      >
        <Text
          style={[
            sharedStyles.summaryChipText,
            { color: isCredit ? colors.success : colors.text },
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
              {
                backgroundColor: pressed ? colors.surface : colors.card,
                borderColor: colors.separator,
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
              {
                backgroundColor: colors.card,
                borderColor: colors.separator,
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
  fallbackCard: {
    gap: 6,
    marginBottom: 10,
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
    borderRadius: 10,
    marginTop: 4,
  },
  fallbackImageCompact: {
    width: "100%",
    height: 96,
    borderRadius: 10,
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
    paddingVertical: 5,
    paddingHorizontal: 11,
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
  bottomPickerTray: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  trayLabel: {
    marginTop: 0,
    marginBottom: 0,
  },
  tagGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  tagCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 13,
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
  errorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    marginBottom: 8,
  },
});
