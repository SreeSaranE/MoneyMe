import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { AccountPickerModal } from "@/components/AccountPickerModal";
import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { CategoryPickerModal } from "@/components/CategoryPickerModal";
import {
  AccountLogo,
  ArrowLeftIcon,
  BottomSheetModal,
  Calendar,
  CategoryBadge,
  CategoryIcon,
  ChevronIcon,
  CloseIcon,
  KeyboardAwareView,
  useConfirmDialog,
} from "@/components/ui";
import {
  TRANSACTION_ACCOUNTS,
  type RecurringInterval,
  type RecurringReminderDays,
} from "@/data/db/types";
import type { CashflowDirection } from "@/features/parser/types";
import {
  formatIntervalLabel,
  formatPayDateLabel,
  getDaysInMonth,
  RECURRING_SHORT_MONTHS,
  RECURRING_WEEKDAYS,
  RECURRING_WEEKDAYS_FULL,
} from "@/features/recurring/recurringService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatTransactionDate,
  formatTrimmedCurrency,
} from "@/utils/formatters";

const INTERVALS: readonly RecurringInterval[] = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
];

const REMINDER_OPTIONS: readonly {
  value: RecurringReminderDays;
  label: string;
}[] = [
  { value: null, label: "Off" },
  { value: 0, label: "Due day" },
  { value: 1, label: "1d before" },
  { value: 3, label: "3d before" },
];

const DAY_NUMBERS = Array.from({ length: 31 }, (_, i) => i + 1);

