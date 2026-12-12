import { memo } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { CloseIcon, PillButton, SearchIcon, SectionLabel } from "@/components/ui";
import type { RecipientSummary } from "@/data/repositories/recipientRepository";
import type { TransactionDirection } from "@/features/parser/types";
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
  direction: TransactionDirection;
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
  onGoToFrom: () => void;
  onChangePartyQuery: (text: string) => void;
  onClearPartyQuery: () => void;
  onClearCustomCounterparty: () => void;
  onPickRecipientItem: (recipient: RecipientSummary) => void;
  onSelectCustomRecipient: (displayName: string) => void;
  onNext: () => void;
}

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

      <View style={styles.partyStepBody}>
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

        <ScrollView
          style={styles.partyListScrollView}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.partyListScroll}
        >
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
              <View style={sharedStyles.tagGrid}>
                {otherRecipients.map((r) => {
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
                              ? colors.surface
                              : colors.card,
                          borderColor: active
                            ? colors.accent
                            : colors.separator,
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
          ) : !trimmedPartyQuery && frequentRecipients.length === 0 ? (
            <Text
              style={[styles.emptyPartyHint, { color: colors.textSecondary }]}
            >
              No saved {isCredit ? "senders" : "recipients"} yet. Type a name
              above to add one.
            </Text>
          ) : null}
        </ScrollView>

        {!trimmedPartyQuery && frequentRecipients.length > 0 ? (
          <View
            style={[
              sharedStyles.bottomPickerTray,
              styles.frequentBottomSection,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                borderRadius: radii.card,
                marginBottom: 16,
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
      </View>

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
  partyStepBody: {
    flex: 1,
    minHeight: 0,
  },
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
    paddingBottom: 16,
    gap: 14,
  },
  partySection: {
    gap: 8,
  },
  frequentBottomSection: {
    marginTop: 8,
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
});
