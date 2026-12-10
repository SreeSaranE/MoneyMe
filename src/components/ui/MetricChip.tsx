import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

import { StatusDot, type StatusDotTone } from "./StatusDot";

export interface MetricChipProps {
  value: string | number;
  label: string;
  valueColor?: string;
  tone?: "default" | "warning";
  labelFirst?: boolean;
  dotTone?: StatusDotTone;
  dotColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function MetricChip({
  value,
  label,
  valueColor,
  tone = "default",
  labelFirst = false,
  dotTone,
  dotColor,
  style,
}: MetricChipProps) {
  const { colors, radii } = useTheme();
  const isWarning = tone === "warning";

  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: isWarning ? colors.warningSoft : colors.surface,
          borderRadius: radii.pill,
        },
        style,
      ]}
    >
      {dotTone || dotColor ? (
        <StatusDot size={7} tone={dotTone} color={dotColor} />
      ) : null}
      <Text
        style={[
          styles.text,
          { color: isWarning ? colors.warning : colors.textSecondary },
        ]}
      >
        {labelFirst ? (
          <>
            {label}{" "}
            <Text
              style={[
                styles.value,
                {
                  color:
                    valueColor ?? (isWarning ? colors.warning : colors.text),
                },
              ]}
            >
              {value}
            </Text>
          </>
        ) : (
          <>
            <Text
              style={[
                styles.value,
                {
                  color:
                    valueColor ?? (isWarning ? colors.warning : colors.text),
                },
              ]}
            >
              {value}
            </Text>{" "}
            {label}
          </>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  text: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
  },
  value: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
