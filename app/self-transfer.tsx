import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Alert,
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

import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { DateTimePickerModal } from "@/components/DateTimePickerModal";
import { AmountStep } from "@/components/transaction-form";
import { sharedStyles } from "@/components/transaction-form/shared";
import {
  AccountLogo,
  ChevronIcon,
  CloseIcon,
  KeyboardAwareView,
  PillButton,
  SectionLabel,
  SurfaceCard,
  TopBar,
  TransferIcon,
} from "@/components/ui";
import {
  TRANSACTION_ACCOUNTS,
  type TransactionWithDetails,
} from "@/data/db/types";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatMinorCurrency, formatTransactionDate } from "@/utils/formatters";
import {
  applyNumpadKey,
  applyQuickAmountPreset,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
} from "@/utils/numpadUtils";
import {
  getNextSelfTransferStep,
  getPrevSelfTransferStep,
  getSelfTransferProgressSteps,
} from "@/utils/wizardStepFlow";

type TransferStep = "amount" | "from" | "to" | "details";
type OpenTransferDrawer = "from" | "to" | null;

const STEP_ORDER: Record<TransferStep, number> = {
  amount: 0,
  from: 1,
  to: 2,
  details: 3,
};
const STEP_TRANSITION_DURATION_MS = 180;
const STEP_SLIDE_DISTANCE_PX = 14;

