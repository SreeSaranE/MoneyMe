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

import { AccountPickerModal } from "@/components/AccountPickerModal";
import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import {
  CategoryEditorSheet,
  type CategoryEditorSheetSubmitPayload,
} from "@/components/CategoryEditorSheet";
import { CategoryPickerModal } from "@/components/CategoryPickerModal";
import { DateTimePickerModal } from "@/components/DateTimePickerModal";
import {
  RecipientPickerModal,
  type RecipientSelection,
} from "@/components/RecipientPickerModal";
import {
  AccountStep,
  AmountStep,
  DetailsStep,
  PartyStep,
  type FormStep,
  type ProductDraft,
} from "@/components/transaction-form";
import { ArrowLeftIcon, CloseIcon, KeyboardAwareView } from "@/components/ui";
import {
  TRANSACTION_ACCOUNTS,
  type TransactionProduct,
  type TransactionWithDetails,
} from "@/data/db/types";
import type { RecipientSummary } from "@/data/repositories/recipientRepository";
import { buildCategoryUsageMap } from "@/features/categorization/categorySuggestions";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { CashflowDirection } from "@/features/parser/types";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  applyNumpadKey,
  applyQuickAmountPreset,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
  sanitizeProductAmountInput,
} from "@/utils/numpadUtils";
import {
  getNextTransactionStep,
  getPrevTransactionStep,
  getTransactionProgressSteps,
  resolveTransactionStepOnDirectionChange,
} from "@/utils/wizardStepFlow";

const EMPTY_RECIPIENTS: RecipientSummary[] = [];
const EMPTY_ACCOUNTS: readonly string[] = [];

const STEP_ORDER: Record<FormStep, number> = {
  amount: 0,
  from: 1,
  to: 2,
  details: 3,
};
const STEP_TRANSITION_DURATION_MS = 180;
const STEP_SLIDE_DISTANCE_PX = 14;

