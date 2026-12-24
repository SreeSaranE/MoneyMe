import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountPickerModal } from "@/components/AccountPickerModal";
import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { DateTimePickerModal } from "@/components/DateTimePickerModal";
import { AmountStep } from "@/components/transaction-form";
import { sharedStyles } from "@/components/transaction-form/shared";
import {
  AccountLogo,
  ArrowLeftIcon,
  ChevronIcon,
  CloseIcon,
  KeyboardAwareView,
  TransferIcon,
  useConfirmDialog,
} from "@/components/ui";
import {
  TRANSACTION_ACCOUNTS,
  type TransactionWithDetails,
} from "@/data/db/types";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatTransactionDate,
  formatTrimmedCurrency,
} from "@/utils/formatters";
import {
  applyCalculatorKey,
  applyQuickAmountPreset,
  evaluateCalculatorExpression,
  hasAmountInput,
  hasCalculatorExpression,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
} from "@/utils/numpadUtils";
import {
  getNextSelfTransferStep,
  getPrevSelfTransferStep,
  getSelfTransferProgressSteps,
} from "@/utils/wizardStepFlow";

type TransferStep = "amount" | "from" | "to" | "details";
type AccountModalField = "from" | "to" | null;

const STEP_ORDER: Record<TransferStep, number> = {
  amount: 0,
  from: 1,
  to: 2,
  details: 3,
};
const STEP_TRANSITION_DURATION_MS = 180;
const STEP_SLIDE_DISTANCE_PX = 14;

function formatBigTransferAmount(amountMinor: number, currency: string): string {
  return formatTrimmedCurrency(amountMinor, currency);
}

