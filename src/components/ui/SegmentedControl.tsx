import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/theme";

import { StatusDot, type StatusDotTone } from "./StatusDot";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  dotTone?: StatusDotTone;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  inverted?: boolean;
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  inverted = false,
  scrollable = false,
  style,
}: SegmentedControlProps<T>) {
  const { colors, isDark, radii } = useTheme();

  const trackBg = inverted
    ? isDark
      ? colors.bg
      : colors.card
    : colors.surface;
  const activeBg = isDark
    ? colors.pill
    : inverted
      ? colors.surface
      : colors.card;

  const buttons = options.map((opt) => {
    const active = opt.value === value;
    return (
      <Pressable
        key={opt.value}
        onPress={() => onChange(opt.value)}
        style={[
          styles.button,
          !scrollable && styles.buttonFlex,
          {
            borderRadius: radii.md - 1,
            backgroundColor: active ? activeBg : "transparent",
            borderWidth: active && isDark ? 1 : 0,
            borderColor: active && isDark ? colors.separator : "transparent",
          },
        ]}
      >
        {opt.dotTone ? <StatusDot size={6} tone={opt.dotTone} /> : null}
        <Text
          style={[
            styles.label,
            {
              color: active ? colors.text : colors.textSecondary,
              fontWeight: active ? "600" : "500",
            },
          ]}
          numberOfLines={1}
        >
          {opt.label}
        </Text>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <View
        style={[
          styles.track,
          {
            backgroundColor: trackBg,
            borderRadius: radii.lg,
          },
          style,
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {buttons}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: trackBg,
          borderRadius: radii.lg,
        },
        style,
      ]}
    >
      {buttons}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    padding: 3,
    gap: 2,
  },
  scrollContent: {
    flexDirection: "row",
    gap: 2,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  buttonFlex: {
    flex: 1,
  },
  label: {
    fontSize: 12,
  },
});
