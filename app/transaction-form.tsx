import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Alert,
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { AmountNumpadModal } from "@/components/AmountNumpadModal";
import { DateTimePickerModal } from "@/components/DateTimePickerModal";
import {
  RecipientPickerModal,
  type RecipientSelection,
} from "@/components/RecipientPickerModal";
import {
  ChevronIcon,
  CloseIcon,
  PillButton,
  PlusIcon,
  SearchIcon,
  SectionLabel,
  StatusDot,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import {
  TRANSACTION_ACCOUNTS,
  type TransactionProduct,
} from "@/data/db/types";
import type { RecipientSummary } from "@/data/repositories/recipientRepository";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { TransactionDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMinorCurrency,
  formatTransactionDate,
} from "@/utils/formatters";
import {
  NUMPAD_KEYS,
  applyNumpadKey,
  formatNumpadBuffer,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
  sanitizeProductAmountInput,
} from "@/utils/numpadUtils";

type OpenDrawer = "account" | "category" | null;
type FormStep = "amount" | "from" | "to" | "details";

interface ProductDraft {
  id: number;
  name: string;
  amount: string;
}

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

const EMPTY_RECIPIENTS: RecipientSummary[] = [];
const EMPTY_ACCOUNTS: readonly string[] = [];

const ProductRowItem = memo(function ProductRowItem({
  item,
  onUpdate,
  onRemove,
  onFocusField,
  registerNameRef,
  registerAmountRef,
  onFocusAmount,
}: {
  item: ProductDraft;
  onUpdate: (id: number, field: "name" | "amount", value: string) => void;
  onRemove: (id: number) => void;
  onFocusField: () => void;
  registerNameRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  registerAmountRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  onFocusAmount: (id: number) => void;
}) {
  const { colors, radii } = useTheme();
  const handleNameRef = useCallback(
    (node: ComponentRef<typeof TextInput> | null) =>
      registerNameRef(item.id, node),
    [item.id, registerNameRef]
  );
  const handleAmountRef = useCallback(
    (node: ComponentRef<typeof TextInput> | null) =>
      registerAmountRef(item.id, node),
    [item.id, registerAmountRef]
  );

  return (
    <View style={styles.productRow}>
      <TextInput
        ref={handleNameRef}
        value={item.name}
        onChangeText={(text) => onUpdate(item.id, "name", text)}
        placeholder="Product"
        placeholderTextColor={colors.textTertiary}
        returnKeyType="next"
        onSubmitEditing={() => onFocusAmount(item.id)}
        onFocus={onFocusField}
        style={[
          styles.productInput,
          styles.productNameInput,
          {
            backgroundColor: colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.sm,
            color: colors.text,
          },
        ]}
      />
      <TextInput
        ref={handleAmountRef}
        value={item.amount}
        onChangeText={(text) => onUpdate(item.id, "amount", text)}
        placeholder="Amount"
        placeholderTextColor={colors.textTertiary}
        keyboardType="decimal-pad"
        returnKeyType="done"
        onFocus={onFocusField}
        style={[
          styles.productInput,
          styles.productAmountInput,
          {
            backgroundColor: colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.sm,
            color: colors.text,
          },
        ]}
      />
      <Pressable
        onPress={() => onRemove(item.id)}
        accessibilityLabel="Remove product"
        style={({ pressed }) => [
          styles.removeProductBtn,
          {
            backgroundColor: pressed ? colors.borderStrong : colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.pill,
          },
        ]}
      >
        <CloseIcon size={11} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
});

function formatBigAmount(
  amountMinor: number,
  direction: TransactionDirection,
  currency: string = "INR"
): string {
  const formatted = formatMinorCurrency(amountMinor, currency);
  const clean = amountMinor % 100 === 0 ? formatted.slice(0, -3) : formatted;
  return direction === "credit" ? `+${clean}` : clean;
}

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  const rawId = typeof params.id === "string" ? params.id.trim() : "";
  const hasEditingParam = rawId.length > 0;
  const parsedId = hasEditingParam ? Number(rawId) : null;
  const editingId =
    parsedId !== null && Number.isSafeInteger(parsedId) && parsedId > 0
      ? parsedId
      : null;
  const isFallback = params.mode === "fallback";

  const { colors, radii, spacing } = useTheme();

  const initialized = useTransactionStore((s) => s.initialized);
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
    if (editingId === null) {
      return null;
    }
    return transactions.find((tx) => tx.id === editingId) ?? null;
  }, [editingId, transactions]);

  const isEditMode = existingTx !== null;
  const currency = existingTx?.currency ?? "INR";

  const [step, setStep] = useState<FormStep>(
    isEditMode ? "details" : "amount"
  );
  const [direction, setDirection] = useState<TransactionDirection>(
    existingTx?.direction ?? "debit"
  );
  const [amountMinor, setAmountMinor] = useState<number>(
    existingTx ? existingTx.amountMinor : 0
  );
  const [amountBuf, setAmountBuf] = useState<string>(() =>
    minorToNumpadBuffer(existingTx ? existingTx.amountMinor : 0)
  );
  const [account, setAccount] = useState<string>(existingTx?.account ?? "GPay");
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
  const [openDrawer, setOpenDrawer] = useState<OpenDrawer>(null);
  const [numpadOpen, setNumpadOpen] = useState<boolean>(false);
  const [recipientModalOpen, setRecipientModalOpen] = useState<boolean>(false);
  const [dtModalOpen, setDtModalOpen] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [keyboardInset, setKeyboardInset] = useState<number>(0);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const baseHeightRef = useRef<number>(0);
  const currentHeightRef = useRef<number>(0);
  const isKeyboardOpenRef = useRef<boolean>(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedEditIdRef = useRef<number | null>(existingTx?.id ?? null);
  const isSubmittingRef = useRef<boolean>(false);
  const isDeletingRef = useRef<boolean>(false);
  const isFallbackRef = useRef<boolean>(isFallback);
  const fallbackHandledRef = useRef<boolean>(false);
  isFallbackRef.current = isFallback;

  useEffect(() => {
    if (existingTx !== null && hydratedEditIdRef.current !== existingTx.id) {
      hydratedEditIdRef.current = existingTx.id;
      setStep("details");
      setDirection(existingTx.direction);
      setAmountMinor(existingTx.amountMinor);
      setAmountBuf(minorToNumpadBuffer(existingTx.amountMinor));
      setAccount(existingTx.account);
      setCounterparty(existingTx.recipientDisplayName);
      setPartyQuery("");
      setSelectedCategoryId(existingTx.categoryId);
      setCategoryAutoApplied(false);
      setRememberForRecipient(false);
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
      setOpenDrawer(null);
      setNumpadOpen(false);
      setRecipientModalOpen(false);
      setDtModalOpen(false);
      setValidationError(null);
      isSubmittingRef.current = false;
      isDeletingRef.current = false;
      return;
    }

    if (!hasEditingParam && hydratedEditIdRef.current !== null) {
      hydratedEditIdRef.current = null;
      setStep("amount");
      setDirection("debit");
      setAmountMinor(0);
      setAmountBuf("");
      setAccount("GPay");
      setCounterparty("");
      setPartyQuery("");
      setSelectedCategoryId(null);
      setCategoryAutoApplied(false);
      setRememberForRecipient(false);
      setOccurredAt(Date.now());
      setDescription("");
      setProducts([]);
      setAutoFocusProductId(null);
      setOpenDrawer(null);
      setNumpadOpen(false);
      setRecipientModalOpen(false);
      setDtModalOpen(false);
      setValidationError(null);
      isSubmittingRef.current = false;
      isDeletingRef.current = false;
    }
  }, [hasEditingParam, editingId, existingTx]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );
  const validCategoryId = selectedCategory?.id ?? null;

  const accountMeta = ACCOUNT_META[account] ?? {
    badge: (account[0] || "A").toUpperCase(),
    isGpayTone: false,
  };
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

  const isRecipientSelected = (r: RecipientSummary): boolean =>
    normalizedCounterparty
      ? r.normalizedName === normalizedCounterparty
      : counterparty.trim().toLowerCase() === r.displayName.toLowerCase();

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
        otherAccounts: TRANSACTION_ACCOUNTS,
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
    const rankedFrequent = [...TRANSACTION_ACCOUNTS]
      .filter((src) => (stats.get(src)?.count ?? 0) > 0)
      .sort((a, b) => {
        const sa = stats.get(a) ?? { count: 0, lastSeenAt: 0 };
        const sb = stats.get(b) ?? { count: 0, lastSeenAt: 0 };
        return sb.count - sa.count || sb.lastSeenAt - sa.lastSeenAt;
      })
      .slice(0, 3);
    const frequentSet = new Set<string>(rankedFrequent);
    const remaining = TRANSACTION_ACCOUNTS.filter(
      (src) => !frequentSet.has(src)
    );
    return { frequentAccounts: rankedFrequent, otherAccounts: remaining };
  }, [isEditMode, transactions]);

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
    return sortedRecipients.filter(
      (r) =>
        r.displayName.toLowerCase().includes(lowerPartyQuery) ||
        r.normalizedName.includes(lowerPartyQuery) ||
        (normalizedPartyQuery.length > 0 &&
          r.normalizedName.includes(normalizedPartyQuery)) ||
        (r.categoryName ?? "").toLowerCase().includes(lowerPartyQuery)
    );
  }, [isEditMode, sortedRecipients, lowerPartyQuery, normalizedPartyQuery]);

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

  const handleSelectRecipient = (selection: RecipientSelection) => {
    setCounterparty(selection.displayName);
    if (selection.isExisting && selection.categoryId !== null) {
      setSelectedCategoryId(selection.categoryId);
      setCategoryAutoApplied(true);
    } else {
      if (categoryAutoApplied) {
        setSelectedCategoryId(null);
      }
      setCategoryAutoApplied(false);
    }
    setRememberForRecipient(false);
    setRecipientModalOpen(false);
    setPartyQuery("");
    setValidationError(null);
  };

  const handlePickRecipientItem = (r: RecipientSummary) => {
    handleSelectRecipient({
      displayName: r.displayName,
      categoryId: r.categoryId,
      isExisting: true,
    });
  };

  const navigateExit = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const handleCancel = useCallback(() => {
    if (isFallback && !fallbackHandledRef.current) {
      fallbackHandledRef.current = true;
      clearPendingFallback();
    }
    navigateExit();
  }, [isFallback, clearPendingFallback, navigateExit]);

  useEffect(() => {
    return () => {
      if (isFallbackRef.current && !fallbackHandledRef.current) {
        clearPendingFallback();
      }
    };
  }, [clearPendingFallback]);

  const handlePromptCancel = useCallback(() => {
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
    Alert.alert(
      "Cancel transaction?",
      "Discard this unsaved transaction?",
      [
        { text: "Keep Editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: handleCancel,
        },
      ]
    );
  }, [
    amountBuf,
    counterparty,
    partyQuery,
    description,
    products,
    handleCancel,
  ]);

  const handleBack = useCallback(() => {
    setValidationError(null);
    if (isEditMode) {
      handleCancel();
      return;
    }
    if (step === "amount") {
      handlePromptCancel();
      return;
    }
    if (step === "from") {
      setStep("amount");
      return;
    }
    if (step === "to") {
      setStep("from");
      return;
    }
    setStep("to");
  }, [isEditMode, step, handleCancel, handlePromptCancel]);

  useEffect(() => {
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
  }, [hasEditingParam, isEditMode, step, handleBack, handlePromptCancel]);

  const handleChangeDirection = (nextDir: TransactionDirection) => {
    if (nextDir === direction) {
      return;
    }
    Keyboard.dismiss();
    setDirection(nextDir);
    setValidationError(null);
    setPartyQuery("");
    if (openDrawer === "account") {
      setOpenDrawer(null);
    }
    if (!isEditMode && step === "to") {
      if (nextDir === "credit" && !counterparty.trim()) {
        setStep("from");
      } else if (nextDir === "debit") {
        setStep("from");
      }
    }
  };

  const handleAmountNext = () => {
    const parsed = parseNumpadBufferToMinor(amountBuf);
    if (parsed === null || parsed <= 0) {
      setValidationError("Enter a positive amount.");
      return;
    }
    setAmountMinor(parsed);
    setValidationError(null);
    setStep("from");
  };

  const handlePartyNext = (nextStep: "to" | "details") => {
    let resolved = counterparty.trim();
    if (trimmedPartyQuery) {
      const matched = recipients.find(
        (r) => r.normalizedName === normalizedPartyQuery
      );
      if (matched) {
        resolved = matched.displayName;
        setCounterparty(matched.displayName);
        if (matched.categoryId !== null) {
          setSelectedCategoryId(matched.categoryId);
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
  };

  const handleAddProduct = () => {
    const nextId = nextProductIdRef.current++;
    setProducts((prev) => [...prev, { id: nextId, name: "", amount: "" }]);
    setAutoFocusProductId(nextId);
  };

  useEffect(() => {
    let rafId: number | null = null;
    const cancelRaf = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      isKeyboardOpenRef.current = true;
      cancelRaf();
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const shrunk = Math.max(
          0,
          baseHeightRef.current - currentHeightRef.current
        );
        setKeyboardInset(Math.max(0, e.endCoordinates.height - shrunk));
      });
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      isKeyboardOpenRef.current = false;
      cancelRaf();
      setKeyboardInset(0);
    });
    return () => {
      cancelRaf();
      showSub.remove();
      hideSub.remove();
    };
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
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 120);
  }, []);

  useEffect(() => {
    if (autoFocusProductId === null) {
      return;
    }
    const timer = setTimeout(() => {
      productNameRefs.current.get(autoFocusProductId)?.focus();
      scrollViewRef.current?.scrollToEnd({ animated: true });
      setAutoFocusProductId(null);
    }, 50);
    return () => clearTimeout(timer);
  }, [autoFocusProductId]);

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

  const handleSave = () => {
    if (isSubmittingRef.current) {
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
        amount: item.amount.trim(),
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
      if (isFallback && !fallbackHandledRef.current) {
        fallbackHandledRef.current = true;
        clearPendingFallback();
      }
      navigateExit();
    } else {
      isSubmittingRef.current = false;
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

  const renderAccountChip = (src: string, onTray: boolean) => {
    const active = src === account;
    const meta = ACCOUNT_META[src] ?? {
      badge: (src[0] || "A").toUpperCase(),
      isGpayTone: false,
    };
    return (
      <Pressable
        key={src}
        onPress={() => {
          setAccount(src);
          setValidationError(null);
        }}
        style={({ pressed }) => [
          styles.tagCard,
          {
            backgroundColor: active
              ? colors.accentSoft
              : pressed
                ? onTray
                  ? colors.bg
                  : colors.surface
                : colors.card,
            borderColor: active ? colors.accent : colors.separator,
            borderRadius: radii.md,
          },
        ]}
      >
        <View
          style={[
            styles.tagAvatar,
            {
              borderRadius: radii.sm,
              backgroundColor: active
                ? colors.accent
                : meta.isGpayTone
                  ? colors.gpayBg
                  : colors.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.tagAvatarText,
              {
                color: active
                  ? colors.onAccent
                  : meta.isGpayTone
                    ? colors.gpayText
                    : colors.text,
              },
            ]}
          >
            {meta.badge}
          </Text>
        </View>
        <Text
          style={[
            styles.tagLabel,
            { color: active ? colors.accent : colors.text },
          ]}
        >
          {src}
        </Text>
      </Pressable>
    );
  };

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

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const amountPrefix = isCredit ? `+${symbol}` : symbol;

  const renderFallbackCard = (compact: boolean) => {
    if (!isFallback || !pendingFallback) {
      return null;
    }
    return (
      <SurfaceCard attention style={styles.fallbackCard}>
        <View style={styles.fallbackTitleRow}>
          <StatusDot size={7} tone="warning" />
          <Text style={[styles.fallbackTitle, { color: colors.warning }]}>
            Shared image did not match GPay format
          </Text>
        </View>
        <Text
          style={[styles.fallbackReason, { color: colors.textSecondary }]}
        >
          {pendingFallback.rawTitle
            ? `Received title: "${pendingFallback.rawTitle}"`
            : pendingFallback.reason}
        </Text>
        {pendingFallback.imageUri ? (
          <Image
            source={{ uri: pendingFallback.imageUri }}
            style={[
              compact ? styles.fallbackImageCompact : styles.fallbackImage,
              { backgroundColor: colors.surface },
            ]}
            resizeMode="contain"
          />
        ) : null}
      </SurfaceCard>
    );
  };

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
              Loading transaction...
            </Text>
          ) : (
            <>
              <Text style={[styles.missingTitle, { color: colors.text }]}>
                Transaction not found
              </Text>
              <Text
                style={[styles.missingSub, { color: colors.textSecondary }]}
              >
                This transaction may have been deleted or the link is invalid.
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
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        currentHeightRef.current = h;
        if (!isKeyboardOpenRef.current) {
          baseHeightRef.current = h;
        }
      }}
    >
      <TopBar
        variant="back"
        onBack={handleBack}
        right={
          <View style={styles.topBarRight}>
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
                onPress={() => handleChangeDirection("debit")}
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
                onPress={() => handleChangeDirection("credit")}
                style={[
                  styles.typeBtn,
                  { borderRadius: radii.pill },
                  isCredit && { backgroundColor: colors.success },
                ]}
              >
                <Text
                  style={[
                    styles.typeBtnText,
                    {
                      color: isCredit ? colors.onAccent : colors.textSecondary,
                    },
                  ]}
                >
                  Credit
                </Text>
              </Pressable>
            </View>
            {!isEditMode ? (
              <Pressable
                onPress={handlePromptCancel}
                accessibilityRole="button"
                accessibilityLabel="Cancel transaction"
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
          {(["amount", "from", "to"] as const).map((s, idx) => {
            const currentIdx = step === "amount" ? 0 : step === "from" ? 1 : 2;
            const filled = idx <= currentIdx;
            return (
              <View
                key={s}
                style={[
                  styles.progressBar,
                  {
                    borderRadius: radii.pill,
                    backgroundColor: filled
                      ? isCredit
                        ? colors.success
                        : colors.text
                      : colors.separator,
                  },
                ]}
              />
            );
          })}
        </View>
      ) : null}

      {step === "amount" ? (
        <View
          style={[styles.stepContainer, { paddingHorizontal: spacing.screenX }]}
        >
          {renderFallbackCard(true)}

          <View style={styles.amountStepCenter}>
            <Text style={[styles.stepEyebrow, { color: colors.textTertiary }]}>
              Enter Amount
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.55}
              style={[
                styles.amountStepDisplay,
                { color: isCredit ? colors.success : colors.text },
              ]}
            >
              {amountPrefix}
              {formatNumpadBuffer(amountBuf)}
            </Text>
            {validationError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {validationError}
              </Text>
            ) : null}
          </View>

          <View style={styles.numpadBottom}>
            <View style={styles.numpadGrid}>
              {NUMPAD_KEYS.map((k) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    setValidationError(null);
                    setAmountBuf((prev) => {
                      const next = applyNumpadKey(prev, k);
                      setAmountMinor(parseNumpadBufferToMinor(next) ?? 0);
                      return next;
                    });
                  }}
                  onLongPress={
                    k === "⌫"
                      ? () => {
                        setValidationError(null);
                        setAmountBuf("");
                        setAmountMinor(0);
                      }
                      : undefined
                  }
                  style={({ pressed }) => [
                    styles.numpadKey,
                    {
                      backgroundColor: pressed
                        ? colors.borderStrong
                        : colors.card,
                      borderColor: colors.separator,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[styles.numpadKeyText, { color: colors.text }]}>
                    {k}
                  </Text>
                </Pressable>
              ))}
            </View>
            <PillButton
              label="Next"
              variant="primary"
              size="lg"
              fullWidth
              disabled={!isStepAmountValid}
              onPress={handleAmountNext}
            />
          </View>
        </View>
      ) : step === "from" || step === "to" ? (
        (() => {
          const isAccountStep =
            (step === "from" && !isCredit) || (step === "to" && isCredit);
          const nextStep: FormStep = step === "from" ? "to" : "details";
          const stepTitle = step === "from" ? "From" : "To";

          return (
            <View
              style={[
                styles.stepContainer,
                {
                  paddingHorizontal: spacing.screenX,
                  paddingBottom:
                    !isAccountStep && keyboardInset > 0
                      ? keyboardInset + 12
                      : 18,
                },
              ]}
            >
              {renderFallbackCard(true)}

              <View style={styles.stepSummaryRow}>
                <Pressable
                  onPress={() => {
                    setValidationError(null);
                    setStep("amount");
                  }}
                  style={({ pressed }) => [
                    styles.summaryChip,
                    {
                      backgroundColor: pressed ? colors.surface : colors.card,
                      borderColor: colors.separator,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.summaryChipText,
                      { color: isCredit ? colors.success : colors.text },
                    ]}
                  >
                    {formatBigAmount(amountMinor, direction, currency)}
                  </Text>
                </Pressable>
                {step === "to" ? (
                  <Pressable
                    onPress={() => {
                      setValidationError(null);
                      setStep("from");
                    }}
                    style={({ pressed }) => [
                      styles.summaryChip,
                      {
                        backgroundColor: pressed ? colors.surface : colors.card,
                        borderColor: colors.separator,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.summaryChipText,
                        { color: colors.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      From: {isCredit ? counterparty : account}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={[styles.stepHeading, { color: colors.text }]}>
                {stepTitle}
              </Text>

              {isAccountStep ? (
                frequentAccounts.length > 0 ? (
                  <View style={styles.partyStepBody}>
                    <ScrollView
                      style={styles.partyListScrollView}
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={styles.partyListScroll}
                    >
                      {otherAccounts.length > 0 ? (
                        <View style={styles.partySection}>
                          <SectionLabel tight>More</SectionLabel>
                          <View style={styles.tagGrid}>
                            {otherAccounts.map((src) =>
                              renderAccountChip(src, false)
                            )}
                          </View>
                        </View>
                      ) : null}
                    </ScrollView>

                    <View
                      style={[
                        styles.bottomPickerTray,
                        styles.frequentBottomSection,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.card,
                          marginBottom: 28,
                        },
                      ]}
                    >
                      <SectionLabel tight style={styles.trayLabel}>
                        Frequently Used
                      </SectionLabel>
                      <View style={styles.tagGrid}>
                        {frequentAccounts.map((src) =>
                          renderAccountChip(src, true)
                        )}
                      </View>
                    </View>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.tagStepScrollView}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.tagStepScroll}
                  >
                    <View
                      style={[
                        styles.bottomPickerTray,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.card,
                        },
                      ]}
                    >
                      <SectionLabel tight style={styles.trayLabel}>
                        Accounts
                      </SectionLabel>
                      <View style={styles.tagGrid}>
                        {TRANSACTION_ACCOUNTS.map((src) =>
                          renderAccountChip(src, true)
                        )}
                      </View>
                    </View>
                  </ScrollView>
                )
              ) : (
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
                      onChangeText={(text) => {
                        setPartyQuery(text);
                        setValidationError(null);
                      }}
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
                              handlePickRecipientItem(matched);
                            } else {
                              handleSelectRecipient({
                                displayName: trimmedPartyQuery,
                                categoryId: null,
                                isExisting: false,
                              });
                            }
                          }
                          : undefined
                      }
                      style={[styles.partySearchInput, { color: colors.text }]}
                    />
                    {partyQuery.length > 0 ? (
                      <Pressable
                        onPress={() => setPartyQuery("")}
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
                        <View style={styles.tagGrid}>
                          <Pressable
                            onPress={() => {
                              setCounterparty("");
                              setCategoryAutoApplied(false);
                              setRememberForRecipient(false);
                            }}
                            style={({ pressed }) => [
                              styles.tagCard,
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
                                styles.tagAvatar,
                                {
                                  borderRadius: radii.sm,
                                  backgroundColor: colors.accent,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.tagAvatarText,
                                  { color: colors.onAccent },
                                ]}
                              >
                                {monogram}
                              </Text>
                            </View>
                            <Text
                              style={[styles.tagLabel, { color: colors.accent }]}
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
                        onPress={() =>
                          handleSelectRecipient({
                            displayName: trimmedPartyQuery,
                            categoryId: null,
                            isExisting: false,
                          })
                        }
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
                          style={[
                            styles.createPartyText,
                            { color: colors.accent },
                          ]}
                          numberOfLines={1}
                        >
                          + Add "{trimmedPartyQuery}"
                        </Text>
                        <Text
                          style={[
                            styles.createPartyBadge,
                            { color: colors.accent },
                          ]}
                        >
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
                        <View style={styles.tagGrid}>
                          {otherRecipients.map((r) => {
                            const active = isRecipientSelected(r);
                            return (
                              <Pressable
                                key={r.id}
                                onPress={() => handlePickRecipientItem(r)}
                                style={({ pressed }) => [
                                  styles.tagCard,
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
                                    styles.tagAvatar,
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
                                      styles.tagAvatarText,
                                      {
                                        color: active
                                          ? colors.onAccent
                                          : colors.text,
                                      },
                                    ]}
                                  >
                                    {(r.displayName[0] || "?").toUpperCase()}
                                  </Text>
                                </View>
                                <Text
                                  style={[
                                    styles.tagLabel,
                                    {
                                      color: active
                                        ? colors.accent
                                        : colors.text,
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
                        style={[
                          styles.emptyPartyHint,
                          { color: colors.textSecondary },
                        ]}
                      >
                        No saved{" "}
                        {isCredit ? "senders" : "recipients"} yet. Type a name
                        above to add one.
                      </Text>
                    ) : null}
                  </ScrollView>

                  {!trimmedPartyQuery && frequentRecipients.length > 0 ? (
                    <View
                      style={[
                        styles.bottomPickerTray,
                        styles.frequentBottomSection,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.card,
                          marginBottom: keyboardInset > 0 ? 8 : 28,
                        },
                      ]}
                    >
                      <SectionLabel tight style={styles.trayLabel}>
                        Frequently Used
                      </SectionLabel>
                      <View style={styles.tagGrid}>
                        {frequentRecipients.map((r) => {
                          const active = isRecipientSelected(r);
                          return (
                            <Pressable
                              key={r.id}
                              onPress={() => handlePickRecipientItem(r)}
                              style={({ pressed }) => [
                                styles.tagCard,
                                {
                                  backgroundColor: active
                                    ? colors.accentSoft
                                    : pressed
                                      ? colors.bg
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
                                  styles.tagAvatar,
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
                                    styles.tagAvatarText,
                                    {
                                      color: active
                                        ? colors.onAccent
                                        : colors.text,
                                    },
                                  ]}
                                >
                                  {(r.displayName[0] || "?").toUpperCase()}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.tagLabel,
                                  {
                                    color: active
                                      ? colors.accent
                                      : colors.text,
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
              )}

              <View style={styles.stepFooter}>
                {validationError ? (
                  <Text style={[styles.errorText, { color: colors.danger }]}>
                    {validationError}
                  </Text>
                ) : null}
                <PillButton
                  label="Next"
                  variant="primary"
                  size="lg"
                  fullWidth
                  onPress={() => {
                    if (isAccountStep) {
                      Keyboard.dismiss();
                      setValidationError(null);
                      setStep(nextStep);
                    } else {
                      handlePartyNext(nextStep);
                    }
                  }}
                />
              </View>
            </View>
          );
        })()
      ) : (
        <ScrollView
          ref={scrollViewRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: spacing.screenX,
              paddingBottom: keyboardInset > 0 ? keyboardInset + 24 : 24,
            },
          ]}
        >
          {renderFallbackCard(false)}

          {/* Tappable Amount */}
          <View style={styles.amountSection}>
            <Pressable
              onPress={() => setNumpadOpen(true)}
              accessibilityLabel="Enter amount manually"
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
                style={[
                  styles.amountText,
                  { color: isCredit ? colors.success : colors.text },
                ]}
              >
                {formatBigAmount(amountMinor, direction, currency)}
              </Text>
            </Pressable>
            <Text style={[styles.amountHint, { color: colors.textTertiary }]}>
              Tap amount to edit
            </Text>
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

          {/* Detail Rows: Category, Date & Time, Note, Products */}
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
                    (validCategoryId === null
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
                    variant={validCategoryId === null ? "primary" : "card"}
                    size="sm"
                    style={
                      validCategoryId === null
                        ? undefined
                        : {
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.separator,
                        }
                    }
                    leadingDotColor={
                      validCategoryId === null ? undefined : colors.warning
                    }
                    onPress={() => {
                      setSelectedCategoryId(null);
                      setCategoryAutoApplied(false);
                      setRememberForRecipient(false);
                      setOpenDrawer(null);
                    }}
                  />
                  {categories.map((cat) => {
                    const active = validCategoryId === cat.id;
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
                          setRememberForRecipient(!matchedRecipient?.categoryId);
                          setOpenDrawer(null);
                        }}
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            {selectedCategory !== null && counterparty.trim().length > 0 ? (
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
                  Remember for {counterparty.trim()}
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
                onFocus={scrollToBottom}
                style={[
                  styles.noteInput,
                  !description.trim() && styles.notePlaceholder,
                  { color: colors.text },
                ]}
              />
            </Pressable>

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
                Products
              </Text>
              <Pressable
                onPress={handleAddProduct}
                accessibilityLabel="Add product"
                style={({ pressed }) => [
                  styles.addProductBtn,
                  {
                    backgroundColor: pressed
                      ? colors.borderStrong
                      : colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <PlusIcon size={14} color={colors.text} strokeWidth={2} />
              </Pressable>
            </View>

            {products.length > 0 ? (
              <View style={styles.productsList}>
                {products.map((item) => (
                  <ProductRowItem
                    key={item.id}
                    item={item}
                    onUpdate={handleUpdateProduct}
                    onRemove={handleRemoveProduct}
                    onFocusField={scrollToBottom}
                    registerNameRef={registerProductNameRef}
                    registerAmountRef={registerProductAmountRef}
                    onFocusAmount={focusProductAmount}
                  />
                ))}
              </View>
            ) : null}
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
            ) : (
              <PillButton
                label="Cancel Transaction"
                variant="dangerText"
                size="md"
                fullWidth
                onPress={handlePromptCancel}
                style={styles.deleteBtn}
              />
            )}
          </View>
        </ScrollView>
      )}

      {numpadOpen ? (
        <AmountNumpadModal
          visible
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cancelIconBtn: {
    width: 32,
    height: 32,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  typeToggle: {
    flexDirection: "row",
    padding: 3,
    gap: 2,
  },
  typeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  typeBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 6,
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
  fallbackImageCompact: {
    width: "100%",
    height: 96,
    borderRadius: 10,
    marginTop: 4,
  },
  missingStateWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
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
    minWidth: 140,
  },
  stepContainer: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 18,
  },
  progressRow: {
    flexDirection: "row",
    gap: 6,
    paddingTop: 4,
    paddingBottom: 4,
  },
  progressBar: {
    flex: 1,
    height: 3,
  },
  amountStepCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 16,
  },
  stepEyebrow: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  amountStepDisplay: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 48,
    letterSpacing: -1.6,
    lineHeight: 54,
    fontVariant: ["tabular-nums"],
  },
  numpadBottom: {
    gap: 14,
  },
  numpadGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  numpadKey: {
    width: "31.8%",
    height: 54,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  numpadKeyText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 21,
    fontVariant: ["tabular-nums"],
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
  tagStepScrollView: {
    flex: 1,
  },
  tagStepScroll: {
    flexGrow: 1,
    justifyContent: "flex-end",
    paddingBottom: 28,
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
  stepFooter: {
    paddingTop: 12,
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
    fontSize: 11,
    marginTop: 2,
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
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 14,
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
  noteInput: {
    flex: 1,
    height: 40,
    textAlign: "right",
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  notePlaceholder: {
    fontFamily: FONT_FAMILY.medium,
  },
  addProductBtn: {
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  productsList: {
    gap: 8,
    paddingBottom: 6,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  productInput: {
    height: 40,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 0,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    textAlignVertical: "center",
  },
  productNameInput: {
    flex: 1,
  },
  productAmountInput: {
    width: 100,
    fontVariant: ["tabular-nums"],
  },
  removeProductBtn: {
    width: 28,
    height: 28,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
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
    minHeight: 44,
    paddingVertical: 6,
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
