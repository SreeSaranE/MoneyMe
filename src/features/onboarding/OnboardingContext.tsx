import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  ALL_ACCOUNT_PRESETS,
  addCustomAccount,
  sanitizeAccountList,
  toggleAccountSelection,
} from "./accountsCatalog";
import { sanitizeUserName } from "./userName";

const PRESET_LABELS_LOWER = new Set(
  ALL_ACCOUNT_PRESETS.map((preset) => preset.label.toLowerCase())
);

interface OnboardingContextValue {
  selectedAccounts: string[];
  customAccounts: string[];
  userName: string;
  setUserName: (name: string) => void;
  toggleAccount: (label: string) => void;
  addCustom: (rawInput: string) => { addedLabel: string | null; error: string | null };
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({
  initialAccounts,
  initialUserName = "",
  children,
}: {
  initialAccounts: readonly string[];
  initialUserName?: string;
  children: ReactNode;
}) {
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>(() =>
    sanitizeAccountList(initialAccounts)
  );
  const [userName, setUserName] = useState<string>(() =>
    sanitizeUserName(initialUserName)
  );

  const toggleAccount = useCallback((label: string) => {
    setSelectedAccounts((prev) => toggleAccountSelection(prev, label));
  }, []);

  const addCustom = useCallback(
    (rawInput: string) => {
      const res = addCustomAccount(selectedAccounts, rawInput);
      if (res.addedLabel !== null) {
        setSelectedAccounts(res.selected);
      }
      return { addedLabel: res.addedLabel, error: res.error };
    },
    [selectedAccounts]
  );

  const customAccounts = useMemo(
    () =>
      selectedAccounts.filter(
        (label) => !PRESET_LABELS_LOWER.has(label.toLowerCase())
      ),
    [selectedAccounts]
  );

  const value = useMemo<OnboardingContextValue>(
    () => ({
      selectedAccounts,
      customAccounts,
      userName,
      setUserName,
      toggleAccount,
      addCustom,
    }),
    [selectedAccounts, customAccounts, userName, toggleAccount, addCustom]
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error("useOnboarding must be used inside OnboardingProvider");
  }
  return ctx;
}