function formatBigTransferAmount(amountMinor: number, currency: string): string {
  const formatted = formatMinorCurrency(amountMinor, currency);
  return amountMinor % 100 === 0 ? formatted.slice(0, -3) : formatted;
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

  const { colors, radii, spacing, typography } = useTheme();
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
  const [openDrawer, setOpenDrawer] = useState<OpenTransferDrawer>(null);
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
    setOpenDrawer(null);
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
      setOpenDrawer(null);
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
      (parseNumpadBufferToMinor(amountBuf) ?? 0) > 0 ||
      description.trim().length > 0;
    if (!hasInput) {
      navigateExit();
      return;
    }
    Alert.alert("Cancel self transfer?", "Discard this unsaved transfer?", [
      { text: "Keep Editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: navigateExit,
      },
    ]);
  }, [amountBuf, description, navigateExit]);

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
      setOpenDrawer(null);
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
      const next = applyNumpadKey(amountBuf, k);
      setValidationError(null);
      setAmountBuf(next);
      setAmountMinor(parseNumpadBufferToMinor(next) ?? 0);
    },
    [amountBuf]
  );

  const handleQuickPresetPress = useCallback(
    (addRupees: number) => {
      const next = applyQuickAmountPreset(amountBuf, addRupees);
      setValidationError(null);
      setAmountBuf(next);
      setAmountMinor(parseNumpadBufferToMinor(next) ?? 0);
    },
    [amountBuf]
  );

  const handleNumpadBackspaceLongPress = useCallback(() => {
    setValidationError(null);
    setAmountBuf("");
    setAmountMinor(0);
  }, []);

  const handleAmountNext = useCallback(() => {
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
      } else if (step === "details") {
        setOpenDrawer(null);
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
        setOpenDrawer(null);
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
      setOpenDrawer(null);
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
    Alert.alert(
      "Delete self transfer?",
      `Remove ${existingTx.account} → ${existingTx.toAccount} from your history?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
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
      ]
    );
  }, [existingTx, navigateExit, removeTransaction]);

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
        style={[styles.screen, { backgroundColor: colors.bg }]}
        edges={["top", "bottom"]}
      >
        <TopBar variant="back" onBack={navigateExit} />
        <View
          style={[
            styles.missingStateWrap,
            { paddingHorizontal: spacing.screenX },
          ]}
        >
          {!initialized ? (
            <Text style={[styles.missingTitle, { color: colors.textSecondary }]}>
              Loading transfer...
            </Text>
          ) : (
            <>
              <Text style={[styles.missingTitle, { color: colors.text }]}>
                Transfer not found
              </Text>
              <Text
                style={[styles.missingSub, { color: colors.textSecondary }]}
              >
                This transfer may have been deleted or the link is invalid.
              </Text>
              <PillButton
                label="Go Back"
                variant="primary"
                size="md"
                onPress={navigateExit}
                style={styles.missingBtn}
              />
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant={showBackButton ? "back" : "none"}
        bordered
        onBack={handleBack}
        right={
          <View style={styles.topBarRight}>
            <View
              style={[
                styles.modePill,
                {
                  backgroundColor: colors.accentSoft,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <TransferIcon size={14} color={colors.accent} strokeWidth={2.1} />
              <Text style={[styles.modePillText, { color: colors.accent }]}>
                Self Transfer
              </Text>
            </View>
            {!isEditMode ? (
              <Pressable
                onPress={handlePromptCancel}
                accessibilityRole="button"
                accessibilityLabel="Cancel transfer"
                style={({ pressed }) => [
                  styles.cancelIconBtn,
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
            ) : null}
          </View>
        }
      />

      {!isEditMode && step !== "details" ? (
        <View
          style={[styles.progressRow, { paddingHorizontal: spacing.screenX }]}
        >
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
                        ? colors.accent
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
            <View
              style={[
                sharedStyles.stepContainer,
                { paddingHorizontal: spacing.screenX },
              ]}
            >
              <View style={sharedStyles.stepSummaryRow}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setValidationError(null);
                    setStep("amount");
                  }}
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
                      { color: colors.accent },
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
                      From: {fromAccount}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={[sharedStyles.stepHeading, { color: colors.text }]}>
                {step === "from" ? "Transfer from?" : "Transfer to?"}
              </Text>

              {!hasEnoughAccounts ? (
                <SurfaceCard style={styles.needAccountsCard}>
                  <Text style={[typography.rowTitle, { color: colors.text }]}>
                    Need at least 2 accounts
                  </Text>
                  <Text
                    style={[
                      typography.body,
                      styles.needAccountsSub,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Add at least 2 accounts to record a self transfer between
                    them.
                  </Text>
                  <PillButton
                    label="Manage Accounts"
                    variant="primary"
                    size="md"
                    onPress={() => router.push("/manage-accounts")}
                  />
                </SurfaceCard>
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
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.separator,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <SectionLabel tight style={sharedStyles.trayLabel}>
                        {step === "from"
                          ? "Source Account"
                          : "Destination Account"}
                      </SectionLabel>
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
                              style={[
                                sharedStyles.tagCard,
                                {
                                  borderRadius: radii.pill,
                                  backgroundColor: active
                                    ? colors.text
                                    : colors.surface,
                                  borderColor: active
                                    ? colors.text
                                    : colors.separator,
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
                    <PillButton
                      label="Next"
                      variant="primary"
                      size="lg"
                      fullWidth
                      disabled={
                        step === "from"
                          ? !availableAccounts.some(
                              (acc) =>
                                acc.toLowerCase() === fromAccount.toLowerCase()
                            )
                          : !toAccountChoices.some(
                              (acc) =>
                                acc.toLowerCase() === toAccount.toLowerCase()
                            )
                      }
                      onPress={() => {
                        setValidationError(null);
                        setStep(
                          getNextSelfTransferStep(
                            step,
                            availableAccounts.length
                          )
                        );
                      }}
                    />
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
              contentContainerStyle={[
                styles.detailsContent,
                { paddingHorizontal: spacing.screenX },
              ]}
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
                    style={[styles.amountText, { color: colors.accent }]}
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
                  {
                    borderColor: colors.borderStrong,
                    borderRadius: radii.md,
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
                      setOpenDrawer((prev) => (prev === "from" ? null : "from"));
                    }}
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
                      direction="down"
                    />
                  </Pressable>
                </View>

                {openDrawer === "from" ? (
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
                      {availableAccounts.map((src) => {
                        const active =
                          src.toLowerCase() === fromAccount.toLowerCase();
                        return (
                          <PillButton
                            key={src}
                            label={src}
                            variant={active ? "primary" : "card"}
                            size="sm"
                            leading={
                              <AccountLogo
                                name={src}
                                size={18}
                                shape="circle"
                                selected={active}
                              />
                            }
                            style={
                              active
                                ? undefined
                                : {
                                    backgroundColor: colors.card,
                                    borderWidth: 1,
                                    borderColor: colors.separator,
                                  }
                            }
                            onPress={() => handleSelectFromInDetails(src)}
                          />
                        );
                      })}
                    </View>
                  </View>
                ) : null}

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
                        borderColor: colors.separator,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <TransferIcon
                      size={14}
                      color={colors.accent}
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
                      setOpenDrawer((prev) => (prev === "to" ? null : "to"));
                    }}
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
                      direction="down"
                    />
                  </Pressable>
                </View>

                {openDrawer === "to" ? (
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
                      {availableAccounts.map((dst) => {
                        const active =
                          dst.toLowerCase() === toAccount.toLowerCase();
                        return (
                          <PillButton
                            key={dst}
                            label={dst}
                            variant={active ? "primary" : "card"}
                            size="sm"
                            leading={
                              <AccountLogo
                                name={dst}
                                size={18}
                                shape="circle"
                                selected={active}
                              />
                            }
                            style={
                              active
                                ? undefined
                                : {
                                    backgroundColor: colors.card,
                                    borderWidth: 1,
                                    borderColor: colors.separator,
                                  }
                            }
                            onPress={() => handleSelectTo(dst)}
                          />
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>

              <View
                style={[
                  styles.detailList,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.separator,
                    borderRadius: radii.md,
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

                <PillButton
                  label={isEditMode ? "Save Changes" : "Confirm Transfer"}
                  variant="primary"
                  size="lg"
                  fullWidth
                  onPress={handleSave}
                />

                {isEditMode ? (
                  <PillButton
                    label="Delete Transfer"
                    variant="dangerText"
                    size="md"
                    fullWidth
                    onPress={handleDelete}
                    style={styles.deleteBtn}
                  />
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
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modePillText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  cancelIconBtn: {
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  progressRow: {
    flexDirection: "row",
    gap: 6,
    paddingTop: 10,
    paddingBottom: 4,
  },
  progressBar: {
    flex: 1,
    height: 3,
  },
  needAccountsCard: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  needAccountsSub: {
    textAlign: "center",
    marginBottom: 6,
  },
  pickerScrollContent: {
    paddingBottom: 12,
  },
  detailsContent: {
    flexGrow: 1,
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
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 42,
    letterSpacing: -1.4,
    lineHeight: 48,
    fontVariant: ["tabular-nums"],
  },
  amountHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    marginTop: 4,
  },
  transferCard: {
    borderWidth: 1.25,
    borderStyle: "dashed",
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 14,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
    gap: 12,
  },
  transferLabel: {
    fontFamily: FONT_FAMILY.medium,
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
    height: 1,
  },
  swapButton: {
    width: 30,
    height: 30,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineDrawer: {
    padding: 10,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailList: {
    borderWidth: 1,
    paddingHorizontal: 16,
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
    fontFamily: FONT_FAMILY.medium,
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
    gap: 8,
  },
  deleteBtn: {
    marginTop: 2,
  },
  missingStateWrap: {
    flex: 1,
    justifyContent: "center",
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
  },
  missingBtn: {
    marginTop: 8,
  },
});