export default function SelfTransferScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = typeof params.id === "string" ? params.id.trim() : "";
  const hasEditingParam = rawId.length > 0;
  const parsedId = hasEditingParam ? Number(rawId) : null;
  const editingId =
    parsedId !== null && Number.isSafeInteger(parsedId) && parsedId > 0
      ? parsedId
      : null;

  const { colors, isDark, radii } = useTheme();
  const { confirm } = useConfirmDialog();
  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const isFocused = useIsFocused();
  const reduceMotion = useReduceMotion();

  const initialized = useTransactionStore((s) => s.initialized);
  const transactions = useTransactionStore((s) => s.transactions);
  const storeAccounts = useTransactionStore((s) => s.accounts);
  const addSelfTransfer = useTransactionStore((s) => s.addSelfTransfer);
  const editSelfTransfer = useTransactionStore((s) => s.editSelfTransfer);
  const removeTransaction = useTransactionStore((s) => s.removeTransaction);

  const existingTx = useMemo(() => {
    if (editingId === null) {
      return null;
    }
    const found = transactions.find((tx) => tx.id === editingId) ?? null;
    return found && found.direction === "transfer" ? found : null;
  }, [editingId, transactions]);

  const isDeletingRef = useRef(false);
  const lastExistingTxRef = useRef<TransactionWithDetails | null>(existingTx);
  if (existingTx !== null) {
    lastExistingTxRef.current = existingTx;
  } else if (!hasEditingParam) {
    lastExistingTxRef.current = null;
  }
  const activeExistingTx =
    existingTx ?? (isDeletingRef.current ? lastExistingTxRef.current : null);
  const isEditMode = activeExistingTx !== null;
  const currency = activeExistingTx?.currency ?? "INR";

  const availableAccounts = useMemo(() => {
    const base =
      storeAccounts.length > 0 ? [...storeAccounts] : [...TRANSACTION_ACCOUNTS];
    if (
      activeExistingTx?.account &&
      !base.some(
        (a) => a.toLowerCase() === activeExistingTx.account.toLowerCase()
      )
    ) {
      base.push(activeExistingTx.account);
    }
    if (
      activeExistingTx?.toAccount &&
      !base.some(
        (a) => a.toLowerCase() === activeExistingTx.toAccount!.toLowerCase()
      )
    ) {
      base.push(activeExistingTx.toAccount);
    }
    return base;
  }, [storeAccounts, activeExistingTx]);

  const defaultFromAccount = availableAccounts.includes("HDFC Bank")
    ? "HDFC Bank"
    : (availableAccounts[0] ?? "GPay");
  const defaultToAccount =
    availableAccounts.find(
      (a) => a.toLowerCase() !== defaultFromAccount.toLowerCase()
    ) ?? "";

  const [step, setStep] = useState<TransferStep>(
    isEditMode ? "details" : "amount"
  );
  const [amountMinor, setAmountMinor] = useState<number>(
    existingTx ? existingTx.amountMinor : 0
  );
  const [amountBuf, setAmountBuf] = useState<string>(() =>
    minorToNumpadBuffer(existingTx ? existingTx.amountMinor : 0)
  );
  const [fromAccount, setFromAccount] = useState<string>(
    existingTx?.account ?? defaultFromAccount
  );
  const [toAccount, setToAccount] = useState<string>(
    existingTx?.toAccount ?? defaultToAccount
  );
  const [occurredAt, setOccurredAt] = useState<number>(
    existingTx?.occurredAt ?? Date.now()
  );
  const [description, setDescription] = useState<string>(
    existingTx?.description ?? ""
  );
  const [accountModalField, setAccountModalField] =
    useState<AccountModalField>(null);
  const lastAccountModalFieldRef = useRef<"from" | "to">("from");
  if (accountModalField !== null) {
    lastAccountModalFieldRef.current = accountModalField;
  }
  const activeAccountModalField =
    accountModalField ?? lastAccountModalFieldRef.current;
  const [numpadOpen, setNumpadOpen] = useState(false);
  const [dtModalOpen, setDtModalOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const noteInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const detailsScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const hydratedEditIdRef = useRef<number | null>(existingTx?.id ?? null);
  const isSubmittingRef = useRef(false);
  const stepOpacity = useRef(new Animated.Value(1)).current;
  const stepTranslateX = useRef(new Animated.Value(0)).current;
  const prevStepRef = useRef<TransferStep>(step);

  const resetCreateForm = useCallback(() => {
    prevStepRef.current = "amount";
    setStep("amount");
    setAmountMinor(0);
    setAmountBuf("");
    setFromAccount(defaultFromAccount);
    setToAccount(defaultToAccount);
    setOccurredAt(Date.now());
    setDescription("");
    setAccountModalField(null);
    setNumpadOpen(false);
    setDtModalOpen(false);
    setValidationError(null);
    isSubmittingRef.current = false;
    isDeletingRef.current = false;
  }, [defaultFromAccount, defaultToAccount]);

  useEffect(() => {
    if (existingTx !== null && hydratedEditIdRef.current !== existingTx.id) {
      hydratedEditIdRef.current = existingTx.id;
      prevStepRef.current = "details";
      setStep("details");
      setAmountMinor(existingTx.amountMinor);
      setAmountBuf(minorToNumpadBuffer(existingTx.amountMinor));
      setFromAccount(existingTx.account);
      setToAccount(existingTx.toAccount ?? defaultToAccount);
      setOccurredAt(existingTx.occurredAt);
      setDescription(existingTx.description ?? "");
      setAccountModalField(null);
      setNumpadOpen(false);
      setDtModalOpen(false);
      setValidationError(null);
      isSubmittingRef.current = false;
      isDeletingRef.current = false;
      return;
    }

    if (!hasEditingParam && hydratedEditIdRef.current !== null) {
      hydratedEditIdRef.current = null;
      resetCreateForm();
    }
  }, [hasEditingParam, existingTx, defaultToAccount, resetCreateForm]);

  useEffect(() => {
    if (isEditMode || hasEditingParam) {
      return;
    }
    if (availableAccounts.length === 0) {
      if (fromAccount !== "") {
        setFromAccount("");
      }
      if (toAccount !== "") {
        setToAccount("");
      }
      return;
    }

    const matchedFrom = availableAccounts.find(
      (acc) => acc.toLowerCase() === fromAccount.toLowerCase()
    );
    const nextFrom = matchedFrom ?? defaultFromAccount;
    const matchedTo = availableAccounts.find(
      (acc) =>
        acc.toLowerCase() === toAccount.toLowerCase() &&
        acc.toLowerCase() !== nextFrom.toLowerCase()
    );
    const nextTo =
      matchedTo ??
      availableAccounts.find(
        (acc) => acc.toLowerCase() !== nextFrom.toLowerCase()
      ) ??
      "";

    if (nextFrom !== fromAccount) {
      setFromAccount(nextFrom);
    }
    if (nextTo !== toAccount) {
      setToAccount(nextTo);
    }
  }, [
    isEditMode,
    hasEditingParam,
    availableAccounts,
    defaultFromAccount,
    fromAccount,
    toAccount,
  ]);

  const navigateExit = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const handlePromptCancel = useCallback(() => {
    const hasInput =
      hasAmountInput(amountBuf) ||
      description.trim().length > 0;
    if (!hasInput) {
      navigateExit();
      return;
    }
    confirm({
      title: "Cancel self transfer?",
      message: "Discard this unsaved transfer?",
      actions: [
        { label: "Keep Editing", tone: "cancel" },
        { label: "Discard", tone: "danger", onPress: navigateExit },
      ],
    });
  }, [amountBuf, confirm, description, navigateExit]);

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    if (isEditMode) {
      navigateExit();
      return;
    }
    const prevStep = getPrevSelfTransferStep(step, availableAccounts.length);
    if (prevStep === null) {
      handlePromptCancel();
      return;
    }
    if (step === "details") {
      setAccountModalField(null);
    }
    setStep(prevStep);
  }, [
    isEditMode,
    step,
    availableAccounts.length,
    navigateExit,
    handlePromptCancel,
  ]);

  useEffect(() => {
    if (reduceMotion) {
      prevStepRef.current = step;
      stepOpacity.stopAnimation();
      stepTranslateX.stopAnimation();
      stepOpacity.setValue(1);
      stepTranslateX.setValue(0);
      return;
    }

    if (prevStepRef.current === step) {
      return;
    }

    const dir = STEP_ORDER[step] >= STEP_ORDER[prevStepRef.current] ? 1 : -1;
    prevStepRef.current = step;

    stepOpacity.stopAnimation();
    stepTranslateX.stopAnimation();

    stepOpacity.setValue(0.35);
    stepTranslateX.setValue(dir * STEP_SLIDE_DISTANCE_PX);
    const anim = Animated.parallel([
      Animated.timing(stepOpacity, {
        toValue: 1,
        duration: STEP_TRANSITION_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(stepTranslateX, {
        toValue: 0,
        duration: STEP_TRANSITION_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [step, reduceMotion, stepOpacity, stepTranslateX]);

  useEffect(() => {
    return () => {
      stepOpacity.stopAnimation();
      stepTranslateX.stopAnimation();
      if (noteScrollTimerRef.current !== null) {
        clearTimeout(noteScrollTimerRef.current);
        noteScrollTimerRef.current = null;
      }
    };
  }, [stepOpacity, stepTranslateX]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (hasEditingParam) {
        return false;
      }
      if (!isEditMode && step !== "amount") {
        handleBack();
        return true;
      }
      if (!isEditMode && step === "amount") {
        handlePromptCancel();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [hasEditingParam, isEditMode, isFocused, step, handleBack, handlePromptCancel]);

  const handleNumpadKeyPress = useCallback(
    (k: string) => {
      const next = applyCalculatorKey(amountBuf, k);
      setValidationError(null);
      setAmountBuf(next);
      if (hasCalculatorExpression(next)) {
        const res = evaluateCalculatorExpression(next);
        setAmountMinor(res.ok ? res.amountMinor : 0);
      } else {
        setAmountMinor(parseNumpadBufferToMinor(next) ?? 0);
      }
    },
    [amountBuf]
  );

  const handleQuickPresetPress = useCallback(
    (addRupees: number) => {
      const next = applyQuickAmountPreset(amountBuf, addRupees);
      if (next !== amountBuf) {
        setValidationError(null);
        setAmountBuf(next);
        setAmountMinor(parseNumpadBufferToMinor(next) ?? 0);
      }
    },
    [amountBuf]
  );

  const handleNumpadBackspaceLongPress = useCallback(() => {
    setValidationError(null);
    setAmountBuf("");
    setAmountMinor(0);
  }, []);

  const handleAmountNext = useCallback(() => {
    if (hasCalculatorExpression(amountBuf)) {
      const evaluated = evaluateCalculatorExpression(amountBuf);
      if (!evaluated.ok) {
        setValidationError(evaluated.message);
        return;
      }
      setAmountBuf(evaluated.formattedBuffer);
      setAmountMinor(evaluated.amountMinor);
      setValidationError(null);
      return;
    }

    const parsed = parseNumpadBufferToMinor(amountBuf);
    if (parsed === null || parsed <= 0) {
      setValidationError("Enter a positive amount.");
      return;
    }
    setAmountMinor(parsed);
    setValidationError(null);
    setStep(getNextSelfTransferStep("amount", availableAccounts.length));
  }, [amountBuf, availableAccounts.length]);

  const handleSelectFrom = useCallback(
    (selected: string) => {
      setFromAccount(selected);
      setValidationError(null);
      const selectedLower = selected.toLowerCase();
      const toIsValid =
        toAccount.trim().length > 0 &&
        toAccount.toLowerCase() !== selectedLower &&
        availableAccounts.some(
          (a) => a.toLowerCase() === toAccount.toLowerCase()
        );
      if (!toIsValid) {
        const fallbackTo =
          availableAccounts.find((a) => a.toLowerCase() !== selectedLower) ??
          "";
        setToAccount(fallbackTo);
      }
      if (step === "from") {
        Keyboard.dismiss();
        setStep(getNextSelfTransferStep("from", availableAccounts.length));
      }
    },
    [availableAccounts, step, toAccount]
  );

  const handleSelectTo = useCallback(
    (selected: string) => {
      setValidationError(null);
      if (selected.toLowerCase() === fromAccount.toLowerCase()) {
        setFromAccount(toAccount);
      }
      setToAccount(selected);
      if (step === "to") {
        Keyboard.dismiss();
        setStep(getNextSelfTransferStep("to", availableAccounts.length));
      } else if (step === "details") {
        setAccountModalField(null);
      }
    },
    [availableAccounts.length, fromAccount, step, toAccount]
  );

  const handleSelectFromInDetails = useCallback(
    (selected: string) => {
      setValidationError(null);
      if (selected.toLowerCase() === toAccount.toLowerCase()) {
        setToAccount(fromAccount);
      }
      setFromAccount(selected);
      setAccountModalField(null);
    },
    [fromAccount, toAccount]
  );

  const handleSwapAccounts = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    setFromAccount(toAccount);
    setToAccount(fromAccount);
  }, [fromAccount, toAccount]);

  const handleNoteFocus = useCallback(() => {
    if (noteScrollTimerRef.current !== null) {
      clearTimeout(noteScrollTimerRef.current);
    }
    const delayMs = Keyboard.isVisible() ? 80 : 280;
    noteScrollTimerRef.current = setTimeout(() => {
      noteScrollTimerRef.current = null;
      detailsScrollRef.current?.scrollToEnd({ animated: !reduceMotion });
    }, delayMs);
  }, [reduceMotion]);

  const handleSave = useCallback(() => {
    if (isSubmittingRef.current || isDeletingRef.current) {
      return;
    }
    Keyboard.dismiss();
    setValidationError(null);

    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      setValidationError("Enter a positive amount.");
      return;
    }
    if (!fromAccount.trim() || !toAccount.trim()) {
      setValidationError("Select both source and destination accounts.");
      return;
    }
    if (fromAccount.trim().toLowerCase() === toAccount.trim().toLowerCase()) {
      setValidationError("Source and destination accounts must be different.");
      return;
    }

    const cleanDescription = description.trim() || null;
    isSubmittingRef.current = true;

    const ok =
      isEditMode && existingTx
        ? editSelfTransfer(existingTx.id, {
            amountMinor,
            fromAccount,
            toAccount,
            occurredAt,
            description: cleanDescription,
          })
        : addSelfTransfer({
            amountMinor,
            fromAccount,
            toAccount,
            occurredAt,
            description: cleanDescription,
          });

    if (ok) {
      navigateExit();
    } else {
      isSubmittingRef.current = false;
    }
  }, [
    addSelfTransfer,
    amountMinor,
    description,
    editSelfTransfer,
    existingTx,
    fromAccount,
    isEditMode,
    navigateExit,
    occurredAt,
    toAccount,
  ]);

  const handleDelete = useCallback(() => {
    if (!existingTx) {
      return;
    }
    confirm({
      title: "Delete self transfer?",
      message: `Remove ${existingTx.account} → ${existingTx.toAccount} from your history?`,
      actions: [
        { label: "Cancel", tone: "cancel" },
        {
          label: "Delete",
          tone: "danger",
          onPress: () => {
            if (isDeletingRef.current) {
              return;
            }
            isDeletingRef.current = true;
            if (removeTransaction(existingTx.id)) {
              navigateExit();
            } else {
              isDeletingRef.current = false;
            }
          },
        },
      ],
    });
  }, [confirm, existingTx, navigateExit, removeTransaction]);

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const isStepAmountValid = (parseNumpadBufferToMinor(amountBuf) ?? 0) > 0;
  const hasEnoughAccounts = availableAccounts.length >= 2;
  const showBackButton = isEditMode || step !== "amount";
  const toAccountChoices = useMemo(
    () =>
      availableAccounts.filter(
        (a) => a.toLowerCase() !== fromAccount.toLowerCase()
      ),
    [availableAccounts, fromAccount]
  );

  if (hasEditingParam && existingTx === null && !isDeletingRef.current) {
    return (
      <SafeAreaView
        style={[styles.screen, { backgroundColor: colors.canvas }]}
        edges={["top", "bottom"]}
      >
        <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
          <Pressable
            onPress={navigateExit}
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
              Self transfer
            </Text>
          </View>
          <View style={styles.topBarSpacer} />
        </View>
        <View style={styles.missingStateWrap}>
          {!initialized ? (
            <View
              style={[
                styles.missingCard,
                cardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.missingSub, { color: colors.textSecondary }]}>
                Loading transfer...
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.missingCard,
                cardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.missingTitle, { color: colors.text }]}>
                Transfer not found
              </Text>
              <Text
                style={[styles.missingSub, { color: colors.textSecondary }]}
              >
                This transfer may have been deleted or the link is invalid.
              </Text>
              <Pressable
                onPress={navigateExit}
                accessibilityRole="button"
                accessibilityLabel="Go Back"
                style={({ pressed }) => [
                  styles.inlinePrimaryBtn,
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
                    styles.inlinePrimaryBtnText,
                    { color: colors.inkIslandText },
                  ]}
                >
                  Go Back
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.canvas }]}
      edges={["top", "bottom"]}
    >
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
        {showBackButton ? (
          <Pressable
            onPress={handleBack}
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
        ) : (
          <View style={styles.topBarSpacer} />
        )}

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Self transfer
          </Text>
        </View>

        {!isEditMode ? (
          <Pressable
            onPress={handlePromptCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel transfer"
            style={({ pressed }) => [
              styles.topBarBtn,
              {
                borderRadius: radii.pill,
                backgroundColor: pressed ? colors.surface : "transparent",
              },
            ]}
          >
            <CloseIcon size={16} color={colors.text} strokeWidth={2} />
          </Pressable>
        ) : (
          <View style={styles.topBarSpacer} />
        )}
      </View>

      {!isEditMode && step !== "details" ? (
        <View style={styles.progressRow}>
          {(() => {
            const progressSteps = getSelfTransferProgressSteps(
              availableAccounts.length
            );
            const currentIdx = progressSteps.indexOf(step);
            return progressSteps.map((s, idx) => {
              const filled = idx <= currentIdx;
              return (
                <View
                  key={s}
                  style={[
                    styles.progressBar,
                    {
                      borderRadius: radii.pill,
                      backgroundColor: filled
                        ? colors.text
                        : colors.separator,
                    },
                  ]}
                />
              );
            });
          })()}
        </View>
      ) : null}

      <KeyboardAwareView
        style={styles.keyboardAvoid}
        enabled={step !== "amount"}
      >
        <Animated.View
          style={[
            styles.stepContainer,
            {
              opacity: stepOpacity,
              transform: [{ translateX: stepTranslateX }],
            },
          ]}
        >
          {step === "amount" ? (
            <AmountStep
              fallback={null}
              amountPrefix={symbol}
              amountBuf={amountBuf}
              isCredit={false}
              isStepAmountValid={isStepAmountValid}
              validationError={validationError}
              onKeyPress={handleNumpadKeyPress}
              onQuickPresetPress={handleQuickPresetPress}
              onBackspaceLongPress={handleNumpadBackspaceLongPress}
              onNext={handleAmountNext}
            />
          ) : step === "from" || step === "to" ? (
            <View style={[sharedStyles.stepContainer, styles.stepPadX]}>
              <View style={sharedStyles.stepSummaryRow}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setValidationError(null);
                    setStep("amount");
                  }}
                  style={({ pressed }) => [
                    sharedStyles.summaryChip,
                    cardShadow,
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
                      { color: colors.text },
                    ]}
                  >
                    {formatBigTransferAmount(amountMinor, currency)}
                  </Text>
                </Pressable>

                {step === "to" ? (
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setValidationError(null);
                      setStep("from");
                    }}
                    style={({ pressed }) => [
                      sharedStyles.summaryChip,
                      cardShadow,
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
                      From: {fromAccount}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={[sharedStyles.stepHeading, { color: colors.text }]}>
                {step === "from" ? "Transfer from?" : "Transfer to?"}
              </Text>

              {!hasEnoughAccounts ? (
                <View
                  style={[
                    styles.needAccountsCard,
                    cardShadow,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.cardBorderSoft,
                    },
                  ]}
                >
                  <Text style={[styles.needAccountsTitle, { color: colors.text }]}>
                    Need at least 2 accounts
                  </Text>
                  <Text
                    style={[
                      styles.needAccountsSub,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Add at least 2 accounts to record a self transfer between
                    them.
                  </Text>
                  <Pressable
                    onPress={() => router.push("/manage-accounts")}
                    accessibilityRole="button"
                    accessibilityLabel="Manage Accounts"
                    style={({ pressed }) => [
                      styles.inlinePrimaryBtn,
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
                        styles.inlinePrimaryBtnText,
                        { color: colors.inkIslandText },
                      ]}
                    >
                      Manage Accounts
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <ScrollView
                    style={styles.flex}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.pickerScrollContent}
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
                      <Text
                        style={[sharedStyles.cardTitle, { color: colors.text }]}
                      >
                        {step === "from"
                          ? "Source account"
                          : "Destination account"}
                      </Text>
                      <View style={sharedStyles.tagGrid}>
                        {(step === "from"
                          ? availableAccounts
                          : toAccountChoices
                        ).map((acc) => {
                          const active =
                            step === "from"
                              ? acc.toLowerCase() === fromAccount.toLowerCase()
                              : acc.toLowerCase() === toAccount.toLowerCase();
                          return (
                            <Pressable
                              key={acc}
                              onPress={() =>
                                step === "from"
                                  ? handleSelectFrom(acc)
                                  : handleSelectTo(acc)
                              }
                              style={({ pressed }) => [
                                sharedStyles.tagCard,
                                {
                                  borderRadius: radii.pill,
                                  backgroundColor: active
                                    ? colors.text
                                    : colors.surface,
                                  opacity: pressed ? 0.76 : 1,
                                },
                              ]}
                            >
                              <AccountLogo
                                name={acc}
                                size={24}
                                shape="circle"
                                selected={active}
                              />
                              <Text
                                style={[
                                  sharedStyles.tagLabel,
                                  { color: active ? colors.bg : colors.text },
                                ]}
                                numberOfLines={1}
                              >
                                {acc}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </ScrollView>

                  <View style={sharedStyles.stepFooter}>
                    {validationError ? (
                      <Text
                        style={[
                          sharedStyles.errorText,
                          { color: colors.danger },
                        ]}
                      >
                        {validationError}
                      </Text>
                    ) : null}
                    {(() => {
                      const nextDisabled =
                        step === "from"
                          ? !availableAccounts.some(
                              (acc) =>
                                acc.toLowerCase() === fromAccount.toLowerCase()
                            )
                          : !toAccountChoices.some(
                              (acc) =>
                                acc.toLowerCase() === toAccount.toLowerCase()
                            );
                      return (
                        <Pressable
                          disabled={nextDisabled}
                          accessibilityRole="button"
                          accessibilityLabel="Next"
                          accessibilityState={{ disabled: nextDisabled }}
                          onPress={() => {
                            setValidationError(null);
                            setStep(
                              getNextSelfTransferStep(
                                step,
                                availableAccounts.length
                              )
                            );
                          }}
                          style={({ pressed }) => [
                            sharedStyles.primaryBtn,
                            {
                              backgroundColor: colors.inkIsland,
                              borderColor: colors.inkIslandBorder,
                              borderWidth: isDark ? 1 : 0,
                              borderRadius: radii.pill,
                              opacity: nextDisabled
                                ? 0.4
                                : pressed
                                  ? 0.82
                                  : 1,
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
                      );
                    })()}
                  </View>
                </>
              )}
            </View>
          ) : (
            <ScrollView
              ref={detailsScrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.detailsContent}
            >
              <View style={styles.amountSection}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setNumpadOpen(true);
                  }}
                  accessibilityLabel="Edit transfer amount"
                  style={({ pressed }) => [
                    styles.amountTrigger,
                    {
                      borderRadius: radii.md,
                      backgroundColor: pressed ? colors.surface : "transparent",
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                    style={[styles.amountText, { color: colors.text }]}
                  >
                    {formatBigTransferAmount(amountMinor, currency)}
                  </Text>
                </Pressable>
                <Text
                  style={[styles.amountHint, { color: colors.textTertiary }]}
                >
                  Tap amount to edit
                </Text>
              </View>

              <View
                style={[
                  styles.transferCard,
                  cardShadow,
                  {
                    borderColor: colors.cardBorderSoft,
                    backgroundColor: colors.card,
                  },
                ]}
              >
                <View style={styles.transferRow}>
                  <Text
                    style={[
                      styles.transferLabel,
                      { color: colors.textSecondary },
                    ]}
                  >
                    From
                  </Text>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setAccountModalField("from");
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`From account: ${fromAccount}. Choose account`}
                    style={({ pressed }) => [
                      styles.partyTrigger,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: pressed
                          ? colors.surface
                          : "transparent",
                      },
                    ]}
                  >
                    <AccountLogo name={fromAccount} size={26} shape="circle" />
                    <Text style={[styles.partyName, { color: colors.text }]}>
                      {fromAccount}
                    </Text>
                    <ChevronIcon
                      size={12}
                      color={colors.textTertiary}
                      direction="right"
                    />
                  </Pressable>
                </View>

                <View style={styles.swapDividerRow}>
                  <View
                    style={[
                      styles.swapDividerLine,
                      { backgroundColor: colors.separator },
                    ]}
                  />
                  <Pressable
                    onPress={handleSwapAccounts}
                    accessibilityRole="button"
                    accessibilityLabel="Swap accounts"
                    style={({ pressed }) => [
                      styles.swapButton,
                      {
                        backgroundColor: pressed
                          ? colors.borderStrong
                          : colors.surface,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <TransferIcon
                      size={14}
                      color={colors.text}
                      strokeWidth={2}
                    />
                  </Pressable>
                  <View
                    style={[
                      styles.swapDividerLine,
                      { backgroundColor: colors.separator },
                    ]}
                  />
                </View>

                <View style={styles.transferRow}>
                  <Text
                    style={[
                      styles.transferLabel,
                      { color: colors.textSecondary },
                    ]}
                  >
                    To
                  </Text>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setAccountModalField("to");
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`To account: ${toAccount}. Choose account`}
                    style={({ pressed }) => [
                      styles.partyTrigger,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: pressed
                          ? colors.surface
                          : "transparent",
                      },
                    ]}
                  >
                    <AccountLogo name={toAccount} size={26} shape="circle" />
                    <Text style={[styles.partyName, { color: colors.text }]}>
                      {toAccount}
                    </Text>
                    <ChevronIcon
                      size={12}
                      color={colors.textTertiary}
                      direction="right"
                    />
                  </Pressable>
                </View>
              </View>

              <View
                style={[
                  styles.detailList,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text
                    style={[styles.detailKey, { color: colors.textSecondary }]}
                  >
                    Date &amp; Time
                  </Text>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setDtModalOpen(true);
                    }}
                    style={({ pressed }) => [
                      styles.detailValBtn,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: pressed
                          ? colors.surface
                          : "transparent",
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

                <Pressable
                  onPress={() => noteInputRef.current?.focus()}
                  style={[
                    styles.detailRow,
                    {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                  ]}
                >
                  <Text
                    style={[styles.detailKey, { color: colors.textSecondary }]}
                  >
                    Note
                  </Text>
                  <TextInput
                    ref={noteInputRef}
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Add a note..."
                    placeholderTextColor={colors.textTertiary}
                    returnKeyType="done"
                    onFocus={handleNoteFocus}
                    style={[styles.noteInput, { color: colors.text }]}
                  />
                </Pressable>
              </View>

              <View style={styles.bottomActions}>
                {validationError ? (
                  <Text
                    style={[sharedStyles.errorText, { color: colors.danger }]}
                  >
                    {validationError}
                  </Text>
                ) : null}

                <Pressable
                  onPress={handleSave}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEditMode ? "Save Changes" : "Confirm Transfer"
                  }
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
                    {isEditMode ? "Save Changes" : "Confirm Transfer"}
                  </Text>
                </Pressable>

                {isEditMode ? (
                  <Pressable
                    onPress={handleDelete}
                    accessibilityRole="button"
                    accessibilityLabel="Delete Transfer"
                    style={({ pressed }) => [
                      styles.deleteBtn,
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <Text
                      style={[styles.deleteBtnText, { color: colors.danger }]}
                    >
                      Delete Transfer
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </ScrollView>
          )}
        </Animated.View>
      </KeyboardAwareView>

      <AmountNumpadModal
        visible={numpadOpen}
        initialAmountMinor={amountMinor}
        direction="transfer"
        currency={currency}
        onApply={(nextMinor) => {
          setAmountMinor(nextMinor);
          setAmountBuf(minorToNumpadBuffer(nextMinor));
          setNumpadOpen(false);
        }}
        onClose={() => setNumpadOpen(false)}
      />

      <AccountPickerModal
        visible={accountModalField !== null}
        title={activeAccountModalField === "to" ? "To Account" : "From Account"}
        subtitle="Select an account"
        accounts={availableAccounts}
        selectedAccount={
          activeAccountModalField === "to" ? toAccount : fromAccount
        }
        onSelect={(chosen) => {
          if (activeAccountModalField === "to") {
            handleSelectTo(chosen);
          } else {
            handleSelectFromInDetails(chosen);
          }
        }}
        onClose={() => setAccountModalField(null)}
      />

      <DateTimePickerModal
        visible={dtModalOpen}
        initialEpochMs={occurredAt}
        onApply={(nextMs) => {
          setOccurredAt(nextMs);
          setDtModalOpen(false);
        }}
        onClose={() => setDtModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  stepContainer: {
    flex: 1,
  },
  stepPadX: {
    paddingHorizontal: 18,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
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
  progressRow: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 4,
  },
  progressBar: {
    flex: 1,
    height: 3,
  },
  needAccountsCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 22,
    gap: 8,
  },
  needAccountsTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 16,
    lineHeight: 22,
  },
  needAccountsSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 6,
  },
  inlinePrimaryBtn: {
    height: 40,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  inlinePrimaryBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  pickerScrollContent: {
    paddingBottom: 12,
  },
  detailsContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 24,
  },
  amountSection: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 18,
  },
  amountTrigger: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginTop: 4,
    maxWidth: "100%",
  },
  amountText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 42,
    letterSpacing: -1.4,
    lineHeight: 48,
    fontVariant: ["tabular-nums"],
  },
  amountHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    marginTop: 2,
  },
  transferCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginBottom: 12,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    gap: 12,
  },
  transferLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
  },
  partyTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    maxWidth: "75%",
  },
  partyName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    flexShrink: 1,
  },
  swapDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginVertical: 2,
  },
  swapDividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  swapButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  detailList: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingHorizontal: 18,
    paddingVertical: 4,
    marginBottom: 18,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
    gap: 12,
  },
  detailKey: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
  },
  detailValBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 6,
    maxWidth: "72%",
  },
  detailValText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13.5,
    flexShrink: 1,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  noteInput: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    textAlign: "right",
    paddingVertical: 10,
  },
  bottomActions: {
    marginTop: "auto",
    paddingTop: 12,
    gap: 6,
  },
  deleteBtn: {
    alignSelf: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  deleteBtnText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
    lineHeight: 18,
  },
  missingStateWrap: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  missingCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: "center",
    gap: 8,
  },
  missingTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
  },
  missingSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    textAlign: "center",
    marginBottom: 6,
  },
});
