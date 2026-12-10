import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { AmountRuler } from "@/components/AmountRuler";
import { DateTimePickerModal } from "@/components/DateTimePickerModal";
import { NoteInputModal } from "@/components/NoteInputModal";
import {
  RecipientPickerModal,
  type RecipientSelection,
} from "@/components/RecipientPickerModal";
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

type OpenDrawer = "account" | "category" | null;

const MAX_AMOUNT_MINOR = 50_000_000;
const QUICK_ADD_RUPEES = [50, 100, 500] as const;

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

function formatBigAmount(
  amountMinor: number,
  direction: TransactionDirection
): string {
  const formatted = formatMinorCurrency(amountMinor);
  const clean = amountMinor % 100 === 0 ? formatted.slice(0, -3) : formatted;
  return direction === "credit" ? `+${clean}` : clean;
}

interface AmountDisplayHandle {
  setLiveMinor: (minor: number) => void;
}

const AmountDisplay = memo(
  forwardRef<
    AmountDisplayHandle,
    {
      amountMinor: number;
      direction: TransactionDirection;
      color: string;
    }
  >(function AmountDisplay({ amountMinor, direction, color }, ref) {
    const [displayMinor, setDisplayMinor] = useState(amountMinor);

    useEffect(() => {
      setDisplayMinor(amountMinor);
    }, [amountMinor]);

    useImperativeHandle(ref, () => ({ setLiveMinor: setDisplayMinor }), []);

    return (
      <Text style={[styles.amountText, { color }]}>
        {formatBigAmount(displayMinor, direction)}
      </Text>
    );
  })
);

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const isFallback = params.mode === "fallback";

  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const recipients = useTransactionStore((s) => s.recipients);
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
  const [categoryAutoApplied, setCategoryAutoApplied] =
    useState<boolean>(false);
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
  const [recipientModalOpen, setRecipientModalOpen] = useState<boolean>(false);
  const [dtModalOpen, setDtModalOpen] = useState<boolean>(false);
  const [noteModalOpen, setNoteModalOpen] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const amountDisplayRef = useRef<AmountDisplayHandle>(null);
  const liveAmountRef = useRef<number>(amountMinor);
  liveAmountRef.current = amountMinor;

  const handleRulerDragStateChange = useCallback((dragging: boolean) => {
    scrollViewRef.current?.setNativeProps({ scrollEnabled: !dragging });
  }, []);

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

  const handleLiveAmountChange = useCallback((nextMinor: number) => {
    liveAmountRef.current = nextMinor;
    amountDisplayRef.current?.setLiveMinor(nextMinor);
  }, []);

  const handleCommitAmount = useCallback((nextMinor: number) => {
    liveAmountRef.current = nextMinor;
    setAmountMinor(nextMinor);
  }, []);

  const handleQuickAdd = (rupees: number) => {
    const nextMinor = Math.min(
      MAX_AMOUNT_MINOR,
      liveAmountRef.current + rupees * 100
    );
    liveAmountRef.current = nextMinor;
    setAmountMinor(nextMinor);
  };

  const handleSelectRecipient = (selection: RecipientSelection) => {
    setCounterparty(selection.displayName);
    if (selection.isExisting && selection.categoryId !== null) {
      setSelectedCategoryId(selection.categoryId);
      setCategoryAutoApplied(true);
    } else if (!selection.isExisting) {
      setCategoryAutoApplied(false);
    }
    setRecipientModalOpen(false);
    setValidationError(null);
  };

  const handleCancel = () => {
    if (isFallback) {
      clearPendingFallback();
    }
    router.back();
  };

  const handleSave = () => {
    setValidationError(null);
    const effectiveAmountMinor = liveAmountRef.current;

    if (
      !Number.isSafeInteger(effectiveAmountMinor) ||
      effectiveAmountMinor <= 0
    ) {
      setValidationError("Enter a positive amount.");
      return;
    }

    const cleanDescription = description.trim() || null;

    if (isEditMode && existingTx) {
      const ok = editTransaction(existingTx.id, {
        amountMinor: effectiveAmountMinor,
        direction,
        occurredAt,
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
      amountMinor: effectiveAmountMinor,
      direction,
      occurredAt,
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
              borderRadius: radii.sm,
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
      {isEditMode ? (
        <View style={styles.partyReadonlyWrap}>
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
          <Text
            style={[styles.readonlyParty, { color: colors.text }]}
            numberOfLines={1}
          >
            {counterparty}
          </Text>
        </View>
      ) : (
        <Pressable
          onPress={() => setRecipientModalOpen(true)}
          accessibilityLabel={`Select ${label}`}
          style={({ pressed }) => [
            styles.partyTrigger,
            {
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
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
          <Text
            style={[
              styles.partyName,
              !counterparty.trim() && styles.partyPlaceholder,
              {
                color: counterparty.trim() ? colors.text : colors.textTertiary,
              },
            ]}
            numberOfLines={1}
          >
            {counterparty.trim() || placeholder}
          </Text>
          <ChevronIcon
            size={12}
            color={colors.textTertiary}
            direction="right"
          />
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={styles.backdrop}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
        onPress={handleCancel}
        accessibilityLabel="Dismiss sheet"
      />
      <View style={styles.sheetWrapper}>
        <View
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
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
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

            {/* Draggable Tick Ruler + Tappable Amount + Quick Add */}
            <View style={styles.rulerSection}>
              <AmountRuler
                amountMinor={amountMinor}
                onLiveChange={handleLiveAmountChange}
                onCommitMinor={handleCommitAmount}
                onDragStateChange={handleRulerDragStateChange}
              />
              <Pressable
                onPress={() => {
                  setAmountMinor(liveAmountRef.current);
                  setNumpadOpen(true);
                }}
                accessibilityLabel="Enter amount manually"
                style={({ pressed }) => [
                  styles.amountTrigger,
                  {
                    borderRadius: radii.md,
                    backgroundColor: pressed ? colors.surface : "transparent",
                  },
                ]}
              >
                <AmountDisplay
                  ref={amountDisplayRef}
                  amountMinor={amountMinor}
                  direction={direction}
                  color={isCredit ? colors.success : colors.text}
                />
              </Pressable>
              <Text style={[styles.amountHint, { color: colors.textTertiary }]}>
                Drag ruler or tap amount
              </Text>

              <View style={styles.quickAmountsRow}>
                {QUICK_ADD_RUPEES.map((rupees) => (
                  <Pressable
                    key={rupees}
                    onPress={() => handleQuickAdd(rupees)}
                    style={({ pressed }) => [
                      styles.quickAddPill,
                      {
                        borderColor: pressed
                          ? colors.borderStrong
                          : colors.separator,
                        backgroundColor: pressed
                          ? colors.surface
                          : "transparent",
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickAddText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      +{rupees}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Taller Dashed From / To Card */}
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
                  {renderCounterpartyRow("From", "Select sender")}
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
                  {renderCounterpartyRow("To", "Select recipient")}
                </>
              )}
            </View>

            {/* Detail Rows: Category, Date & Time, Note */}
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
                      borderRadius: radii.sm,
                      backgroundColor: pressed ? colors.surface : "transparent",
                    },
                  ]}
                >
                  <StatusDot
                    size={7}
                    color={
                      selectedCategory?.color ??
                      (selectedCategoryId === null
                        ? colors.warning
                        : colors.textTertiary)
                    }
                  />
                  <Text
                    style={[styles.detailValText, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {selectedCategory?.name ?? "Uncategorized"}
                  </Text>
                  {categoryAutoApplied && selectedCategory ? (
                    <View
                      style={[
                        styles.autoBadge,
                        {
                          backgroundColor: colors.successSoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.autoBadgeText, { color: colors.success }]}
                      >
                        Auto
                      </Text>
                    </View>
                  ) : null}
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
                        setCategoryAutoApplied(false);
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
                            setCategoryAutoApplied(false);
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
                  Date &amp; Time
                </Text>
                <Pressable
                  onPress={() => setDtModalOpen(true)}
                  style={({ pressed }) => [
                    styles.detailValBtn,
                    {
                      borderRadius: radii.sm,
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
                  Note
                </Text>
                <Pressable
                  onPress={() => setNoteModalOpen(true)}
                  style={({ pressed }) => [
                    styles.detailValBtn,
                    {
                      borderRadius: radii.sm,
                      backgroundColor: pressed ? colors.surface : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.detailValText,
                      !description.trim() && styles.notePlaceholder,
                      {
                        color: description.trim()
                          ? colors.text
                          : colors.textTertiary,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {description.trim() || "Add a note..."}
                  </Text>
                  <ChevronIcon
                    size={12}
                    color={colors.textTertiary}
                    direction="right"
                  />
                </Pressable>
              </View>
            </View>

            <View style={styles.bottomActions}>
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
            </View>
          </ScrollView>
        </View>
      </View>

      {numpadOpen ? (
        <AmountNumpadModal
          visible
          initialAmountMinor={liveAmountRef.current}
          onApply={(nextMinor) => {
            liveAmountRef.current = nextMinor;
            setAmountMinor(nextMinor);
            setNumpadOpen(false);
          }}
          onClose={() => setNumpadOpen(false)}
        />
      ) : null}

      {recipientModalOpen ? (
        <RecipientPickerModal
          visible
          direction={direction}
          recipients={recipients}
          onSelect={handleSelectRecipient}
          onClose={() => setRecipientModalOpen(false)}
        />
      ) : null}

      {dtModalOpen ? (
        <DateTimePickerModal
          visible
          initialEpochMs={occurredAt}
          onApply={(nextMs) => {
            setOccurredAt(nextMs);
            setDtModalOpen(false);
          }}
          onClose={() => setDtModalOpen(false)}
        />
      ) : null}

      {noteModalOpen ? (
        <NoteInputModal
          visible
          initialValue={description}
          onSave={(nextNote) => {
            setDescription(nextNote);
            setNoteModalOpen(false);
          }}
          onClose={() => setNoteModalOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetWrapper: {
    width: "100%",
    minHeight: "78%",
    maxHeight: "92%",
  },
  sheetPanel: {
    flex: 1,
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
  scrollContent: {
    flexGrow: 1,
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
    height: 140,
    borderRadius: 10,
    marginTop: 4,
  },
  rulerSection: {
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 18,
  },
  amountTrigger: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  amountText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 42,
    letterSpacing: -1.4,
    lineHeight: 48,
    fontVariant: ["tabular-nums"],
  },
  amountHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11,
    marginTop: 2,
  },
  quickAmountsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 10,
  },
  quickAddPill: {
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  quickAddText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
  transferCard: {
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 54,
  },
  transferDivider: {
    height: 1,
  },
  transferLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    flexShrink: 0,
  },
  partyTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginRight: -8,
    maxWidth: "74%",
  },
  partyReadonlyWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    minWidth: 0,
  },
  partyAvatar: {
    width: 26,
    height: 26,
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
    flexShrink: 1,
  },
  partyPlaceholder: {
    fontFamily: FONT_FAMILY.medium,
  },
  readonlyParty: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    textAlign: "right",
    flexShrink: 1,
  },
  detailList: {
    paddingHorizontal: 4,
    paddingBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    paddingVertical: 4,
  },
  detailKey: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    flexShrink: 0,
  },
  detailValBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginRight: -8,
    maxWidth: "68%",
  },
  detailValText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  notePlaceholder: {
    fontFamily: FONT_FAMILY.medium,
  },
  autoBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  autoBadgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10,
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
  bottomActions: {
    marginTop: "auto",
    paddingTop: 8,
  },
  errorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    marginBottom: 8,
  },
  deleteBtn: {
    marginTop: 6,
  },
});
