import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";
import { getAccountMeta } from "./accountsCatalog";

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
  const meta = getAccountMeta(label);
  const fg = selected ? colors.bg : colors.text;

  return (
    <Pressable
      onPress={() => onPress(label)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.text : colors.surface,
          borderRadius: radii.pill,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.badge,
          {
            borderRadius: radii.pill,
            backgroundColor: selected
              ? colors.bg
              : meta.isGpayTone
                ? colors.gpayBg
                : colors.card,
          },
        ]}
      >
        <Text
          style={[
            styles.badgeText,
            {
              color: selected
                ? colors.text
                : meta.isGpayTone
                  ? colors.gpayText
                  : colors.text,
            },
          ]}
        >
          {meta.badge}
        </Text>
      </View>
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
  badge: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 10.5,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    flexShrink: 1,
  },
});
