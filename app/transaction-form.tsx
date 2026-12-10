import { useMemo, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { AmountRuler } from "@/components/AmountRuler";
import {
  BorderedCard,
  ChevronIcon,
  CloseIcon,
  PillButton,
  StatusDot,
} from "@/components/ui";
import { TRANSACTION_ACCOUNTS } from "@/data/db/types";
import type { TransactionDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMinorCurrency,
  formatTransactionDate,
} from "@/utils/formatters";

type OpenDrawer = "account" | "category" | "datetime" | null;

const ACCOUNT_META: Record<
  string,
  { badge: string; isGpayTone: boolean }
> = {
  GPay: { badge: "G", isGpayTone: true },
  "UPI Lite": { badge: "U", isGpayTone: true },
  PhonePe: { badge: "P", isGpayTone: false },
  Cash: { badge: "₹", isGpayTone: false },
  "HDFC Bank": { badge: "H", isGpayTone: false },
  Card: { badge: "C", isGpayTone: false },
};

function toDateText(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toTimeText(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatBigAmount(
  amountMinor: number,
  direction: TransactionDirection
): string {
  const formatted = formatMinorCurrency(amountMinor);
  const clean = amountMinor % 100 === 0 ? formatted.slice(0, -3) : formatted;
  return direction === "credit" ? `+${clean}` : clean;
}

function parseDateTimeInputs(
  dateStr: string,
  timeStr: string
): { ok: true; epochMs: number } | { ok: false; error: string } {
  const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const tMatch = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!dMatch || !tMatch) {
    return { ok: false, error: "Use YYYY-MM-DD and HH:MM (24h)." };
  }

  const year = Number(dMatch[1]);
  const month = Number(dMatch[2]) - 1;
  const day = Number(dMatch[3]);
  const hours = Number(tMatch[1]);
  const minutes = Number(tMatch[2]);

  const parsed = new Date(year, month, day, hours, minutes, 0, 0);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day ||
    hours > 23 ||
    minutes > 59
  ) {
    return { ok: false, error: "Invalid calendar date or time." };
  }

  return { ok: true, epochMs: parsed.getTime() };
}

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const isFallback = params.mode === "fallback";

  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const pendingFallback = useTransactionStore((s) => s.pendingFallback);
  const addManualTransaction = useTransactionStore(
    (s) => s.addManualTransaction
  );
  const editTransaction = useTransactionStore((s) => s.editTransaction);
  const removeTransaction = useTransactionStore((s) => s.removeTransaction);
  const clearPendingFallback = useTransactionStore(
    (s) => s.clearPendingFallback
  );

  const existingTx = useMemo(() => {
    if (editingId === null || Number.isNaN(editingId)) {
      return null;
    }
    return transactions.find((tx) => tx.id === editingId) ?? null;
  }, [editingId, transactions]);

  const isEditMode = existingTx !== null;

  const [direction, setDirection] = useState<TransactionDirection>(
    existingTx?.direction ?? "debit"
  );
  const [amountMinor, setAmountMinor] = useState<number>(
    existingTx ? existingTx.amountMinor : isFallback ? 0 : 10000
  );
  const [account, setAccount] = useState<string>(existingTx?.account ?? "GPay");
  const [counterparty, setCounterparty] = useState<string>(
    existingTx?.recipientDisplayName ?? ""
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    existingTx?.categoryId ?? null
  );
  const [rememberForRecipient, setRememberForRecipient] = useState<boolean>(
    !isEditMode || existingTx?.categoryId === null
  );
  const [occurredAt, setOccurredAt] = useState<number>(
    existingTx?.occurredAt ?? Date.now()
  );
  const [description, setDescription] = useState<string>(
    existingTx?.description ?? ""
  );
  const [openDrawer, setOpenDrawer] = useState<OpenDrawer>(null);
  const [numpadOpen, setNumpadOpen] = useState<boolean>(false);
  const [dateText, setDateText] = useState<string>(() =>
    toDateText(existingTx?.occurredAt ?? Date.now())
  );
  const [timeText, setTimeText] = useState<string>(() =>
    toTimeText(existingTx?.occurredAt ?? Date.now())
  );
  const [dtHint, setDtHint] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );

  const accountMeta = ACCOUNT_META[account] ?? {
    badge: (account[0] || "A").toUpperCase(),
    isGpayTone: false,
  };
  const monogram = (counterparty.trim()[0] || "?").toUpperCase();
  const isCredit = direction === "credit";

  const applyTimestamp = (epochMs: number) => {
    setOccurredAt(epochMs);
    setDateText(toDateText(epochMs));
    setTimeText(toTimeText(epochMs));
    setDtHint(null);
  };

  const handleApplyDateTimeInputs = () => {
    const parsed = parseDateTimeInputs(dateText, timeText);
    if (!parsed.ok) {
      setDtHint(parsed.error);
      return;
    }

    applyTimestamp(parsed.epochMs);
    setOpenDrawer(null);
  };

  const handleCancel = () => {
    if (isFallback) {
      clearPendingFallback();
    }
    router.back();
  };

  const handleSave = () => {
    setValidationError(null);

    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      setValidationError("Enter a positive amount.");
      return;
    }

    let effectiveOccurredAt = occurredAt;
    if (
      dateText.trim() !== toDateText(occurredAt) ||
      timeText.trim() !== toTimeText(occurredAt)
    ) {
      const parsed = parseDateTimeInputs(dateText, timeText);
      if (!parsed.ok) {
        setDtHint(parsed.error);
        setValidationError(parsed.error);
        setOpenDrawer("datetime");
        return;
      }
      effectiveOccurredAt = parsed.epochMs;
      applyTimestamp(parsed.epochMs);
    }

    const cleanDescription = description.trim() || null;

    if (isEditMode && existingTx) {
      const ok = editTransaction(existingTx.id, {
        amountMinor,
        direction,
        occurredAt: effectiveOccurredAt,
        categoryId: selectedCategoryId,
        rememberForRecipient:
          selectedCategoryId !== null ? rememberForRecipient : false,
        account,
        description: cleanDescription,
      });
      if (ok) {
        router.back();
      }
      return;
    }

    const trimmedParty = counterparty.trim();
    if (!trimmedParty) {
      setValidationError(
        isCredit ? "Enter the sender name." : "Enter the recipient or merchant."
      );
      return;
    }

    const ok = addManualTransaction({
      recipientDisplayName: trimmedParty,
      amountMinor,
      direction,
      occurredAt: effectiveOccurredAt,
      categoryId: selectedCategoryId,
      rememberForRecipient:
        selectedCategoryId !== null ? rememberForRecipient : false,
      rawShareTitle: isFallback ? (pendingFallback?.rawTitle ?? null) : null,
      account,
      description: cleanDescription,
    });

    if (ok) {
      clearPendingFallback();
      router.back();
    }
  };

  const handleDelete = () => {
    if (!existingTx) {
      return;
    }

    Alert.alert(
      "Delete transaction?",
      `Remove ${existingTx.recipientDisplayName} from your transaction history?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (removeTransaction(existingTx.id)) {
              router.back();
            }
          },
        },
      ]
    );
  };

  const renderAccountRow = (label: string) => (
    <View>
      <View style={styles.transferRow}>
        <Text style={[styles.transferLabel, { color: colors.textSecondary }]}>
          {label}
        </Text>
        <Pressable
          onPress={() =>
            setOpenDrawer((prev) => (prev === "account" ? null : "account"))
          }
          style={({ pressed }) => [
            styles.partyTrigger,
            {
              borderRadius: radii.md,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <View
            style={[
              styles.partyAvatar,
              {
                borderRadius: radii.pill,
                backgroundColor: accountMeta.isGpayTone
                  ? colors.gpayBg
                  : colors.surface,
                borderWidth: accountMeta.isGpayTone ? 0 : 1,
                borderColor: colors.separator,
              },
            ]}
          >
            <Text
              style={[
                styles.partyAvatarText,
                {
                  color: accountMeta.isGpayTone ? colors.gpayText : colors.text,
                },
              ]}
            >
              {accountMeta.badge}
            </Text>
          </View>
          <Text style={[styles.partyName, { color: colors.text }]}>
            {account}
          </Text>
          <ChevronIcon size={12} color={colors.textTertiary} direction="down" />
        </Pressable>
      </View>

      {openDrawer === "account" ? (
        <View
          style={[
            styles.inlineDrawer,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.md,
            },
          ]}
        >
          <View style={styles.chipWrap}>
            {TRANSACTION_ACCOUNTS.map((src) => {
              const active = src === account;
              return (
                <PillButton
                  key={src}
                  label={src}
                  variant={active ? "primary" : "card"}
                  size="sm"
                  style={
                    active
                      ? undefined
                      : {
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.separator,
                        }
                  }
                  onPress={() => {
                    setAccount(src);
                    setOpenDrawer(null);
                  }}
                />
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );

  const renderCounterpartyRow = (label: string, placeholder: string) => (
    <View style={styles.transferRow}>
      <Text style={[styles.transferLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <View style={styles.partyInputWrap}>
        <View
          style={[
            styles.partyAvatar,
            {
              borderRadius: radii.pill,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.partyAvatarText, { color: colors.text }]}>
            {monogram}
          </Text>
        </View>
        {isEditMode ? (
          <Text
            style={[styles.readonlyParty, { color: colors.text }]}
            numberOfLines={1}
          >
            {counterparty}
          </Text>
        ) : (
          <TextInput
            value={counterparty}
            onChangeText={setCounterparty}
            placeholder={placeholder}
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="words"
            returnKeyType="next"
            style={[styles.inlineTextInput, { color: colors.text }]}
          />
        )}
      </View>
    </View>
  );

  return (
    <Pressable
      style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
      onPress={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.kav}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheetPanel,
            {
              backgroundColor: colors.card,
              borderTopLeftRadius: radii.sheetLg,
              borderTopRightRadius: radii.sheetLg,
              paddingBottom: Math.max(insets.bottom, 22),
            },
          ]}
        >
          {/* Sheet Top: Handle, Close ×, Debit/Credit Toggle */}
          <View style={styles.sheetTop}>
            <View
              style={[
                styles.sheetHandle,
                {
                  backgroundColor: colors.borderStrong,
                  borderRadius: radii.pill,
                },
              ]}
            />
            <Pressable
              onPress={handleCancel}
              accessibilityLabel="Close"
              style={({ pressed }) => [
                styles.closeBtn,
                {
                  backgroundColor: pressed
                    ? colors.borderStrong
                    : colors.surface,
                  borderColor: colors.separator,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <CloseIcon size={12} color={colors.textSecondary} />
            </Pressable>

            <View
              style={[
                styles.typeToggle,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Pressable
                onPress={() => {
                  setDirection("debit");
                  if (openDrawer === "account") {
                    setOpenDrawer(null);
                  }
                }}
                style={[
                  styles.typeBtn,
                  { borderRadius: radii.pill },
                  !isCredit && { backgroundColor: colors.text },
                ]}
              >
                <Text
                  style={[
                    styles.typeBtnText,
                    { color: !isCredit ? colors.bg : colors.textSecondary },
                  ]}
                >
                  Debit
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setDirection("credit");
                  if (openDrawer === "account") {
                    setOpenDrawer(null);
                  }
                }}
                style={[
                  styles.typeBtn,
                  { borderRadius: radii.pill },
                  isCredit && { backgroundColor: colors.success },
                ]}
              >
                <Text
                  style={[
                    styles.typeBtnText,
                    { color: isCredit ? "#FFFFFF" : colors.textSecondary },
                  ]}
                >
                  Credit
                </Text>
              </Pressable>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {isFallback && pendingFallback ? (
              <BorderedCard warning style={styles.fallbackCard}>
                <View style={styles.fallbackTitleRow}>
                  <StatusDot size={7} tone="warning" />
                  <Text
                    style={[styles.fallbackTitle, { color: colors.warning }]}
                  >
                    Shared image did not match GPay format
                  </Text>
                </View>
                <Text
                  style={[
                    styles.fallbackReason,
                    { color: colors.textSecondary },
                  ]}
                >
                  {pendingFallback.rawTitle
                    ? `Received title: "${pendingFallback.rawTitle}"`
                    : pendingFallback.reason}
                </Text>
                {pendingFallback.imageUri ? (
                  <Image
                    source={{ uri: pendingFallback.imageUri }}
                    style={[
                      styles.fallbackImage,
                      { backgroundColor: colors.surface },
                    ]}
                    resizeMode="contain"
                  />
                ) : null}
              </BorderedCard>
            ) : null}

            {/* Draggable Tick Ruler + Tappable Amount */}
            <View style={styles.rulerSection}>
              <AmountRuler
                amountMinor={amountMinor}
                onChangeMinor={setAmountMinor}
              />
              <Pressable
                onPress={() => setNumpadOpen(true)}
                accessibilityLabel="Enter amount manually"
                style={({ pressed }) => [
                  styles.amountTrigger,
                  {
                    borderRadius: radii.xl,
                    backgroundColor: pressed ? colors.surface : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.amountText,
                    { color: isCredit ? colors.success : colors.text },
                  ]}
                >
                  {formatBigAmount(amountMinor, direction)}
                </Text>
              </Pressable>
              <Text style={[styles.amountHint, { color: colors.textTertiary }]}>
                Drag ruler or tap amount
              </Text>
            </View>

            {/* Dashed From / To Card */}
            <View
              style={[
                styles.transferCard,
                {
                  borderColor: colors.borderStrong,
                  borderRadius: radii.md,
                  backgroundColor: colors.card,
                },
              ]}
            >
              {isCredit ? (
                <>
                  {renderCounterpartyRow("From", "Sender name")}
                  <View
                    style={[
                      styles.transferDivider,
                      { backgroundColor: colors.separator },
                    ]}
                  />
                  {renderAccountRow("To")}
                </>
              ) : (
                <>
                  {renderAccountRow("From")}
                  <View
                    style={[
                      styles.transferDivider,
                      { backgroundColor: colors.separator },
                    ]}
                  />
                  {renderCounterpartyRow("To", "Recipient or merchant")}
                </>
              )}
            </View>

            {/* Detail Rows: Category, Date & Time, Description */}
            <View style={styles.detailList}>
              <View style={styles.detailRow}>
                <Text
                  style={[styles.detailKey, { color: colors.textSecondary }]}
                >
                  Category
                </Text>
                <Pressable
                  onPress={() =>
                    setOpenDrawer((prev) =>
                      prev === "category" ? null : "category"
                    )
                  }
                  style={({ pressed }) => [
                    styles.detailValBtn,
                    {
                      borderRadius: radii.md,
                      backgroundColor: pressed ? colors.surface : "transparent",
                    },
                  ]}
                >
                  <StatusDot
                    size={8}
                    color={
                      selectedCategory?.color ??
                      (selectedCategoryId === null
                        ? colors.warning
                        : colors.textTertiary)
                    }
                  />
                  <Text style={[styles.detailValText, { color: colors.text }]}>
                    {selectedCategory?.name ?? "Uncategorized"}
                  </Text>
                  <ChevronIcon
                    size={12}
                    color={colors.textTertiary}
                    direction="right"
                  />
                </Pressable>
              </View>

              {openDrawer === "category" ? (
                <View
                  style={[
                    styles.inlineDrawer,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.chipWrap}>
                    <PillButton
                      label="Uncategorized"
                      variant={
                        selectedCategoryId === null ? "primary" : "card"
                      }
                      size="sm"
                      style={
                        selectedCategoryId === null
                          ? undefined
                          : {
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.separator,
                            }
                      }
                      leadingDotColor={
                        selectedCategoryId === null ? undefined : colors.warning
                      }
                      onPress={() => {
                        setSelectedCategoryId(null);
                        setOpenDrawer(null);
                      }}
                    />
                    {categories.map((cat) => {
                      const active = selectedCategoryId === cat.id;
                      return (
                        <PillButton
                          key={cat.id}
                          label={cat.name}
                          variant={active ? "primary" : "card"}
                          size="sm"
                          style={
                            active
                              ? undefined
                              : {
                                  backgroundColor: colors.card,
                                  borderWidth: 1,
                                  borderColor: colors.separator,
                                }
                          }
                          leadingDotColor={
                            active ? undefined : (cat.color ?? undefined)
                          }
                          onPress={() => {
                            setSelectedCategoryId(cat.id);
                            setOpenDrawer(null);
                          }}
                        />
                      );
                    })}
                  </View>

                  {selectedCategoryId !== null ? (
                    <View
                      style={[
                        styles.rememberMini,
                        { borderTopColor: colors.separator },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rememberMiniText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        Remember for{" "}
                        {counterparty.trim() ||
                          (isCredit ? "sender" : "recipient")}
                      </Text>
                      <Switch
                        value={rememberForRecipient}
                        onValueChange={setRememberForRecipient}
                        trackColor={{
                          false: colors.separator,
                          true: colors.accent,
                        }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View
                style={[
                  styles.detailRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: colors.separator,
                  },
                ]}
              >
                <Text
                  style={[styles.detailKey, { color: colors.textSecondary }]}
                >
                  Date & Time
                </Text>
                <Pressable
                  onPress={() =>
                    setOpenDrawer((prev) =>
                      prev === "datetime" ? null : "datetime"
                    )
                  }
                  style={({ pressed }) => [
                    styles.detailValBtn,
                    {
                      borderRadius: radii.md,
                      backgroundColor: pressed ? colors.surface : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.detailValText,
                      styles.tabular,
                      { color: colors.text },
                    ]}
                  >
                    {formatTransactionDate(occurredAt)}
                  </Text>
                  <ChevronIcon
                    size={12}
                    color={colors.textTertiary}
                    direction="right"
                  />
                </Pressable>
              </View>

              {openDrawer === "datetime" ? (
                <View
                  style={[
                    styles.inlineDrawer,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.chipWrap}>
                    <PillButton
                      label="Now"
                      variant="card"
                      size="sm"
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.separator,
                      }}
                      onPress={() => applyTimestamp(Date.now())}
                    />
                    <PillButton
                      label="Yesterday"
                      variant="card"
                      size="sm"
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.separator,
                      }}
                      onPress={() =>
                        applyTimestamp(Date.now() - 24 * 60 * 60 * 1000)
                      }
                    />
                    <PillButton
                      label="-1 hr"
                      variant="card"
                      size="sm"
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.separator,
                      }}
                      onPress={() =>
                        applyTimestamp(occurredAt - 60 * 60 * 1000)
                      }
                    />
                    <PillButton
                      label="-1 day"
                      variant="card"
                      size="sm"
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.separator,
                      }}
                      onPress={() =>
                        applyTimestamp(occurredAt - 24 * 60 * 60 * 1000)
                      }
                    />
                  </View>

                  <View style={styles.dtInputsRow}>
                    <TextInput
                      value={dateText}
                      onChangeText={setDateText}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textTertiary}
                      style={[
                        styles.dtInput,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.separator,
                          borderRadius: radii.sm,
                          color: colors.text,
                        },
                      ]}
                    />
                    <TextInput
                      value={timeText}
                      onChangeText={setTimeText}
                      placeholder="HH:MM"
                      placeholderTextColor={colors.textTertiary}
                      style={[
                        styles.dtInput,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.separator,
                          borderRadius: radii.sm,
                          color: colors.text,
                        },
                      ]}
                    />
                    <PillButton
                      label="Apply"
                      variant="primary"
                      size="sm"
                      onPress={handleApplyDateTimeInputs}
                    />
                  </View>

                  {dtHint ? (
                    <Text style={[styles.dtHint, { color: colors.danger }]}>
                      {dtHint}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View
                style={[
                  styles.detailRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: colors.separator,
                  },
                ]}
              >
                <Text
                  style={[styles.detailKey, { color: colors.textSecondary }]}
                >
                  Description
                </Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Add a note..."
                  placeholderTextColor={colors.textTertiary}
                  returnKeyType="done"
                  style={[styles.inlineTextInput, { color: colors.text }]}
                />
              </View>
            </View>

            {validationError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {validationError}
              </Text>
            ) : null}

            <PillButton
              label={isEditMode ? "Save Changes" : "Confirm"}
              variant="primary"
              size="lg"
              fullWidth
              onPress={handleSave}
              style={styles.confirmBtn}
            />

            {isEditMode ? (
              <PillButton
                label="Delete Transaction"
                variant="dangerText"
                size="md"
                fullWidth
                onPress={handleDelete}
                style={styles.deleteBtn}
              />
            ) : null}
          </ScrollView>
        </Pressable>
      </KeyboardAvoidingView>

      <AmountNumpadModal
        visible={numpadOpen}
        initialAmountMinor={amountMinor}
        onApply={(nextMinor) => {
          setAmountMinor(nextMinor);
          setNumpadOpen(false);
        }}
        onClose={() => setNumpadOpen(false)}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  kav: {
    width: "100%",
    maxHeight: "92%",
  },
  sheetPanel: {
    paddingTop: 10,
    paddingHorizontal: 20,
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  sheetTop: {
    alignItems: "center",
    marginBottom: 14,
    position: "relative",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    marginBottom: 8,
  },
  closeBtn: {
    position: "absolute",
    right: 0,
    top: 4,
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  typeToggle: {
    flexDirection: "row",
    padding: 3,
    gap: 2,
    marginTop: 4,
  },
  typeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 18,
  },
  typeBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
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
  },
  fallbackReason: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  fallbackImage: {
    width: "100%",
    height: 150,
    borderRadius: 10,
    marginTop: 4,
  },
  rulerSection: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 12,
  },
  amountTrigger: {
    paddingVertical: 4,
    paddingHorizontal: 14,
    marginTop: 2,
  },
  amountText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 38,
    letterSpacing: -1.3,
    lineHeight: 44,
    fontVariant: ["tabular-nums"],
  },
  amountHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11,
    marginTop: 2,
  },
  transferCard: {
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 4,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 46,
  },
  transferDivider: {
    height: 1,
  },
  transferLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    flexShrink: 0,
  },
  partyTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginRight: -8,
  },
  partyAvatar: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  partyAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
  },
  partyName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  partyInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    minWidth: 0,
  },
  readonlyParty: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    textAlign: "right",
    flexShrink: 1,
  },
  inlineTextInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    textAlign: "right",
    paddingVertical: 6,
  },
  detailList: {
    paddingHorizontal: 4,
    paddingBottom: 10,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 44,
    paddingVertical: 4,
  },
  detailKey: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    flexShrink: 0,
  },
  detailValBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginRight: -8,
  },
  detailValText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  inlineDrawer: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  rememberMini: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  rememberMiniText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  dtInputsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  dtInput: {
    flex: 1,
    height: 36,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  dtHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11,
    marginTop: 6,
  },
  errorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    marginBottom: 4,
  },
  confirmBtn: {
    marginTop: 8,
  },
  deleteBtn: {
    marginTop: 6,
  },
});