function getStartOfTodayMs(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

export default function RecurringFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = typeof params.id === "string" ? params.id.trim() : "";
  const parsedId = rawId.length > 0 ? Number(rawId) : null;
  const editingId =
    parsedId !== null && Number.isSafeInteger(parsedId) && parsedId > 0
      ? parsedId
      : null;

  const { colors, isDark, radii } = useTheme();
  const { confirm } = useConfirmDialog();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const dateSheetScrollMaxHeight = Math.max(
    460,
    Math.round(windowHeight * 0.88) - Math.max(insets.bottom, 22) - 72
  );
  const isFocused = useIsFocused();
  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const tonalBg = isDark ? colors.surface : colors.separator;

  const recurringPayments = useTransactionStore((s) => s.recurringPayments);
  const categories = useTransactionStore((s) => s.categories);
  const storeAccounts = useTransactionStore((s) => s.accounts);
  const addRecurringPayment = useTransactionStore((s) => s.addRecurringPayment);
  const editRecurringPayment = useTransactionStore(
    (s) => s.editRecurringPayment
  );
  const removeRecurringPayment = useTransactionStore(
    (s) => s.removeRecurringPayment
  );

  const existingItem = useMemo(
    () =>
      editingId !== null
        ? recurringPayments.find((r) => r.id === editingId) ?? null
        : null,
    [editingId, recurringPayments]
  );
  const isEditMode = existingItem !== null;

  const availableAccounts = useMemo(() => {
    const base =
      storeAccounts.length > 0 ? [...storeAccounts] : [...TRANSACTION_ACCOUNTS];
    if (
      existingItem?.account &&
      !base.some((a) => a.toLowerCase() === existingItem.account.toLowerCase())
    ) {
      base.push(existingItem.account);
    }
    return base;
  }, [storeAccounts, existingItem?.account]);

  const defaultToday = useMemo(() => getStartOfTodayMs(), []);
  const defaultDateObj = useMemo(() => new Date(defaultToday), [defaultToday]);

  const [direction, setDirection] = useState<CashflowDirection>(
    () => existingItem?.direction ?? "debit"
  );
  const [name, setName] = useState<string>(() => existingItem?.name ?? "");
  const [amountMinor, setAmountMinor] = useState<number>(
    () => existingItem?.amountMinor ?? 0
  );
  const [interval, setInterval] = useState<RecurringInterval>(
    () => existingItem?.interval ?? "monthly"
  );
  const [dayOfMonth, setDayOfMonth] = useState<number>(
    () => existingItem?.dayOfMonth ?? defaultDateObj.getDate()
  );
  const [dayOfWeek, setDayOfWeek] = useState<number>(
    () => existingItem?.dayOfWeek ?? defaultDateObj.getDay()
  );
  const [monthOfYear, setMonthOfYear] = useState<number>(
    () => existingItem?.monthOfYear ?? defaultDateObj.getMonth()
  );
  const [startDate, setStartDate] = useState<number>(
    () => existingItem?.startDate ?? defaultToday
  );
  const [note, setNote] = useState<string>(() => existingItem?.note ?? "");
  const [account, setAccount] = useState<string>(
    () => existingItem?.account ?? availableAccounts[0] ?? "GPay"
  );
  const [categoryId, setCategoryId] = useState<number | null>(
    () => existingItem?.categoryId ?? null
  );
  const [autoLog, setAutoLog] = useState<boolean>(
    () => existingItem?.autoLog ?? false
  );
  const [reminderDaysBefore, setReminderDaysBefore] =
    useState<RecurringReminderDays>(
      () => existingItem?.reminderDaysBefore ?? null
    );
  const [validationError, setValidationError] = useState<string | null>(null);

  const [amountModalOpen, setAmountModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);

  const hydratedIdRef = useRef<number | null>(existingItem?.id ?? null);
  useEffect(() => {
    if (existingItem && hydratedIdRef.current !== existingItem.id) {
      hydratedIdRef.current = existingItem.id;
      setDirection(existingItem.direction);
      setName(existingItem.name);
      setAmountMinor(existingItem.amountMinor);
      setInterval(existingItem.interval);
      setDayOfMonth(existingItem.dayOfMonth ?? defaultDateObj.getDate());
      setDayOfWeek(existingItem.dayOfWeek ?? defaultDateObj.getDay());
      setMonthOfYear(existingItem.monthOfYear ?? defaultDateObj.getMonth());
      setStartDate(existingItem.startDate);
      setNote(existingItem.note ?? "");
      setAccount(existingItem.account);
      setCategoryId(existingItem.categoryId);
      setAutoLog(existingItem.autoLog);
      setReminderDaysBefore(existingItem.reminderDaysBefore);
    }
  }, [existingItem, defaultDateObj]);

  const directionCategories = useMemo(
    () => categories.filter((c) => c.direction === direction),
    [categories, direction]
  );

  const selectedCategory = useMemo(
    () =>
      categoryId !== null
        ? directionCategories.find((c) => c.id === categoryId) ?? null
        : null,
    [categoryId, directionCategories]
  );

  const navigateExit = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/recurring");
    }
  }, []);

  const hasUnsavedChanges = useMemo(() => {
    if (isEditMode && existingItem) {
      return (
        name.trim() !== existingItem.name ||
        amountMinor !== existingItem.amountMinor ||
        direction !== existingItem.direction ||
        interval !== existingItem.interval ||
        (interval === "monthly" && dayOfMonth !== existingItem.dayOfMonth) ||
        (interval === "weekly" && dayOfWeek !== existingItem.dayOfWeek) ||
        (interval === "yearly" &&
          (monthOfYear !== existingItem.monthOfYear ||
            dayOfMonth !== existingItem.dayOfMonth)) ||
        (interval === "daily" && startDate !== existingItem.startDate) ||
        note.trim() !== (existingItem.note ?? "") ||
        account !== existingItem.account ||
        categoryId !== existingItem.categoryId ||
        autoLog !== existingItem.autoLog ||
        reminderDaysBefore !== existingItem.reminderDaysBefore
      );
    }
    return (
      name.trim().length > 0 || amountMinor > 0 || note.trim().length > 0
    );
  }, [
    isEditMode,
    existingItem,
    name,
    amountMinor,
    direction,
    interval,
    dayOfMonth,
    dayOfWeek,
    monthOfYear,
    startDate,
    note,
    account,
    categoryId,
    autoLog,
    reminderDaysBefore,
  ]);

  const handleRequestExit = useCallback(() => {
    if (!hasUnsavedChanges) {
      navigateExit();
      return;
    }
    confirm({
      title: "Discard changes?",
      message: isEditMode
        ? "Discard your unsaved edits to this recurring payment?"
        : "Discard this new recurring payment?",
      actions: [
        { label: "Keep Editing", tone: "cancel" },
        { label: "Discard", tone: "danger", onPress: navigateExit },
      ],
    });
  }, [confirm, hasUnsavedChanges, isEditMode, navigateExit]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleRequestExit();
      return true;
    });
    return () => sub.remove();
  }, [isFocused, handleRequestExit]);

  const handleChangeDirection = useCallback((nextDir: CashflowDirection) => {
    setDirection(nextDir);
    setCategoryId(null);
    setValidationError(null);
  }, []);

  const handleSave = useCallback(() => {
    Keyboard.dismiss();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Enter a payment name.");
      return;
    }
    if (amountMinor <= 0) {
      setValidationError("Enter a positive amount.");
      return;
    }
    setValidationError(null);

    const payload = {
      name: trimmedName,
      amountMinor,
      direction,
      interval,
      dayOfMonth:
        interval === "monthly" || interval === "yearly" ? dayOfMonth : null,
      dayOfWeek: interval === "weekly" ? dayOfWeek : null,
      monthOfYear: interval === "yearly" ? monthOfYear : null,
      startDate,
      account,
      categoryId: selectedCategory?.id ?? null,
      note: note.trim() || null,
      autoLog,
      reminderDaysBefore,
    };

    const ok = isEditMode
      ? editRecurringPayment(existingItem!.id, payload)
      : addRecurringPayment(payload);
    if (ok) {
      navigateExit();
    }
  }, [
    name,
    amountMinor,
    direction,
    interval,
    dayOfMonth,
    dayOfWeek,
    monthOfYear,
    startDate,
    account,
    selectedCategory?.id,
    note,
    autoLog,
    reminderDaysBefore,
    isEditMode,
    existingItem,
    editRecurringPayment,
    addRecurringPayment,
    navigateExit,
  ]);

  const handleDelete = useCallback(() => {
    if (!existingItem) {
      return;
    }
    confirm({
      title: `Delete "${existingItem.name}"?`,
      message:
        "Remove this recurring payment from your schedule? Past logged transactions are kept.",
      actions: [
        { label: "Cancel", tone: "cancel" },
        {
          label: "Delete",
          tone: "danger",
          onPress: () => {
            if (removeRecurringPayment(existingItem.id)) {
              navigateExit();
            }
          },
        },
      ],
    });
  }, [confirm, existingItem, removeRecurringPayment, navigateExit]);

  const isCredit = direction === "credit";
  const amountDisplay =
    amountMinor > 0 ? formatTrimmedCurrency(amountMinor, "INR") : "₹0";
  const maxDayInSelectedMonth = getDaysInMonth(2024, monthOfYear); // Leap year allows selecting Feb 29

  const scheduleSummaryLabel =
    interval === "daily"
      ? formatTransactionDate(startDate).split(",")[0] ?? "Today"
      : formatPayDateLabel({ interval, dayOfMonth, dayOfWeek, monthOfYear });

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.root, { backgroundColor: colors.canvas }]}
    >
      {/* Centered Header Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
        <Pressable
          onPress={handleRequestExit}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {isEditMode ? "Edit Recurring" : "New Recurring"}
          </Text>
        </View>

        <View style={styles.topBarSpacer} />
      </View>

      <KeyboardAwareView style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {/* Card 1: Direction, Name, Amount (NO amount suggestion chips) */}
          <View
            style={[
              styles.card,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <View
              style={[
                styles.dirTrack,
                { backgroundColor: tonalBg, borderRadius: radii.pill },
              ]}
            >
              <Pressable
                onPress={() => handleChangeDirection("debit")}
                accessibilityRole="tab"
                accessibilityState={{ selected: !isCredit }}
                style={[
                  styles.dirPill,
                  {
                    borderRadius: radii.pill,
                    backgroundColor: !isCredit
                      ? colors.inkIsland
                      : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dirPillText,
                    {
                      color: !isCredit
                        ? colors.inkIslandText
                        : colors.textSecondary,
                      fontFamily: !isCredit
                        ? FONT_FAMILY.semiBold
                        : FONT_FAMILY.medium,
                    },
                  ]}
                >
                  Expense
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleChangeDirection("credit")}
                accessibilityRole="tab"
                accessibilityState={{ selected: isCredit }}
                style={[
                  styles.dirPill,
                  {
                    borderRadius: radii.pill,
                    backgroundColor: isCredit
                      ? colors.accentGreen
                      : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dirPillText,
                    {
                      color: isCredit
                        ? colors.onAccentGreen
                        : colors.textSecondary,
                      fontFamily: isCredit
                        ? FONT_FAMILY.semiBold
                        : FONT_FAMILY.medium,
                    },
                  ]}
                >
                  Income
                </Text>
              </Pressable>
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Payment name
              </Text>
              <TextInput
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  setValidationError(null);
                }}
                placeholder="e.g. House Rent, Jio Fiber"
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="words"
                returnKeyType="done"
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Amount
              </Text>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setAmountModalOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Amount ${amountDisplay}. Tap to edit`}
                style={({ pressed }) => [
                  styles.amountField,
                  {
                    backgroundColor: pressed ? tonalBg : colors.surface,
                    borderColor: colors.separator,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.amountValue,
                    {
                      color:
                        amountMinor === 0
                          ? colors.textTertiary
                          : isCredit
                            ? colors.accentGreen
                            : colors.text,
                    },
                  ]}
                >
                  {isCredit && amountMinor > 0
                    ? `+${amountDisplay}`
                    : amountDisplay}
                </Text>
                <Text
                  style={[
                    styles.amountEditHint,
                    { color: colors.textTertiary },
                  ]}
                >
                  Tap to calculate
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Card 2: Interval, Pay Date, Note */}
          <View
            style={[
              styles.card,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Interval
              </Text>
              <View style={styles.intervalGrid}>
                {INTERVALS.map((iv) => {
                  const active = interval === iv;
                  return (
                    <Pressable
                      key={iv}
                      onPress={() => setInterval(iv)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.intervalChip,
                        {
                          backgroundColor: active ? colors.inkIsland : tonalBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.intervalChipText,
                          {
                            color: active
                              ? colors.inkIslandText
                              : colors.textSecondary,
                            fontFamily: active
                              ? FONT_FAMILY.semiBold
                              : FONT_FAMILY.medium,
                          },
                        ]}
                      >
                        {formatIntervalLabel(iv)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {interval === "weekly" ? (
              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  Pay day
                </Text>
                <View style={styles.dowRow}>
                  {RECURRING_WEEKDAYS.map((day, idx) => {
                    const active = dayOfWeek === idx;
                    return (
                      <Pressable
                        key={day}
                        onPress={() => setDayOfWeek(idx)}
                        accessibilityRole="button"
                        accessibilityLabel={RECURRING_WEEKDAYS_FULL[idx]}
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.dowChip,
                          {
                            backgroundColor: active
                              ? colors.inkIsland
                              : tonalBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dowChipText,
                            {
                              color: active
                                ? colors.inkIslandText
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {day[0]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text
                  style={[styles.helperText, { color: colors.textSecondary }]}
                >
                  Repeats every {RECURRING_WEEKDAYS_FULL[dayOfWeek]}.
                </Text>
              </View>
            ) : (
              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  {interval === "daily"
                    ? "Start date"
                    : interval === "yearly"
                      ? "Annual date"
                      : "Day of month"}
                </Text>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setDateModalOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Select pay date, currently ${scheduleSummaryLabel}`}
                  style={({ pressed }) => [
                    styles.pickerRow,
                    {
                      backgroundColor: pressed ? tonalBg : colors.surface,
                      borderColor: colors.separator,
                    },
                  ]}
                >
                  <Text style={[styles.pickerRowText, { color: colors.text }]}>
                    {scheduleSummaryLabel}
                  </Text>
                  <ChevronIcon
                    size={13}
                    color={colors.textTertiary}
                    direction="right"
                  />
                </Pressable>
                {interval === "monthly" && dayOfMonth >= 29 ? (
                  <Text
                    style={[styles.helperText, { color: colors.textSecondary }]}
                  >
                    Uses the last day in shorter months.
                  </Text>
                ) : interval === "daily" ? (
                  <Text
                    style={[styles.helperText, { color: colors.textSecondary }]}
                  >
                    Repeats every day starting from this date.
                  </Text>
                ) : null}
              </View>
            )}

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Note (optional)
              </Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Short note or reminder"
                placeholderTextColor={colors.textTertiary}
                returnKeyType="done"
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          </View>

          {/* Card 3: Link Account & Category */}
          <View
            style={[
              styles.card,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setAccountModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Account, ${account}`}
              style={({ pressed }) => [
                styles.linkRow,
                pressed && { opacity: 0.72 },
              ]}
            >
              <View style={styles.linkLeft}>
                <AccountLogo name={account} size={28} shape="rounded" />
                <View>
                  <Text
                    style={[styles.linkLabel, { color: colors.textSecondary }]}
                  >
                    Account
                  </Text>
                  <Text style={[styles.linkValue, { color: colors.text }]}>
                    {account}
                  </Text>
                </View>
              </View>
              <ChevronIcon
                size={13}
                color={colors.textTertiary}
                direction="right"
              />
            </Pressable>

            <View
              style={[styles.divider, { backgroundColor: colors.separator }]}
            />

            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setCategoryModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Category, ${
                selectedCategory ? selectedCategory.name : "Uncategorized"
              }`}
              style={({ pressed }) => [
                styles.linkRow,
                pressed && { opacity: 0.72 },
              ]}
            >
              <View style={styles.linkLeft}>
                {selectedCategory ? (
                  <CategoryBadge
                    icon={selectedCategory.icon}
                    color={selectedCategory.color}
                    size={28}
                  />
                ) : (
                  <View
                    style={[
                      styles.catBadge,
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <CategoryIcon
                      name="tag"
                      size={15}
                      color={colors.textSecondary}
                    />
                  </View>
                )}
                <View>
                  <Text
                    style={[styles.linkLabel, { color: colors.textSecondary }]}
                  >
                    Category
                  </Text>
                  <Text
                    style={[
                      styles.linkValue,
                      {
                        color: selectedCategory
                          ? colors.text
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {selectedCategory ? selectedCategory.name : "Uncategorized"}
                  </Text>
                </View>
              </View>
              <ChevronIcon
                size={13}
                color={colors.textTertiary}
                direction="right"
              />
            </Pressable>
          </View>

          {/* Card 4: Auto-log & Due-date Reminders */}
          <View
            style={[
              styles.card,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={[styles.switchTitle, { color: colors.text }]}>
                  Auto-log on due date
                </Text>
                <Text
                  style={[styles.switchSub, { color: colors.textSecondary }]}
                >
                  Automatically add to history when you open MoneyMe
                </Text>
              </View>
              <Switch
                value={autoLog}
                onValueChange={setAutoLog}
                accessibilityLabel="Auto-log on due date"
                trackColor={{
                  false: colors.borderStrong,
                  true: colors.accentGreen,
                }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View
              style={[styles.divider, { backgroundColor: colors.separator }]}
            />

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Due-date reminder
              </Text>
              <View style={styles.intervalGrid}>
                {REMINDER_OPTIONS.map((opt) => {
                  const active = reminderDaysBefore === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setReminderDaysBefore(opt.value)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.intervalChip,
                        {
                          backgroundColor: active ? colors.inkIsland : tonalBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.intervalChipText,
                          {
                            color: active
                              ? colors.inkIslandText
                              : colors.textSecondary,
                            fontFamily: active
                              ? FONT_FAMILY.semiBold
                              : FONT_FAMILY.medium,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {isEditMode ? (
            <Pressable
              onPress={handleDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete recurring payment"
              style={({ pressed }) => [
                styles.deleteBtn,
                {
                  backgroundColor: colors.dangerSoft,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
                Delete recurring payment
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.canvas,
              borderTopColor: colors.separator,
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          {validationError ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {validationError}
            </Text>
          ) : null}
          <Pressable
            onPress={handleSave}
            accessibilityRole="button"
            accessibilityLabel={isEditMode ? "Save changes" : "Save recurring"}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: colors.inkIsland,
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <Text style={[styles.saveBtnText, { color: colors.inkIslandText }]}>
              {isEditMode ? "Save changes" : "Save recurring"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAwareView>

      {/* Calculator Amount Modal */}
      <AmountNumpadModal
        visible={amountModalOpen}
        initialAmountMinor={amountMinor}
        direction={direction}
        currency="INR"
        onApply={(nextMinor) => {
          setAmountMinor(nextMinor);
          setValidationError(null);
          setAmountModalOpen(false);
        }}
        onClose={() => setAmountModalOpen(false)}
      />

      {/* Account Picker */}
      <AccountPickerModal
        visible={accountModalOpen}
        title="Account"
        subtitle="Pre-filled when logging this payment"
        accounts={availableAccounts}
        selectedAccount={account}
        onSelect={(nextAcct) => {
          setAccount(nextAcct);
          setAccountModalOpen(false);
        }}
        onClose={() => setAccountModalOpen(false)}
      />

      {/* Category Picker */}
      <CategoryPickerModal
        visible={categoryModalOpen}
        title="Category"
        subtitle={`Choose a category for this ${isCredit ? "income" : "expense"}`}
        direction={direction}
        categories={directionCategories}
        selectedCategoryId={selectedCategory?.id ?? null}
        allowUncategorized
        onSelect={(nextCatId) => {
          setCategoryId(nextCatId);
          setCategoryModalOpen(false);
        }}
        onClose={() => setCategoryModalOpen(false)}
      />

      {/* Adaptive Schedule Date Picker Modal */}
      <BottomSheetModal
        visible={dateModalOpen}
        onClose={() => setDateModalOpen(false)}
        backdropAccessibilityLabel="Close date selector"
        sheetStyle={[
          styles.sheet,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.separator,
            paddingBottom: Math.max(insets.bottom, 22),
          },
        ]}
      >
        <View style={styles.sheetHeader}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>
            {interval === "daily"
              ? "Start Date"
              : interval === "yearly"
                ? "Annual Date"
                : "Day of Month"}
          </Text>
          <Pressable
            onPress={() => setDateModalOpen(false)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={[
              styles.closeBtn,
              { backgroundColor: colors.surface, borderRadius: radii.pill },
            ]}
          >
            <CloseIcon size={13} color={colors.textSecondary} />
          </Pressable>
        </View>

        {interval === "daily" ? (
          <Calendar
            mode="single"
            selected={new Date(startDate)}
            onSelect={(picked) => {
              if (picked) {
                setStartDate(
                  new Date(
                    picked.getFullYear(),
                    picked.getMonth(),
                    picked.getDate()
                  ).getTime()
                );
                setDateModalOpen(false);
              }
            }}
          />
        ) : (
          <ScrollView
            style={{ maxHeight: dateSheetScrollMaxHeight }}
            bounces={false}
            showsVerticalScrollIndicator={false}
          >
            {interval === "yearly" ? (
              <>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: colors.textSecondary, marginBottom: 8 },
                  ]}
                >
                  Month
                </Text>
                <View style={styles.monthGrid}>
                  {[0, 4, 8].map((rowStart) => (
                    <View key={rowStart} style={styles.gridRow}>
                      {RECURRING_SHORT_MONTHS.slice(rowStart, rowStart + 4).map(
                        (m, offset) => {
                          const idx = rowStart + offset;
                          const active = monthOfYear === idx;
                          return (
                            <Pressable
                              key={m}
                              onPress={() => {
                                setMonthOfYear(idx);
                                const maxD = getDaysInMonth(2024, idx);
                                if (dayOfMonth > maxD) {
                                  setDayOfMonth(maxD);
                                }
                              }}
                              style={[
                                styles.monthCell,
                                {
                                  backgroundColor: active
                                    ? colors.inkIsland
                                    : tonalBg,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.monthCellText,
                                  {
                                    color: active
                                      ? colors.inkIslandText
                                      : colors.text,
                                  },
                                ]}
                              >
                                {m}
                              </Text>
                            </Pressable>
                          );
                        }
                      )}
                    </View>
                  ))}
                </View>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      color: colors.textSecondary,
                      marginTop: 14,
                      marginBottom: 8,
                    },
                  ]}
                >
                  Day
                </Text>
              </>
            ) : null}

            <View style={styles.dayGrid}>
              {(() => {
                const days = DAY_NUMBERS.filter(
                  (d) => interval !== "yearly" || d <= maxDayInSelectedMonth
                );
                const rows: (number | null)[][] = [];
                for (let i = 0; i < days.length; i += 7) {
                  const row: (number | null)[] = days.slice(i, i + 7);
                  while (row.length < 7) {
                    row.push(null);
                  }
                  rows.push(row);
                }
                return rows.map((row, rowIdx) => (
                  <View key={rowIdx} style={styles.gridRow}>
                    {row.map((day, colIdx) => {
                      if (day === null) {
                        return (
                          <View
                            key={`empty-${rowIdx}-${colIdx}`}
                            style={styles.daySpacer}
                          />
                        );
                      }
                      const active = dayOfMonth === day;
                      return (
                        <Pressable
                          key={day}
                          onPress={() => {
                            setDayOfMonth(day);
                            if (interval === "monthly") {
                              setDateModalOpen(false);
                            }
                          }}
                          style={[
                            styles.dayCell,
                            {
                              backgroundColor: active
                                ? colors.inkIsland
                                : tonalBg,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayCellText,
                              {
                                color: active
                                  ? colors.inkIslandText
                                  : colors.text,
                              },
                            ]}
                          >
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ));
              })()}
            </View>

            {interval === "yearly" ? (
              <Pressable
                onPress={() => setDateModalOpen(false)}
                style={({ pressed }) => [
                  styles.saveBtn,
                  {
                    backgroundColor: colors.inkIsland,
                    marginTop: 16,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.saveBtnText,
                    { color: colors.inkIslandText },
                  ]}
                >
                  Done
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        )}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    minHeight: 54,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  topBarBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  topBarSpacer: {
    width: 44,
    height: 44,
    flexShrink: 0,
  },
  topBarCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  topBarTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 12,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 16,
    gap: 14,
  },
  dirTrack: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  dirPill: {
    flex: 1,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  dirPillText: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11.5,
    lineHeight: 15,
    textTransform: "uppercase",
    letterSpacing: 0.45,
  },
  textInput: {
    height: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
  },
  amountField: {
    height: 54,
    borderRadius: 14,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  amountValue: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },
  amountEditHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  intervalGrid: {
    flexDirection: "row",
    gap: 6,
  },
  intervalChip: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  intervalChipText: {
    fontSize: 12,
    lineHeight: 16,
  },
  dowRow: {
    flexDirection: "row",
    gap: 6,
  },
  dowChip: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  dowChipText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
  pickerRow: {
    height: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerRowText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
  helperText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  linkLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  catBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  linkLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    lineHeight: 15,
  },
  linkValue: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  switchText: {
    flex: 1,
    minWidth: 0,
  },
  switchTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
  },
  switchSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  deleteBtn: {
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  deleteBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  errorText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    textAlign: "center",
  },
  saveBtn: {
    height: 50,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 18,
    paddingHorizontal: 18,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.25,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  gridRow: {
    flexDirection: "row",
    gap: 6,
  },
  monthGrid: {
    gap: 6,
  },
  monthCell: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  monthCellText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  dayGrid: {
    gap: 6,
  },
  daySpacer: {
    flex: 1,
    height: 42,
  },
  dayCell: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  dayCellText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13.5,
    lineHeight: 18,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
});
