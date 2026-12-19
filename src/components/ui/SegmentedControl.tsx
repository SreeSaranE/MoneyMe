import { useCallback, useEffect, useRef, type ComponentRef } from "react";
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

import {
  createSegmentedScrollController,
  type InitialScrollPosition,
} from "./segmentedControlScroll";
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
  initialScrollPosition?: InitialScrollPosition;
  scrollResetKey?: number;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  scrollable = false,
  initialScrollPosition = "start",
  scrollResetKey,
  style,
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const controllerRef = useRef(
    createSegmentedScrollController({ initialScrollPosition, scrollable })
  );
  const rafRef = useRef<number | null>(null);
  const prevScrollResetKeyRef = useRef(scrollResetKey);

  const cancelPendingScroll = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const scheduleScrollToEnd = useCallback(() => {
    cancelPendingScroll();
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const offset = controllerRef.current.getPendingEndScrollOffset();
      if (offset !== null) {
        scrollRef.current?.scrollTo({ x: offset, y: 0, animated: false });
      }
    });
  }, [cancelPendingScroll]);

  useEffect(() => {
    return () => {
      cancelPendingScroll();
    };
  }, [cancelPendingScroll]);

  useEffect(() => {
    const offset = controllerRef.current.onConfigChange({
      initialScrollPosition,
      scrollable,
    });
    if (!scrollable) {
      cancelPendingScroll();
    } else if (offset !== null) {
      scheduleScrollToEnd();
    }
  }, [cancelPendingScroll, initialScrollPosition, scheduleScrollToEnd, scrollable]);

  useEffect(() => {
    if (
      scrollResetKey !== undefined &&
      scrollResetKey !== prevScrollResetKeyRef.current
    ) {
      prevScrollResetKeyRef.current = scrollResetKey;
      const offset = controllerRef.current.requestScrollToEnd();
      if (offset !== null) {
        scheduleScrollToEnd();
      }
    }
  }, [scheduleScrollToEnd, scrollResetKey]);

  const isCompact = !scrollable && options.length >= 4;

  const buttons = options.map((opt) => {
    const active = opt.value === value;
    return (
      <Pressable
        key={opt.value}
        onPress={() => {
          cancelPendingScroll();
          controllerRef.current.onUserInteract();
          onChange(opt.value);
        }}
        accessibilityRole="tab"
        accessibilityLabel={opt.label}
        accessibilityState={{ selected: active }}
        style={[
          styles.button,
          isCompact && styles.buttonCompact,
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
          adjustsFontSizeToFit={isCompact}
          minimumFontScale={0.85}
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
          onLayout={(e) => {
            if (
              controllerRef.current.onContainerLayout(
                e.nativeEvent.layout.width
              ) !== null
            ) {
              scheduleScrollToEnd();
            }
          }}
          onContentSizeChange={(contentWidth) => {
            if (
              controllerRef.current.onContentSizeChange(contentWidth) !== null
            ) {
              scheduleScrollToEnd();
            }
          }}
          onScrollBeginDrag={() => {
            cancelPendingScroll();
            controllerRef.current.onUserInteract();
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
  buttonCompact: {
    paddingHorizontal: 6,
  },
  buttonFlex: {
    flex: 1,
  },
  activeShadow: {
    boxShadow: "0px 1px 2.5px rgba(0, 0, 0, 0.05)",
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
  },
});
