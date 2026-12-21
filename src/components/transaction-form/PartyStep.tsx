import { memo, useEffect, useRef, type ComponentRef } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  CheckIcon,
  CloseIcon,
  PillButton,
  SearchIcon,
  SectionLabel,
  StatusDot,
} from "@/components/ui";
import type { RecipientSummary } from "@/data/repositories/recipientRepository";
import type { CashflowDirection } from "@/features/parser/types";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  FallbackPreviewCard,
  StepSummaryChips,
  sharedStyles,
} from "./shared";

interface PartyStepProps {
  step: "from" | "to";
  fallback: PendingShareFallback | null;
  fallbackQueueCount?: number;
  direction: CashflowDirection;
  amountMinor: number;
  currency: string;
  account: string;
  counterparty: string;
  monogram: string;
  partyQuery: string;
  trimmedPartyQuery: string;
  normalizedPartyQuery: string;
  normalizedCounterparty: string;
  recipients: readonly RecipientSummary[];
  frequentRecipients: readonly RecipientSummary[];
  otherRecipients: readonly RecipientSummary[];
  isCustomCounterparty: boolean;
  hasExactPartyMatch: boolean;
  validationError: string | null;
  onGoToAmount: () => void;
  onGoToFrom?: () => void;
  onChangePartyQuery: (text: string) => void;
  onClearPartyQuery: () => void;
  onClearCustomCounterparty: () => void;
  onPickRecipientItem: (recipient: RecipientSummary) => void;
  onSelectCustomRecipient: (displayName: string) => void;
  onNext: () => void;
}

const PartyListRow = memo(function PartyListRow({
  recipient,
  direction,
  active,
  showTopDivider,
  onPress,
}: {
  recipient: RecipientSummary;
  direction: CashflowDirection;
  active: boolean;
  showTopDivider: boolean;
  onPress: (recipient: RecipientSummary) => void;
}) {
  const { colors, radii } = useTheme();
  const catName =
    direction === "credit"
      ? recipient.creditCategoryName
      : recipient.categoryName;
  const catColor =
    direction === "credit"
      ? recipient.creditCategoryColor
      : recipient.categoryColor;

  return (
    <Pressable
      onPress={() => onPress(recipient)}
      accessibilityRole="button"
      accessibilityLabel={recipient.displayName}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.partyListRow,
        showTopDivider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        },
        active
          ? { backgroundColor: colors.accentSoft }
          : pressed
            ? { backgroundColor: colors.surface }
            : undefined,
      ]}
    >
      <View style={styles.partyListRowLeft}>
        <View
          style={[
            styles.partyListAvatar,
            {
              borderRadius: radii.pill,
              backgroundColor: active ? colors.accent : colors.surface,
              borderColor: active ? "transparent" : colors.separator,
            },
          ]}
        >
          <Text
            style={[
              styles.partyListAvatarText,
              { color: active ? colors.onAccent : colors.text },
            ]}
          >
            {(recipient.displayName[0] || "?").toUpperCase()}
          </Text>
        </View>
        <View style={styles.partyListRowText}>
          <Text
            style={[styles.partyListRowName, { color: colors.text }]}
            numberOfLines={1}
          >
            {recipient.displayName}
          </Text>
          <View style={styles.partyListRowMeta}>
            {catName ? (
              <>
                <StatusDot size={6.5} color={catColor ?? colors.success} />
                <Text
                  style={[
                    styles.partyListRowMetaText,
                    { color: colors.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {catName}
                </Text>
              </>
            ) : (
              <Text
                style={[
                  styles.partyListRowMetaText,
                  { color: colors.textTertiary },
                ]}
              >
                Uncategorized
              </Text>
            )}
          </View>
        </View>
      </View>

      <View style={styles.partyListRowRight}>
        <Text
          style={[styles.partyListRowCount, { color: colors.textTertiary }]}
        >
          {recipient.transactionCount}×
        </Text>
        {active ? <CheckIcon size={15} color={colors.accent} /> : null}
      </View>
    </Pressable>
  );
});

