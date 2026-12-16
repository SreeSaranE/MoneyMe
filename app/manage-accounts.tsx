import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountSelectorGrid } from "@/components/AccountSelectorGrid";
import { KeyboardAwareView, PillButton, TopBar } from "@/components/ui";
import {
  addCustomAccount,
  sanitizeAccountList,
  toggleAccountSelection,
} from "@/features/onboarding/accountsCatalog";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

export default function ManageAccountsScreen() {
  const { colors, spacing, typography } = useTheme();
  const initialized = useTransactionStore((s) => s.initialized);
  const accounts = useTransactionStore((s) => s.accounts);
  const updateAccounts = useTransactionStore((s) => s.updateAccounts);

  const initialAccounts = useMemo(
    () => sanitizeAccountList(accounts),
    [accounts]
  );

  const [draftAccounts, setDraftAccounts] = useState<string[]>(
    () => initialAccounts
  );
  const draftAccountsRef = useRef(draftAccounts);
  draftAccountsRef.current = draftAccounts;
  const hasUserEditedRef = useRef(false);
  const syncedAfterInitRef = useRef(initialized);

  useEffect(() => {
    if (initialized && !syncedAfterInitRef.current) {
      syncedAfterInitRef.current = true;
      if (!hasUserEditedRef.current) {
        draftAccountsRef.current = initialAccounts;
        setDraftAccounts(initialAccounts);
      }
    }
  }, [initialized, initialAccounts]);

  const hasChanges = useMemo(() => {
    if (draftAccounts.length !== initialAccounts.length) {
      return true;
    }
    return draftAccounts.some((item, idx) => item !== initialAccounts[idx]);
  }, [draftAccounts, initialAccounts]);

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/accounts");
    }
  }, []);

  const handleToggleAccount = useCallback((label: string) => {
    hasUserEditedRef.current = true;
    setDraftAccounts((prev) => {
      const next = toggleAccountSelection(prev, label);
      draftAccountsRef.current = next;
      return next;
    });
  }, []);

  const handleAddCustom = useCallback((rawInput: string) => {
    const res = addCustomAccount(draftAccountsRef.current, rawInput);
    if (res.addedLabel !== null) {
      hasUserEditedRef.current = true;
      draftAccountsRef.current = res.selected;
      setDraftAccounts(res.selected);
    }
    return { addedLabel: res.addedLabel, error: res.error };
  }, []);

  const handleSave = useCallback(() => {
    Keyboard.dismiss();
    if (updateAccounts(draftAccountsRef.current)) {
      handleBack();
    }
  }, [handleBack, updateAccounts]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant="back"
        onBack={handleBack}
        right={
          <Text style={[styles.countLabel, { color: colors.textTertiary }]}>
            {draftAccounts.length} selected
          </Text>
        }
      />

      <KeyboardAwareView style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: spacing.screenX,
              paddingBottom: spacing.xl,
            },
          ]}
        >
          <Text
            style={[
              typography.heroTitle,
              styles.heroTitle,
              { color: colors.text },
            ]}
          >
            Manage Accounts
          </Text>
          <Text
            style={[
              typography.body,
              styles.subtitle,
              { color: colors.textSecondary },
            ]}
          >
            Choose the payment apps and banks you use. Past transactions from
            removed accounts are kept.
          </Text>

          <AccountSelectorGrid
            selectedAccounts={draftAccounts}
            onToggleAccount={handleToggleAccount}
            onAddCustom={handleAddCustom}
          />
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.bg,
              borderTopColor: colors.separator,
              paddingHorizontal: spacing.screenX,
            },
          ]}
        >
          {draftAccounts.length === 0 ? (
            <Text
              style={[styles.hintText, { color: colors.danger }]}
              accessibilityLiveRegion="polite"
            >
              Select at least one account
            </Text>
          ) : null}
          <PillButton
            label="Save Changes"
            variant="primary"
            size="lg"
            fullWidth
            disabled={draftAccounts.length === 0 || !hasChanges}
            onPress={handleSave}
          />
        </View>
      </KeyboardAwareView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  countLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
  },
  content: {
    paddingTop: 4,
  },
  heroTitle: {
    marginBottom: 6,
  },
  subtitle: {
    marginBottom: 16,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 8,
  },
  hintText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    textAlign: "center",
  },
});
