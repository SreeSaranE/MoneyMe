import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountSelectorGrid } from "@/components/AccountSelectorGrid";
import { ArrowLeftIcon, KeyboardAwareView } from "@/components/ui";
import {
  addCustomAccount,
  sanitizeAccountList,
  toggleAccountSelection,
} from "@/features/onboarding/accountsCatalog";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

export default function ManageAccountsScreen() {
  const { colors, isDark, radii } = useTheme();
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

  const saveDisabled = draftAccounts.length === 0 || !hasChanges;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.safeArea, { backgroundColor: colors.canvas }]}
    >
      {/* Centered Header Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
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

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Manage accounts
          </Text>
        </View>

        <View style={styles.topBarRight}>
          <View
            accessible
            accessibilityLabel={`${draftAccounts.length} selected`}
            style={[
              styles.countPill,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text
              style={[styles.countPillText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {`${draftAccounts.length}`}
            </Text>
          </View>
        </View>
      </View>

      <KeyboardAwareView style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Choose the payment apps and banks you use. Past transactions from
            removed accounts are kept.
          </Text>

          <AccountSelectorGrid
            variant="cards"
            selectedAccounts={draftAccounts}
            onToggleAccount={handleToggleAccount}
            onAddCustom={handleAddCustom}
          />
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.canvas,
              borderTopColor: colors.cardBorderSoft,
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
          <Pressable
            onPress={handleSave}
            disabled={saveDisabled}
            accessibilityRole="button"
            accessibilityLabel="Save Changes"
            accessibilityState={{ disabled: saveDisabled }}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: colors.inkIsland,
                borderColor: colors.inkIslandBorder,
                borderWidth: isDark ? 1 : 0,
                borderRadius: radii.pill,
                opacity: saveDisabled ? 0.4 : pressed ? 0.82 : 1,
              },
            ]}
          >
            <Text
              style={[styles.saveBtnText, { color: colors.inkIslandText }]}
            >
              Save Changes
            </Text>
          </Pressable>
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
  topBarRight: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  countPill: {
    minWidth: 30,
    height: 26,
    paddingHorizontal: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  countPillText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 24,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
  },
  hintText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    textAlign: "center",
  },
  saveBtn: {
    height: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
});
