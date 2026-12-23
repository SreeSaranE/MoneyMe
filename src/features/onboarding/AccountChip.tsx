import { memo } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { AccountLogo } from "@/components/ui";
import { FONT_FAMILY, useTheme } from "@/theme";

interface AccountChipProps {
  label: string;
  selected: boolean;
  onPress: (label: string) => void;
}

export const AccountChip = memo(function AccountChip({
  label,
  selected,
  onPress,
}: AccountChipProps) {
  const { colors, radii } = useTheme();
  const fg = selected ? colors.inkIslandText : colors.text;

  return (
    <Pressable
      onPress={() => onPress(label)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.inkIsland : colors.surface,
          borderRadius: radii.pill,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <AccountLogo name={label} size={24} shape="circle" selected={selected} />
      <Text style={[styles.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    height: 44,
    maxWidth: "100%",
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    flexShrink: 1,
  },
});