function getRecipientCategoryId(
  recipient: RecipientSummary | null | undefined,
  direction: CashflowDirection
): number | null {
  if (!recipient) {
    return null;
  }
  return direction === "credit"
    ? recipient.creditCategoryId
    : recipient.categoryId;
}

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    mode?: string;
    direction?: string;
  }>();
  const initialCreateDirection: CashflowDirection =
    params.direction === "credit" ? "credit" : "debit";
  const rawId = typeof params.id === "string" ? params.id.trim() : "";
  const hasEditingParam = rawId.length > 0;
  const parsedId = hasEditingParam ? Number(rawId) : null;
  const editingId =
    parsedId !== null && Number.isSafeInteger(parsedId) && parsedId > 0
      ? parsedId
      : null;
  const isFallback = params.mode === "fallback";

  const { colors, isDark, radii } = useTheme();
  const isFocused = useIsFocused();
  const reduceMotion = useReduceMotion();

  const initialized = useTransactionStore((s) => s.initialized);
  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const recipients = useTransactionStore((s) => s.recipients);
  const storeAccounts = useTransactionStore((s) => s.accounts);
  const pendingFallback = useTransactionStore((s) => s.pendingFallback);
  const pendingFallbackQueueLength = useTransactionStore(
    (s) => s.pendingFallbackQueue.length
  );
  const addManualTransaction = useTransactionStore(
    (s) => s.addManualTransaction
  );
  const editTransaction = useTransactionStore((s) => s.editTransaction);
  const removeTransaction = useTransactionStore((s) => s.removeTransaction);
  const addCategory = useTransactionStore((s) => s.addCategory);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const clearPendingFallback = useTransactionStore(
    (s) => s.clearPendingFallback
  );
  const clearAllPendingFallbacks = useTransactionStore(
    (s) => s.clearAllPendingFallbacks
  );

  const rawFoundTx = useMemo(() => {
    if (editingId === null) {
      return null;
    }
    return transactions.find((tx) => tx.id === editingId) ?? null;
  }, [editingId, transactions]);

  const isTransferRedirect = rawFoundTx?.direction === "transfer";
  const existingTx =
    rawFoundTx && rawFoundTx.direction !== "transfer" ? rawFoundTx : null;

  useEffect(() => {
    if (rawFoundTx && rawFoundTx.direction === "transfer") {
      router.replace({
        pathname: "/self-transfer",
        params: { id: String(rawFoundTx.id) },
      });
    }
  }, [rawFoundTx]);

  const isDeletingRef = useRef<boolean>(false);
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
      storeAccounts.length > 0 ? storeAccounts : [...TRANSACTION_ACCOUNTS];
    if (
      activeExistingTx?.account &&
      !base.some(
        (acc) => acc.toLowerCase() === activeExistingTx.account.toLowerCase()
      )
    ) {
      return [...base, activeExistingTx.account];
    }
    return base;
  }, [storeAccounts, activeExistingTx]);

  const defaultAccount = availableAccounts.includes("GPay")
    ? "GPay"
    : (availableAccounts[0] ?? "GPay");

  const [step, setStep] = useState<FormStep>(
    isEditMode ? "details" : "amount"
  );
  const [direction, setDirection] = useState<CashflowDirection>(() =>
    existingTx
      ? existingTx.direction === "credit"
        ? "credit"
        : "debit"
      : initialCreateDirection
  );
  const [amountMinor, setAmountMinor] = useState<number>(
    existingTx ? existingTx.amountMinor : 0
  );
  const [amountBuf, setAmountBuf] = useState<string>(() =>
    minorToNumpadBuffer(existingTx ? existingTx.amountMinor : 0)
  );
  const [account, setAccount] = useState<string>(() => {
    if (!existingTx) {
      return defaultAccount;
    }
    return (
      availableAccounts.find(
        (acc) => acc.toLowerCase() === existingTx.account.toLowerCase()
      ) ?? existingTx.account
    );
  });
  const [counterparty, setCounterparty] = useState<string>(
    existingTx?.recipientDisplayName ?? ""
  );
  const [partyQuery, setPartyQuery] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    existingTx?.categoryId ?? null
  );
  const [categoryAutoApplied, setCategoryAutoApplied] =
    useState<boolean>(false);
  const [rememberForRecipient, setRememberForRecipient] =
    useState<boolean>(false);
  const [occurredAt, setOccurredAt] = useState<number>(
    existingTx?.occurredAt ?? Date.now()
  );
  const [description, setDescription] = useState<string>(
    existingTx?.description ?? ""
  );
  const nextProductIdRef = useRef<number>(1);
  const [products, setProducts] = useState<ProductDraft[]>(() =>
    (existingTx?.products ?? []).map((item) => ({
      id: nextProductIdRef.current++,
      name: item.name,
      amount: item.amount,
    }))
  );
  const [autoFocusProductId, setAutoFocusProductId] = useState<number | null>(
    null
  );
  const productNameRefs = useRef<Map<number, ComponentRef<typeof TextInput>>>(
    new Map()
  );
  const productAmountRefs = useRef<Map<number, ComponentRef<typeof TextInput>>>(
    new Map()
  );
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [numpadOpen, setNumpadOpen] = useState<boolean>(false);
  const [recipientModalOpen, setRecipientModalOpen] = useState<boolean>(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState<boolean>(false);
  const [categoryEditorOpen, setCategoryEditorOpen] = useState<boolean>(false);
  const [categoryEditorInitialName, setCategoryEditorInitialName] =
    useState<string>("");
  const pendingCategoryCreateNameRef = useRef<string | null>(null);
  const [dtModalOpen, setDtModalOpen] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedEditIdRef = useRef<number | null>(existingTx?.id ?? null);
  const isSubmittingRef = useRef<boolean>(false);
  const stepOpacity = useRef(new Animated.Value(1)).current;
  const stepTranslateX = useRef(new Animated.Value(0)).current;
  const prevStepRef = useRef<FormStep>(step);
  const isFallbackRef = useRef<boolean>(isFallback);
  const prevIsFallbackRef = useRef<boolean>(isFallback);
  const fallbackHandledRef = useRef<boolean>(false);
  const rememberTouchedRef = useRef<boolean>(false);
  isFallbackRef.current = isFallback;

  const resetCreateForm = useCallback(() => {
    prevStepRef.current = "amount";
    setStep("amount");
    setDirection(initialCreateDirection);
    setAmountMinor(0);
    setAmountBuf("");
    setAccount(defaultAccount);
    setCounterparty("");
    setPartyQuery("");
    setSelectedCategoryId(null);
    setCategoryAutoApplied(false);
    setRememberForRecipient(false);
    rememberTouchedRef.current = false;
    setOccurredAt(Date.now());
    setDescription("");
    setProducts([]);
    setAutoFocusProductId(null);
    setAccountModalOpen(false);
    setNumpadOpen(false);
    setRecipientModalOpen(false);
    setCategoryModalOpen(false);
    setCategoryEditorOpen(false);
    setCategoryEditorInitialName("");
    pendingCategoryCreateNameRef.current = null;
    setDtModalOpen(false);
    setValidationError(null);
    isSubmittingRef.current = false;
    isDeletingRef.current = false;
    fallbackHandledRef.current = false;
  }, [defaultAccount, initialCreateDirection]);

  useEffect(() => {
    if (!hasEditingParam && !isEditMode) {
      setDirection(initialCreateDirection);
    }
  }, [hasEditingParam, isEditMode, initialCreateDirection]);

  useEffect(() => {
    const fallbackModeChanged = prevIsFallbackRef.current !== isFallback;
    prevIsFallbackRef.current = isFallback;

    if (existingTx !== null && hydratedEditIdRef.current !== existingTx.id) {
      hydratedEditIdRef.current = existingTx.id;
      prevStepRef.current = "details";
      setStep("details");
      setDirection(existingTx.direction === "credit" ? "credit" : "debit");
      setAmountMinor(existingTx.amountMinor);
      setAmountBuf(minorToNumpadBuffer(existingTx.amountMinor));
      setAccount(
        availableAccounts.find(
          (acc) => acc.toLowerCase() === existingTx.account.toLowerCase()
        ) ?? existingTx.account
      );
      setCounterparty(existingTx.recipientDisplayName);
      setPartyQuery("");
      setSelectedCategoryId(existingTx.categoryId);
      setCategoryAutoApplied(false);
      setRememberForRecipient(false);
      rememberTouchedRef.current = false;
      setOccurredAt(existingTx.occurredAt);
      setDescription(existingTx.description ?? "");
      setProducts(
        existingTx.products.map((item) => ({
          id: nextProductIdRef.current++,
          name: item.name,
          amount: item.amount,
        }))
      );
      setAutoFocusProductId(null);
      setAccountModalOpen(false);
      setNumpadOpen(false);
      setRecipientModalOpen(false);
      setCategoryModalOpen(false);
      setCategoryEditorOpen(false);
      setCategoryEditorInitialName("");
      pendingCategoryCreateNameRef.current = null;
      setDtModalOpen(false);
      setValidationError(null);
      isSubmittingRef.current = false;
      isDeletingRef.current = false;
      return;
    }

    if (
      !hasEditingParam &&
      (hydratedEditIdRef.current !== null || fallbackModeChanged)
    ) {
      hydratedEditIdRef.current = null;
      resetCreateForm();
    }
  }, [
    hasEditingParam,
    editingId,
    existingTx,
    isFallback,
    availableAccounts,
    resetCreateForm,
  ]);

  const directionCategories = useMemo(
    () => categories.filter((c) => c.direction === direction),
    [categories, direction]
  );

  const directionUsageMap = useMemo(
    () => buildCategoryUsageMap(transactions, direction),
    [transactions, direction]
  );

  const selectedCategory = useMemo(
    () => directionCategories.find((c) => c.id === selectedCategoryId) ?? null,
    [directionCategories, selectedCategoryId]
  );
  const validCategoryId = selectedCategory?.id ?? null;

  const monogram = (counterparty.trim()[0] || "?").toUpperCase();
  const isCredit = direction === "credit";
  const isStepAmountValid = (parseNumpadBufferToMinor(amountBuf) ?? 0) > 0;

  const trimmedPartyQuery = partyQuery.trim();
  const lowerPartyQuery = trimmedPartyQuery.toLowerCase();
  const normalizedPartyQuery = normalizeRecipientName(trimmedPartyQuery);
  const normalizedCounterparty = normalizeRecipientName(counterparty.trim());

  const matchedRecipient = useMemo(
    () =>
      normalizedCounterparty
        ? (recipients.find((r) => r.normalizedName === normalizedCounterparty) ??
          null)
        : null,
    [recipients, normalizedCounterparty]
  );

  const frequentRecipients = useMemo(() => {
    if (isEditMode) {
      return EMPTY_RECIPIENTS;
    }
    return [...recipients]
      .sort(
        (a, b) =>
          b.transactionCount - a.transactionCount ||
          b.lastSeenAt - a.lastSeenAt
      )
      .slice(0, 3);
  }, [isEditMode, recipients]);

  const { frequentAccounts, otherAccounts } = useMemo(() => {
    if (isEditMode) {
      return {
        frequentAccounts: EMPTY_ACCOUNTS,
        otherAccounts: availableAccounts,
      };
    }
    const stats = new Map<string, { count: number; lastSeenAt: number }>();
    for (const tx of transactions) {
      const prev = stats.get(tx.account);
      if (prev) {
        prev.count += 1;
        if (tx.occurredAt > prev.lastSeenAt) {
          prev.lastSeenAt = tx.occurredAt;
        }
      } else {
        stats.set(tx.account, { count: 1, lastSeenAt: tx.occurredAt });
      }
    }
    const rankedFrequent = [...availableAccounts]
      .filter((src) => (stats.get(src)?.count ?? 0) > 0)
      .sort((a, b) => {
        const sa = stats.get(a) ?? { count: 0, lastSeenAt: 0 };
        const sb = stats.get(b) ?? { count: 0, lastSeenAt: 0 };
        return sb.count - sa.count || sb.lastSeenAt - sa.lastSeenAt;
      })
      .slice(0, 3);
    const frequentSet = new Set<string>(rankedFrequent);
    const remaining = availableAccounts.filter(
      (src) => !frequentSet.has(src)
    );
    return { frequentAccounts: rankedFrequent, otherAccounts: remaining };
  }, [isEditMode, transactions, availableAccounts]);

  const sortedRecipients = useMemo(() => {
    if (isEditMode) {
      return EMPTY_RECIPIENTS;
    }
    return [...recipients].sort(
      (a, b) =>
        b.lastSeenAt - a.lastSeenAt || b.transactionCount - a.transactionCount
    );
  }, [isEditMode, recipients]);

  const filteredRecipients = useMemo(() => {
    if (isEditMode) {
      return EMPTY_RECIPIENTS;
    }
    if (!lowerPartyQuery) {
      return sortedRecipients;
    }
    return sortedRecipients.filter((r) => {
      const catName =
        (direction === "credit" ? r.creditCategoryName : r.categoryName) ?? "";
      return (
        r.displayName.toLowerCase().includes(lowerPartyQuery) ||
        r.normalizedName.includes(lowerPartyQuery) ||
        (normalizedPartyQuery.length > 0 &&
          r.normalizedName.includes(normalizedPartyQuery)) ||
        catName.toLowerCase().includes(lowerPartyQuery)
      );
    });
  }, [isEditMode, sortedRecipients, lowerPartyQuery, normalizedPartyQuery, direction]);

  const hasExactPartyMatch = useMemo(() => {
    if (isEditMode || !normalizedPartyQuery) {
      return true;
    }
    return recipients.some((r) => r.normalizedName === normalizedPartyQuery);
  }, [isEditMode, recipients, normalizedPartyQuery]);

  const frequentIds = useMemo(
    () => new Set(frequentRecipients.map((r) => r.id)),
    [frequentRecipients]
  );

  const otherRecipients = useMemo(() => {
    if (isEditMode) {
      return EMPTY_RECIPIENTS;
    }
    return !trimmedPartyQuery
      ? filteredRecipients.filter((r) => !frequentIds.has(r.id))
      : filteredRecipients;
  }, [isEditMode, filteredRecipients, frequentIds, trimmedPartyQuery]);

  const isCustomCounterparty = useMemo(() => {
    if (isEditMode) {
      return false;
    }
    const trimmed = counterparty.trim();
    if (!trimmed) {
      return false;
    }
    if (normalizedCounterparty) {
      return !recipients.some(
        (r) => r.normalizedName === normalizedCounterparty
      );
    }
    const lower = trimmed.toLowerCase();
    return !recipients.some((r) => r.displayName.toLowerCase() === lower);
  }, [isEditMode, counterparty, normalizedCounterparty, recipients]);

  const handleSelectRecipient = useCallback(
    (selection: RecipientSelection) => {
      Keyboard.dismiss();
      setCounterparty(selection.displayName);
      if (selection.isExisting && selection.categoryId !== null) {
        setSelectedCategoryId(selection.categoryId);
        setCategoryAutoApplied(true);
      } else {
        setSelectedCategoryId((prev) => (categoryAutoApplied ? null : prev));
        setCategoryAutoApplied(false);
      }
      setRememberForRecipient(false);
      rememberTouchedRef.current = false;
      setRecipientModalOpen(false);
      setPartyQuery("");
      setValidationError(null);
    },
    [categoryAutoApplied]
  );

  const handlePickRecipientItem = useCallback(
    (r: RecipientSummary) => {
      handleSelectRecipient({
        displayName: r.displayName,
        categoryId: getRecipientCategoryId(r, direction),
        isExisting: true,
      });
      setStep(getNextTransactionStep(step, direction, availableAccounts.length));
    },
    [handleSelectRecipient, direction, step, availableAccounts.length]
  );

  const handleSelectCustomRecipient = useCallback(
    (displayName: string) => {
      handleSelectRecipient({
        displayName,
        categoryId: null,
        isExisting: false,
      });
      setStep(getNextTransactionStep(step, direction, availableAccounts.length));
    },
    [handleSelectRecipient, step, direction, availableAccounts.length]
  );

  const navigateExit = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const finishCurrentFallback = useCallback(() => {
    clearPendingFallback();
    const remaining = useTransactionStore.getState().pendingFallbackQueue.length;
    if (remaining > 0) {
      resetCreateForm();
    } else {
      fallbackHandledRef.current = true;
      navigateExit();
    }
  }, [clearPendingFallback, resetCreateForm, navigateExit]);

  const handleDiscardAllFallbacks = useCallback(() => {
    fallbackHandledRef.current = true;
    clearAllPendingFallbacks();
    navigateExit();
  }, [clearAllPendingFallbacks, navigateExit]);

  const handleCancel = useCallback(() => {
    if (isFallback) {
      finishCurrentFallback();
      return;
    }
    navigateExit();
  }, [isFallback, finishCurrentFallback, navigateExit]);

  useEffect(() => {
    return () => {
      if (isFallbackRef.current && !fallbackHandledRef.current) {
        clearAllPendingFallbacks();
      }
    };
  }, [clearAllPendingFallbacks]);

  const handlePromptCancel = useCallback(() => {
    if (isFallback && pendingFallbackQueueLength > 1) {
      Alert.alert("Cancel transaction?", "Discard this unsaved transaction?", [
        { text: "Keep Editing", style: "cancel" },
        { text: "Skip This", onPress: handleCancel },
        {
          text: "Discard All",
          style: "destructive",
          onPress: handleDiscardAllFallbacks,
        },
      ]);
      return;
    }
    const hasInput =
      (parseNumpadBufferToMinor(amountBuf) ?? 0) > 0 ||
      counterparty.trim().length > 0 ||
      partyQuery.trim().length > 0 ||
      description.trim().length > 0 ||
      products.some(
        (p) => p.name.trim().length > 0 || p.amount.trim().length > 0
      );
    if (!hasInput) {
      handleCancel();
      return;
    }
    Alert.alert("Cancel transaction?", "Discard this unsaved transaction?", [
      { text: "Keep Editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: handleCancel,
      },
    ]);
  }, [
    amountBuf,
    counterparty,
    partyQuery,
    description,
    products,
    isFallback,
    pendingFallbackQueueLength,
    handleCancel,
    handleDiscardAllFallbacks,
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

    stepOpacity.setValue(0);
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
    };
  }, [stepOpacity, stepTranslateX]);

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    if (isEditMode) {
      handleCancel();
      return;
    }
    const prevStep = getPrevTransactionStep(
      step,
      direction,
      availableAccounts.length
    );
    if (prevStep === null) {
      handlePromptCancel();
      return;
    }
    if (step === "details") {
      setAccountModalOpen(false);
    }
    setStep(prevStep);
  }, [
    isEditMode,
    step,
    direction,
    availableAccounts.length,
    handleCancel,
    handlePromptCancel,
  ]);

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

  const handleChangeDirection = (nextDir: CashflowDirection) => {
    if (nextDir === direction) {
      return;
    }
    Keyboard.dismiss();
    setDirection(nextDir);
    setValidationError(null);
    setPartyQuery("");
    setAccountModalOpen(false);
    setCategoryModalOpen(false);
    setCategoryEditorOpen(false);
    setCategoryEditorInitialName("");
    pendingCategoryCreateNameRef.current = null;

    if (isEditMode) {
      setSelectedCategoryId(
        existingTx && existingTx.direction === nextDir
          ? existingTx.categoryId
          : null
      );
      setCategoryAutoApplied(false);
    } else {
      const nextLearnedId = getRecipientCategoryId(matchedRecipient, nextDir);
      if (nextLearnedId !== null) {
        setSelectedCategoryId(nextLearnedId);
        setCategoryAutoApplied(true);
      } else {
        setSelectedCategoryId(null);
        setCategoryAutoApplied(false);
      }
    }
    setRememberForRecipient(false);
    rememberTouchedRef.current = false;

    if (!isEditMode) {
      setStep(
        resolveTransactionStepOnDirectionChange({
          currentStep: step,
          nextDirection: nextDir,
          accountCount: availableAccounts.length,
          hasCounterparty: counterparty.trim().length > 0,
        })
      );
    }
  };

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
    setStep(
      getNextTransactionStep("amount", direction, availableAccounts.length)
    );
  }, [amountBuf, direction, availableAccounts.length]);

  const handleGoToAmount = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    setStep("amount");
  }, []);

  const handleGoToFrom = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    setStep("from");
  }, []);

  const handleSelectAccount = useCallback((src: string) => {
    setAccount(src);
    setValidationError(null);
    setAccountModalOpen(false);
  }, []);

  const handlePickAccountInStep = useCallback(
    (src: string) => {
      Keyboard.dismiss();
      setAccount(src);
      setValidationError(null);
      setStep(getNextTransactionStep(step, direction, availableAccounts.length));
    },
    [step, direction, availableAccounts.length]
  );

  const handleChangePartyQuery = useCallback((text: string) => {
    setPartyQuery(text);
    setValidationError(null);
  }, []);

  const handleClearPartyQuery = useCallback(() => {
    setPartyQuery("");
  }, []);

  const handleClearCustomCounterparty = useCallback(() => {
    setCounterparty("");
    setCategoryAutoApplied(false);
    setRememberForRecipient(false);
    rememberTouchedRef.current = false;
  }, []);

  const handleAccountStepNext = useCallback(() => {
    Keyboard.dismiss();
    setValidationError(null);
    setStep(getNextTransactionStep(step, direction, availableAccounts.length));
  }, [step, direction, availableAccounts.length]);

  const handlePartyStepNext = useCallback(() => {
    const nextStep = getNextTransactionStep(
      step,
      direction,
      availableAccounts.length
    );
    let resolved = counterparty.trim();
    if (trimmedPartyQuery) {
      const matched = recipients.find(
        (r) => r.normalizedName === normalizedPartyQuery
      );
      if (matched) {
        resolved = matched.displayName;
        setCounterparty(matched.displayName);
        const learnedCategoryId = getRecipientCategoryId(matched, direction);
        if (learnedCategoryId !== null) {
          setSelectedCategoryId(learnedCategoryId);
          setCategoryAutoApplied(true);
        } else {
          if (categoryAutoApplied) {
            setSelectedCategoryId(null);
          }
          setCategoryAutoApplied(false);
        }
      } else {
        resolved = trimmedPartyQuery;
        setCounterparty(resolved);
        if (categoryAutoApplied) {
          setSelectedCategoryId(null);
        }
        setCategoryAutoApplied(false);
      }
      setRememberForRecipient(false);
      rememberTouchedRef.current = false;
      setPartyQuery("");
    }
    if (!resolved) {
      setValidationError(
        isCredit ? "Select or enter a sender." : "Select or enter a recipient."
      );
      return;
    }
    Keyboard.dismiss();
    setValidationError(null);
    setStep(nextStep);
  }, [
    step,
    availableAccounts.length,
    counterparty,
    trimmedPartyQuery,
    recipients,
    normalizedPartyQuery,
    direction,
    categoryAutoApplied,
    isCredit,
  ]);

  const handleOpenAccountModal = useCallback(() => {
    Keyboard.dismiss();
    setAccountModalOpen(true);
  }, []);

  const handleOpenCategoryModal = useCallback(() => {
    Keyboard.dismiss();
    setAccountModalOpen(false);
    setCategoryModalOpen(true);
  }, []);

  const handleCloseCategoryModal = useCallback(() => {
    Keyboard.dismiss();
    setCategoryModalOpen(false);
  }, []);

  const handleRequestCreateCategory = useCallback((initialName: string) => {
    pendingCategoryCreateNameRef.current = initialName;
    setCategoryModalOpen(false);
  }, []);

  const handleCategoryModalDismissed = useCallback(() => {
    const pendingName = pendingCategoryCreateNameRef.current;
    pendingCategoryCreateNameRef.current = null;
    if (pendingName !== null) {
      setCategoryEditorInitialName(pendingName);
      setCategoryEditorOpen(true);
    }
  }, []);

  const handleCloseCategoryEditor = useCallback(() => {
    Keyboard.dismiss();
    setCategoryEditorOpen(false);
  }, []);

  const handleCategoryEditorDismissed = useCallback(() => {
    setCategoryEditorInitialName("");
  }, []);

  const handleChangeRememberForRecipient = useCallback((value: boolean) => {
    rememberTouchedRef.current = true;
    setRememberForRecipient(value);
  }, []);

  const handleSelectCategory = useCallback(
    (categoryId: number | null) => {
      setSelectedCategoryId(categoryId);
      setCategoryAutoApplied(false);
      if (categoryId === null) {
        setRememberForRecipient(false);
      } else if (!rememberTouchedRef.current) {
        setRememberForRecipient(
          !getRecipientCategoryId(matchedRecipient, direction)
        );
      }
      setCategoryModalOpen(false);
    },
    [matchedRecipient, direction]
  );

  const handleSubmitNewCategory = useCallback(
    (payload: CategoryEditorSheetSubmitPayload): string | null => {
      const trimmed = payload.name.trim();
      if (!trimmed) {
        return "Category name cannot be empty.";
      }

      const lower = trimmed.toLocaleLowerCase();
      const isDuplicate = useTransactionStore
        .getState()
        .categories.some(
          (c) =>
            c.direction === payload.direction &&
            c.name.trim().toLocaleLowerCase() === lower
        );
      if (isDuplicate) {
        return `Category "${trimmed}" already exists.`;
      }

      const ok = addCategory({
        name: trimmed,
        direction: payload.direction,
        color: payload.color,
        icon: payload.icon,
      });

      if (ok) {
        const created = useTransactionStore
          .getState()
          .categories.find(
            (c) =>
              c.direction === payload.direction &&
              c.name.trim().toLocaleLowerCase() === lower
          );
        if (created) {
          handleSelectCategory(created.id);
        }
        return null;
      }

      const message =
        useTransactionStore.getState().toast?.message ??
        "Could not save category.";
      dismissToast();
      return message;
    },
    [addCategory, dismissToast, handleSelectCategory]
  );

  const handleOpenNumpad = useCallback(() => {
    Keyboard.dismiss();
    setNumpadOpen(true);
  }, []);

  const handleOpenRecipientModal = useCallback(() => {
    Keyboard.dismiss();
    setRecipientModalOpen(true);
  }, []);

  const handleOpenDateTimeModal = useCallback(() => {
    Keyboard.dismiss();
    setDtModalOpen(true);
  }, []);

  const handleAddProduct = useCallback(() => {
    const nextId = nextProductIdRef.current++;
    setProducts((prev) => [...prev, { id: nextId, name: "", amount: "" }]);
    setAutoFocusProductId(nextId);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    if (scrollTimerRef.current !== null) {
      clearTimeout(scrollTimerRef.current);
    }
    const delayMs = Keyboard.isVisible() ? 80 : 280;
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      scrollViewRef.current?.scrollToEnd({ animated: !reduceMotion });
    }, delayMs);
  }, [reduceMotion]);

  useEffect(() => {
    if (autoFocusProductId === null) {
      return;
    }
    const timer = setTimeout(() => {
      productNameRefs.current.get(autoFocusProductId)?.focus();
      scrollToBottom();
      setAutoFocusProductId(null);
    }, 50);
    return () => clearTimeout(timer);
  }, [autoFocusProductId, scrollToBottom]);

  const registerProductNameRef = useCallback(
    (id: number, node: ComponentRef<typeof TextInput> | null) => {
      if (node) {
        productNameRefs.current.set(id, node);
      } else {
        productNameRefs.current.delete(id);
      }
    },
    []
  );

  const registerProductAmountRef = useCallback(
    (id: number, node: ComponentRef<typeof TextInput> | null) => {
      if (node) {
        productAmountRefs.current.set(id, node);
      } else {
        productAmountRefs.current.delete(id);
      }
    },
    []
  );

  const focusProductAmount = useCallback((id: number) => {
    productAmountRefs.current.get(id)?.focus();
  }, []);

  const handleUpdateProduct = useCallback(
    (id: number, field: "name" | "amount", value: string) => {
      const nextValue =
        field === "amount" ? sanitizeProductAmountInput(value) : value;
      setProducts((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, [field]: nextValue } : item
        )
      );
    },
    []
  );

  const handleRemoveProduct = useCallback((id: number) => {
    setProducts((prev) => prev.filter((item) => item.id !== id));
    setAutoFocusProductId((prev) => (prev === id ? null : prev));
  }, []);

  const handleSave = useCallback(() => {
    if (isSubmittingRef.current || isDeletingRef.current) {
      return;
    }
    Keyboard.dismiss();
    setValidationError(null);
    const effectiveAmountMinor = amountMinor;

    if (
      !Number.isSafeInteger(effectiveAmountMinor) ||
      effectiveAmountMinor <= 0
    ) {
      setValidationError("Enter a positive amount.");
      return;
    }

    const cleanDescription = description.trim() || null;
    const cleanProducts: TransactionProduct[] = products
      .map((item) => ({
        name: item.name.trim(),
        amount: item.amount.trim().replace(/\.$/, ""),
      }))
      .filter((item) => item.name.length > 0 || item.amount.length > 0);

    if (isEditMode && existingTx) {
      isSubmittingRef.current = true;
      const ok = editTransaction(existingTx.id, {
        amountMinor: effectiveAmountMinor,
        direction,
        occurredAt,
        categoryId: validCategoryId,
        rememberForRecipient:
          validCategoryId !== null ? rememberForRecipient : false,
        account,
        description: cleanDescription,
        products: cleanProducts,
      });
      if (ok) {
        navigateExit();
      } else {
        isSubmittingRef.current = false;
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

    isSubmittingRef.current = true;
    const ok = addManualTransaction({
      recipientDisplayName: trimmedParty,
      amountMinor: effectiveAmountMinor,
      direction,
      occurredAt,
      categoryId: validCategoryId,
      rememberForRecipient:
        validCategoryId !== null ? rememberForRecipient : false,
      rawShareTitle: isFallback ? (pendingFallback?.rawTitle ?? null) : null,
      account,
      description: cleanDescription,
      products: cleanProducts,
    });

    if (ok) {
      if (isFallback) {
        finishCurrentFallback();
      } else {
        navigateExit();
      }
    } else {
      isSubmittingRef.current = false;
    }
  }, [
    amountMinor,
    description,
    products,
    isEditMode,
    existingTx,
    editTransaction,
    direction,
    occurredAt,
    validCategoryId,
    rememberForRecipient,
    account,
    navigateExit,
    counterparty,
    isCredit,
    addManualTransaction,
    isFallback,
    pendingFallback,
    finishCurrentFallback,
  ]);

  const handleDelete = useCallback(() => {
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
  }, [existingTx, removeTransaction, navigateExit]);

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const amountPrefix = isCredit ? `+${symbol}` : symbol;
  const activeFallback = isFallback ? pendingFallback : null;
  const skipAccountStep = !isEditMode && availableAccounts.length === 1;
  const progressSteps = useMemo(
    () => getTransactionProgressSteps(direction, availableAccounts.length),
    [direction, availableAccounts.length]
  );
  const currentProgressIdx =
    step === "details" ? progressSteps.length : progressSteps.indexOf(step);
  const isAccountStep =
    !skipAccountStep &&
    ((step === "from" && !isCredit) || (step === "to" && isCredit));
  const showBackButton = isEditMode || step !== "amount";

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
          <View style={styles.topBarCenter} />
          <View style={styles.topBarSpacer} />
        </View>
        <View style={styles.missingStateWrap}>
          {!initialized ? (
            <View
              style={[
                styles.missingCard,
                !isDark && styles.lightCardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.missingSub, { color: colors.textSecondary }]}>
                Loading transaction...
              </Text>
            </View>
          ) : isTransferRedirect ? (
            <View
              style={[
                styles.missingCard,
                !isDark && styles.lightCardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.missingSub, { color: colors.textSecondary }]}>
                Opening transfer editor...
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.missingCard,
                !isDark && styles.lightCardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.missingTitle, { color: colors.text }]}>
                Transaction not found
              </Text>
              <Text
                style={[styles.missingSub, { color: colors.textSecondary }]}
              >
                This transaction may have been deleted or the link is invalid.
              </Text>
              <Pressable
                onPress={navigateExit}
                accessibilityRole="button"
                accessibilityLabel="Go Back"
                style={({ pressed }) => [
                  styles.missingBtn,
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
                    styles.missingBtnText,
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
          <View
            style={[
              styles.typeToggle,
              !isDark && styles.lightCardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Pressable
              onPress={() => handleChangeDirection("debit")}
              accessibilityRole="tab"
              accessibilityState={{ selected: !isCredit }}
              style={[
                styles.typeBtn,
                { borderRadius: radii.pill },
                !isCredit && {
                  backgroundColor: colors.inkIsland,
                  borderColor: colors.inkIslandBorder,
                  borderWidth: isDark ? 1 : 0,
                },
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  {
                    color: !isCredit
                      ? colors.inkIslandText
                      : colors.textSecondary,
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
                styles.typeBtn,
                { borderRadius: radii.pill },
                isCredit && { backgroundColor: colors.accentGreen },
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  {
                    color: isCredit
                      ? colors.onAccentGreen
                      : colors.textSecondary,
                  },
                ]}
              >
                Income
              </Text>
            </Pressable>
          </View>
        </View>

        {!isEditMode ? (
          <Pressable
            onPress={handlePromptCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel transaction"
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
          {progressSteps.map((s, idx) => {
            const filled = idx <= currentProgressIdx;
            return (
              <View
                key={s}
                style={[
                  styles.progressBar,
                  {
                    borderRadius: radii.pill,
                    backgroundColor: filled
                      ? isCredit
                        ? colors.accentGreen
                        : colors.text
                      : colors.separator,
                  },
                ]}
              />
            );
          })}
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
              fallback={activeFallback}
              fallbackQueueCount={isFallback ? pendingFallbackQueueLength : undefined}
              amountPrefix={amountPrefix}
              amountBuf={amountBuf}
              isCredit={isCredit}
              isStepAmountValid={isStepAmountValid}
              validationError={validationError}
              onKeyPress={handleNumpadKeyPress}
              onQuickPresetPress={handleQuickPresetPress}
              onBackspaceLongPress={handleNumpadBackspaceLongPress}
              onNext={handleAmountNext}
            />
          ) : step === "from" || step === "to" ? (
            isAccountStep ? (
              <AccountStep
                step={step}
                fallback={activeFallback}
                fallbackQueueCount={isFallback ? pendingFallbackQueueLength : undefined}
                direction={direction}
                amountMinor={amountMinor}
                currency={currency}
                account={account}
                counterparty={counterparty}
                availableAccounts={availableAccounts}
                frequentAccounts={frequentAccounts}
                otherAccounts={otherAccounts}
                validationError={validationError}
                onGoToAmount={handleGoToAmount}
                onGoToFrom={handleGoToFrom}
                onSelectAccount={handlePickAccountInStep}
                onNext={handleAccountStepNext}
              />
            ) : (
              <PartyStep
                step={step}
                fallback={activeFallback}
                fallbackQueueCount={isFallback ? pendingFallbackQueueLength : undefined}
                direction={direction}
                amountMinor={amountMinor}
                currency={currency}
                account={account}
                counterparty={counterparty}
                monogram={monogram}
                partyQuery={partyQuery}
                trimmedPartyQuery={trimmedPartyQuery}
                normalizedPartyQuery={normalizedPartyQuery}
                normalizedCounterparty={normalizedCounterparty}
                recipients={recipients}
                frequentRecipients={frequentRecipients}
                otherRecipients={otherRecipients}
                isCustomCounterparty={isCustomCounterparty}
                hasExactPartyMatch={hasExactPartyMatch}
                validationError={validationError}
                onGoToAmount={handleGoToAmount}
                onGoToFrom={skipAccountStep ? undefined : handleGoToFrom}
                onChangePartyQuery={handleChangePartyQuery}
                onClearPartyQuery={handleClearPartyQuery}
                onClearCustomCounterparty={handleClearCustomCounterparty}
                onPickRecipientItem={handlePickRecipientItem}
                onSelectCustomRecipient={handleSelectCustomRecipient}
                onNext={handlePartyStepNext}
              />
            )
          ) : (
            <DetailsStep
              scrollViewRef={scrollViewRef}
              noteInputRef={noteInputRef}
              fallback={activeFallback}
              fallbackQueueCount={isFallback ? pendingFallbackQueueLength : undefined}
              isEditMode={isEditMode}
              direction={direction}
              amountMinor={amountMinor}
              currency={currency}
              account={account}
              counterparty={counterparty}
              monogram={monogram}
              selectedCategory={selectedCategory}
              validCategoryId={validCategoryId}
              categoryAutoApplied={categoryAutoApplied}
              rememberForRecipient={rememberForRecipient}
              occurredAt={occurredAt}
              description={description}
              products={products}
              validationError={validationError}
              onOpenNumpad={handleOpenNumpad}
              onOpenAccountModal={handleOpenAccountModal}
              onOpenRecipientModal={handleOpenRecipientModal}
              onOpenCategoryModal={handleOpenCategoryModal}
              onChangeRememberForRecipient={handleChangeRememberForRecipient}
              onOpenDateTimeModal={handleOpenDateTimeModal}
              onChangeDescription={setDescription}
              onScrollToBottom={scrollToBottom}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onRemoveProduct={handleRemoveProduct}
              registerProductNameRef={registerProductNameRef}
              registerProductAmountRef={registerProductAmountRef}
              onFocusProductAmount={focusProductAmount}
              onSave={handleSave}
              onDelete={handleDelete}
            />
          )}
        </Animated.View>
      </KeyboardAwareView>

      <AmountNumpadModal
        visible={numpadOpen}
        initialAmountMinor={amountMinor}
        direction={direction}
        currency={currency}
        onApply={(nextMinor) => {
          setAmountMinor(nextMinor);
          setAmountBuf(minorToNumpadBuffer(nextMinor));
          setNumpadOpen(false);
        }}
        onClose={() => setNumpadOpen(false)}
      />

      <AccountPickerModal
        visible={accountModalOpen}
        title={isCredit ? "To Account" : "From Account"}
        subtitle="Select an account"
        accounts={availableAccounts}
        selectedAccount={account}
        onSelect={handleSelectAccount}
        onClose={() => setAccountModalOpen(false)}
      />

      <RecipientPickerModal
        visible={recipientModalOpen}
        direction={direction}
        recipients={recipients}
        onSelect={handleSelectRecipient}
        onClose={() => setRecipientModalOpen(false)}
      />

      <CategoryPickerModal
        visible={categoryModalOpen}
        title="Choose Category"
        subtitle={
          counterparty.trim()
            ? `For ${counterparty.trim()}`
            : direction === "credit"
              ? "Income category"
              : "Expense category"
        }
        direction={direction}
        categories={directionCategories}
        selectedCategoryId={validCategoryId}
        merchantName={counterparty.trim() || null}
        usageByCategoryId={directionUsageMap}
        allowUncategorized
        onSelect={handleSelectCategory}
        onRequestCreate={handleRequestCreateCategory}
        onClose={handleCloseCategoryModal}
        onDismissed={handleCategoryModalDismissed}
      />

      <CategoryEditorSheet
        visible={categoryEditorOpen}
        editingCategory={null}
        initialDirection={direction}
        initialName={categoryEditorInitialName}
        lockDirection
        onClose={handleCloseCategoryEditor}
        onDismissed={handleCategoryEditorDismissed}
        onSubmit={handleSubmitNewCategory}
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
  keyboardAvoid: {
    flex: 1,
  },
  stepContainer: {
    flex: 1,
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
  typeToggle: {
    flexDirection: "row",
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  typeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  typeBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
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
    fontSize: 16,
    textAlign: "center",
  },
  missingSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    textAlign: "center",
    marginBottom: 6,
  },
  missingBtn: {
    height: 40,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  missingBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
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
});
