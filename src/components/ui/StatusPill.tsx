import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

import { StatusDot } from "./StatusDot";

export type StatusPillTone = "warning" | "success" | "accent" | "danger";

export interface StatusPillProps {
  label: string;
  tone?: StatusPillTone;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function StatusPill({
  label,
  tone = "warning",
  onPress,
  style,
}: StatusPillProps) {
  const { colors, radii } = useTheme();

  const softMap: Record<StatusPillTone, string> = {
    warning: colors.warningSoft,
    success: colors.successSoft,
    accent: colors.accentSoft,
    danger: colors.dangerSoft,
  };

  const fgMap: Record<StatusPillTone, string> = {
    warning: colors.warning,
    success: colors.success,
    accent: colors.accent,
    danger: colors.danger,
  };

  const content = (
    <>
      <StatusDot size={7} tone={tone} />
      <Text style={[styles.label, { color: fgMap[tone] }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: softMap[tone],
            borderRadius: radii.pill,
            opacity: pressed ? 0.85 : 1,
          },
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: softMap[tone],
          borderRadius: radii.pill,
        },
        style,
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
  },
});
