import { useEffect, useRef, type ComponentRef } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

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
  scrollable?: boolean;
  initialScrollPosition?: "start" | "end";
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  scrollable = false,
  initialScrollPosition = "start",
  style,
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const didInitialScrollRef = useRef(false);

  useEffect(() => {
    if (!scrollable) {
      didInitialScrollRef.current = false;
    }
  }, [scrollable]);

  const buttons = options.map((opt) => {
    const active = opt.value === value;
    return (
      <Pressable
        key={opt.value}
        onPress={() => onChange(opt.value)}
        accessibilityRole="tab"
        accessibilityLabel={opt.label}
        accessibilityState={{ selected: active }}
        style={[
          styles.button,
          !scrollable && styles.buttonFlex,
          {
            borderRadius: 8,
            borderCurve: "continuous",
            backgroundColor: active ? colors.card : "transparent",
            borderColor: active && isDark ? colors.separator : "transparent",
          },
          active && !isDark && styles.activeShadow,
        ]}
      >
        {opt.dotTone ? <StatusDot size={6} tone={opt.dotTone} /> : null}
        <Text
          style={[
            styles.label,
            {
              color: active ? colors.text : colors.textSecondary,
              fontFamily: active ? FONT_FAMILY.semiBold : FONT_FAMILY.medium,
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
            backgroundColor: colors.surface,
            borderRadius: 10,
            borderCurve: "continuous",
          },
          style,
        ]}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          onContentSizeChange={() => {
            if (initialScrollPosition === "end" && !didInitialScrollRef.current) {
              didInitialScrollRef.current = true;
              scrollRef.current?.scrollToEnd({ animated: false });
            }
          }}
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
          backgroundColor: colors.surface,
          borderRadius: 10,
          borderCurve: "continuous",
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
    minHeight: 36,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  buttonFlex: {
    flex: 1,
  },
  activeShadow: {
    shadowColor: "#000000",
    shadowOpacity: 0.05,
    shadowRadius: 2.5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
  },
});