export const PartyStep = memo(function PartyStep({
  step,
  fallback,
  fallbackQueueCount,
  direction,
  amountMinor,
  currency,
  account,
  counterparty,
  monogram,
  partyQuery,
  trimmedPartyQuery,
  normalizedPartyQuery,
  normalizedCounterparty,
  recipients,
  frequentRecipients,
  otherRecipients,
  isCustomCounterparty,
  hasExactPartyMatch,
  validationError,
  onGoToAmount,
  onGoToFrom,
  onChangePartyQuery,
  onClearPartyQuery,
  onClearCustomCounterparty,
  onPickRecipientItem,
  onSelectCustomRecipient,
  onNext,
}: PartyStepProps) {
  const { colors, radii, spacing } = useTheme();
  const reduceMotion = useReduceMotion();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const fallbackHeightRef = useRef(0);
  const pendingFallbackScrollRef = useRef(false);
  const fallbackScrollRafRef = useRef<number | null>(null);
  if (fallback === null) {
    fallbackHeightRef.current = 0;
  }

  useEffect(() => {
    if (fallback === null) {
      pendingFallbackScrollRef.current = false;
      if (fallbackScrollRafRef.current !== null) {
        cancelAnimationFrame(fallbackScrollRafRef.current);
        fallbackScrollRafRef.current = null;
      }
      return;
    }

    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      if (!pendingFallbackScrollRef.current || fallbackHeightRef.current <= 0) {
        return;
      }
      pendingFallbackScrollRef.current = false;
      if (fallbackScrollRafRef.current !== null) {
        cancelAnimationFrame(fallbackScrollRafRef.current);
      }
      fallbackScrollRafRef.current = requestAnimationFrame(() => {
        fallbackScrollRafRef.current = null;
        scrollRef.current?.scrollTo({
          y: fallbackHeightRef.current,
          animated: !reduceMotion,
        });
      });
    });

    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      pendingFallbackScrollRef.current = false;
    });

    return () => {
      pendingFallbackScrollRef.current = false;
      if (fallbackScrollRafRef.current !== null) {
        cancelAnimationFrame(fallbackScrollRafRef.current);
        fallbackScrollRafRef.current = null;
      }
      showSub.remove();
      hideSub.remove();
    };
  }, [fallback, reduceMotion]);

  const isCredit = direction === "credit";
  const stepTitle = step === "from" ? "From" : "To";

  const isRecipientSelected = (r: RecipientSummary): boolean =>
    normalizedCounterparty
      ? r.normalizedName === normalizedCounterparty
      : counterparty.trim().toLowerCase() === r.displayName.toLowerCase();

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
      <ScrollView
        ref={scrollRef}
        style={styles.partyListScrollView}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.partyListScroll}
      >
        {fallback !== null ? (
          <View
            onLayout={(e) => {
              fallbackHeightRef.current = e.nativeEvent.layout.height;
            }}
          >
            <FallbackPreviewCard
              fallback={fallback}
              compact
              remainingCount={fallbackQueueCount}
            />
          </View>
        ) : null}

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

        <View
          style={[
            styles.partySearchBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.separator,
              borderRadius: radii.md,
            },
          ]}
        >
          <SearchIcon size={15} color={colors.textTertiary} />
          <TextInput
            value={partyQuery}
            onChangeText={onChangePartyQuery}
            placeholder={
              isCredit
                ? "Search or add sender..."
                : "Search or add recipient..."
            }
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="words"
            returnKeyType="done"
            onFocus={() => {
              if (fallback !== null && fallbackHeightRef.current > 0) {
                if (Keyboard.isVisible()) {
                  scrollRef.current?.scrollTo({
                    y: fallbackHeightRef.current,
                    animated: !reduceMotion,
                  });
                } else {
                  pendingFallbackScrollRef.current = true;
                }
              }
            }}
            onSubmitEditing={
              trimmedPartyQuery
                ? () => {
                    const matched = recipients.find(
                      (r) => r.normalizedName === normalizedPartyQuery
                    );
                    if (matched) {
                      onPickRecipientItem(matched);
                    } else {
                      onSelectCustomRecipient(trimmedPartyQuery);
                    }
                  }
                : undefined
            }
            style={[styles.partySearchInput, { color: colors.text }]}
          />
          {partyQuery.length > 0 ? (
            <Pressable
              onPress={onClearPartyQuery}
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <CloseIcon size={13} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.partyResultsWrap}>
          {isCustomCounterparty ? (
            <View style={styles.partySection}>
              <SectionLabel tight>Selected</SectionLabel>
              <View style={sharedStyles.tagGrid}>
                <Pressable
                  onPress={onClearCustomCounterparty}
                  style={({ pressed }) => [
                    sharedStyles.tagCard,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accent,
                      borderRadius: radii.md,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      sharedStyles.tagAvatar,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: colors.accent,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        sharedStyles.tagAvatarText,
                        { color: colors.onAccent },
                      ]}
                    >
                      {monogram}
                    </Text>
                  </View>
                  <Text
                    style={[sharedStyles.tagLabel, { color: colors.accent }]}
                    numberOfLines={1}
                  >
                    {counterparty.trim()}
                  </Text>
                  <CloseIcon size={10} color={colors.accent} />
                </Pressable>
              </View>
            </View>
          ) : null}

          {trimmedPartyQuery && !hasExactPartyMatch ? (
            <Pressable
              onPress={() => onSelectCustomRecipient(trimmedPartyQuery)}
              style={({ pressed }) => [
                styles.createPartyRow,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent,
                  borderRadius: radii.md,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                style={[styles.createPartyText, { color: colors.accent }]}
                numberOfLines={1}
              >
                + Add "{trimmedPartyQuery}"
              </Text>
              <Text style={[styles.createPartyBadge, { color: colors.accent }]}>
                New
              </Text>
            </Pressable>
          ) : null}

          {otherRecipients.length > 0 ? (
            <View style={styles.partySection}>
              <SectionLabel tight>
                {trimmedPartyQuery
                  ? "Matches"
                  : frequentRecipients.length > 0
                    ? "More"
                    : "All"}
              </SectionLabel>
              <View
                style={[
                  styles.partyListCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.separator,
                    borderRadius: radii.md,
                  },
                ]}
              >
                {otherRecipients.map((r, idx) => (
                  <PartyListRow
                    key={r.id}
                    recipient={r}
                    direction={direction}
                    active={isRecipientSelected(r)}
                    showTopDivider={idx > 0}
                    onPress={onPickRecipientItem}
                  />
                ))}
              </View>
            </View>
          ) : !trimmedPartyQuery && frequentRecipients.length === 0 ? (
            <Text
              style={[styles.emptyPartyHint, { color: colors.textSecondary }]}
            >
              No saved {isCredit ? "senders" : "recipients"} yet. Type a name
              above to add one.
            </Text>
          ) : null}
        </View>

        {!trimmedPartyQuery && frequentRecipients.length > 0 ? (
          <View
            style={[
              sharedStyles.bottomPickerTray,
              styles.frequentBottomSection,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                borderRadius: radii.card,
              },
            ]}
          >
            <SectionLabel tight style={sharedStyles.trayLabel}>
              Frequently Used
            </SectionLabel>
            <View style={sharedStyles.tagGrid}>
              {frequentRecipients.map((r) => {
                const active = isRecipientSelected(r);
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => onPickRecipientItem(r)}
                    style={({ pressed }) => [
                      sharedStyles.tagCard,
                      {
                        backgroundColor: active
                          ? colors.accentSoft
                          : pressed
                            ? colors.bg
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
                            : colors.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          sharedStyles.tagAvatarText,
                          {
                            color: active ? colors.onAccent : colors.text,
                          },
                        ]}
                      >
                        {(r.displayName[0] || "?").toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[
                        sharedStyles.tagLabel,
                        {
                          color: active ? colors.accent : colors.text,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {r.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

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
  partySearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    height: 44,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  partySearchInput: {
    flex: 1,
    height: 42,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  partyListScrollView: {
    flex: 1,
  },
  partyListScroll: {
    flexGrow: 1,
    paddingBottom: 12,
  },
  partyResultsWrap: {
    gap: 14,
    paddingBottom: 14,
  },
  partySection: {
    gap: 8,
  },
  frequentBottomSection: {
    marginTop: "auto",
  },
  createPartyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  createPartyText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    flex: 1,
  },
  createPartyBadge: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  emptyPartyHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    paddingVertical: 12,
  },
  partyListCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  partyListRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  partyListRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    flex: 1,
    minWidth: 0,
  },
  partyListAvatar: {
    width: 30,
    height: 30,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  partyListAvatarText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11.5,
  },
  partyListRowText: {
    flex: 1,
    minWidth: 0,
  },
  partyListRowName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    lineHeight: 19,
  },
  partyListRowMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 1,
  },
  partyListRowMetaText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  partyListRowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  partyListRowCount: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    fontVariant: ["tabular-nums"],
  },
});
