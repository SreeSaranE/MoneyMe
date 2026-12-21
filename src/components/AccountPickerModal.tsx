import { memo, useCallback } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AccountLogo,
  BottomSheetModal,
  CheckIcon,
  CloseIcon,
} from "@/components/ui";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface AccountPickerModalProps {
  visible: boolean;
  title?: string;
  subtitle?: string | null;
  accounts: readonly string[];
  selectedAccount: string;
  onSelect: (account: string) => void;
  onClose: () => void;
}

const AccountPickerRow = memo(function AccountPickerRow({
  account,
  selected,
  showTopDivider,
  onPress,
}: {
  account: string;
  selected: boolean;
  showTopDivider: boolean;
  onPress: (account: string) => void;
}) {
  const { colors } = useTheme();
  const handlePress = useCallback(() => {
    Keyboard.dismiss();
    onPress(account);
  }, [onPress, account]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={account}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.row,
        showTopDivider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        },
        pressed && { backgroundColor: colors.surface },
      ]}
    >
      <View style={styles.rowLeft}>
        <AccountLogo
          name={account}
          size={30}
          shape="circle"
          selected={selected}
        />
        <Text
          style={[
            styles.rowLabel,
            {
              color: colors.text,
              fontFamily: selected ? FONT_FAMILY.semiBold : FONT_FAMILY.medium,
            },
          ]}
          numberOfLines={1}
        >
          {account}
        </Text>
      </View>
      {selected ? <CheckIcon size={16} color={colors.accent} /> : null}
    </Pressable>
  );
});

export function AccountPickerModal({
  visible,
  title = "Select Account",
  subtitle = null,
  accounts,
  selectedAccount,
  onSelect,
  onClose,
}: AccountPickerModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const selectedLower = selectedAccount.trim().toLowerCase();
  const scrollMaxHeight = Math.round(windowHeight * 0.56);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      backdropAccessibilityLabel="Close account picker"
      sheetStyle={[
        styles.sheetPanel,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 22),
        },
      ]}
    >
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
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => [
            styles.sheetClose,
            {
              backgroundColor: pressed ? colors.borderStrong : colors.surface,
              borderColor: colors.separator,
              borderRadius: radii.pill,
            },
          ]}
        >
          <CloseIcon size={12} color={colors.textSecondary} />
        </Pressable>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text
            style={[styles.sheetSubtitle, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <ScrollView
        style={{ maxHeight: scrollMaxHeight }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.listCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.separator,
              borderRadius: radii.md,
            },
          ]}
        >
          {accounts.map((acc, idx) => (
            <AccountPickerRow
              key={acc}
              account={acc}
              selected={acc.trim().toLowerCase() === selectedLower}
              showTopDivider={idx > 0}
              onPress={onSelect}
            />
          ))}
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetPanel: {
    paddingTop: 10,
    paddingHorizontal: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetTop: {
    position: "relative",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 38,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    marginBottom: 10,
  },
  sheetClose: {
    position: "absolute",
    right: 0,
    top: 2,
    width: 30,
    height: 30,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    marginTop: 2,
    textAlign: "center",
  },
  sheetSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
    textAlign: "center",
  },
  scrollContent: {
    paddingBottom: 6,
  },
  listCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: 14.5,
    lineHeight: 20,
    flexShrink: 1,
  },
});
