import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { router, type Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AccountsIcon,
  DashboardIcon,
  PlusIcon,
  SettingsIcon,
  SummaryIcon,
} from "@/components/ui/Icons";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";

type BottomNavProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type TabRouteName = "index" | "accounts" | "summary" | "settings";

export const FLOATING_NAV_HEIGHT = 60;

export function getFloatingNavBottomPadding(insetBottom: number): number {
  return Math.max(insetBottom, 12) + FLOATING_NAV_HEIGHT + 28;
}

const TOTAL_SLOTS = 4;

const TAB_SLOT_INDEX: Record<TabRouteName, number> = {
  index: 0,
  accounts: 1,
  summary: 2,
  settings: 3,
};

function isTabRouteName(name: string | undefined): name is TabRouteName {
  return (
    name === "index" ||
    name === "accounts" ||
    name === "summary" ||
    name === "settings"
  );
}

function renderTabIcon(routeName: TabRouteName, color: string) {
  switch (routeName) {
    case "index":
      return <DashboardIcon size={20} color={color} />;
    case "accounts":
      return <AccountsIcon size={20} color={color} />;
    case "summary":
      return <SummaryIcon size={20} color={color} />;
    case "settings":
      return <SettingsIcon size={20} color={color} />;
  }
}

const NavTabItem = memo(function NavTabItem({
  routeName,
  label,
  active,
  reduceMotion,
  onPress,
}: {
  routeName: TabRouteName;
  label: string;
  active: boolean;
  reduceMotion: boolean;
  onPress: (routeName: TabRouteName) => void;
}) {
  const { colors, radii } = useTheme();
  const activeProgress = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      activeProgress.setValue(active ? 1 : 0);
      return;
    }

    activeProgress.stopAnimation();

    if (reduceMotion) {
      activeProgress.setValue(active ? 1 : 0);
      return;
    }

    const anim = Animated.spring(activeProgress, {
      toValue: active ? 1 : 0,
      damping: 18,
      stiffness: 260,
      mass: 0.7,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [active, reduceMotion, activeProgress]);

  useEffect(() => {
    return () => {
      activeProgress.stopAnimation();
      pressScale.stopAnimation();
    };
  }, [activeProgress, pressScale]);

  const animatePress = useCallback(
    (toValue: number) => {
      if (reduceMotion) {
        return;
      }
      pressScale.stopAnimation();
      Animated.spring(pressScale, {
        toValue,
        damping: 18,
        stiffness: 320,
        mass: 0.6,
        useNativeDriver: true,
      }).start();
    },
    [pressScale, reduceMotion]
  );

  const iconColor = active ? colors.text : colors.textTertiary;
  const activeScale = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const activeLift = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1],
  });

  return (
    <Pressable
      onPress={() => onPress(routeName)}
      onPressIn={() => animatePress(0.9)}
      onPressOut={() => animatePress(1)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={[styles.tab, { borderRadius: radii.pill }]}
    >
      <Animated.View
        style={{
          transform: [
            { scale: Animated.multiply(activeScale, pressScale) },
            { translateY: activeLift },
          ],
        }}
      >
        {renderTabIcon(routeName, iconColor)}
      </Animated.View>
    </Pressable>
  );
});

export function BottomNav({ state, emitter, navigateToTab }: BottomNavProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark, radii, spacing } = useTheme();
  const reduceMotion = useReduceMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const indicatorX = useRef(new Animated.Value(0)).current;
  const prevTrackWidthRef = useRef(0);
  const hasPositionedIndicatorRef = useRef(false);

  const addPressScale = useRef(new Animated.Value(1)).current;

  const activeRouteName = state.routes[state.index]?.name;
  const activeSlotIndex = isTabRouteName(activeRouteName)
    ? TAB_SLOT_INDEX[activeRouteName]
    : -1;

  const slotWidth = trackWidth > 0 ? trackWidth / TOTAL_SLOTS : 0;
  const indicatorWidth = slotWidth > 0 ? Math.max(slotWidth - 6, 44) : 0;

  useEffect(() => {
    if (trackWidth <= 0 || activeSlotIndex < 0) {
      return;
    }

    const targetX = (activeSlotIndex + 0.5) * slotWidth - indicatorWidth / 2;
    const isInitialOrResize =
      !hasPositionedIndicatorRef.current ||
      prevTrackWidthRef.current !== trackWidth;

    prevTrackWidthRef.current = trackWidth;
    hasPositionedIndicatorRef.current = true;

    indicatorX.stopAnimation();

    if (isInitialOrResize || reduceMotion) {
      indicatorX.setValue(targetX);
      return;
    }

    const anim = Animated.spring(indicatorX, {
      toValue: targetX,
      damping: 20,
      stiffness: 250,
      mass: 0.85,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [
    activeSlotIndex,
    indicatorWidth,
    indicatorX,
    reduceMotion,
    slotWidth,
    trackWidth,
  ]);

  useEffect(() => {
    return () => {
      indicatorX.stopAnimation();
      addPressScale.stopAnimation();
    };
  }, [indicatorX, addPressScale]);

  const handleTrackLayout = useCallback((e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    setTrackWidth((prev) =>
      Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth
    );
  }, []);

  const animateAddPress = useCallback(
    (toValue: number) => {
      if (reduceMotion) {
        return;
      }
      addPressScale.stopAnimation();
      Animated.spring(addPressScale, {
        toValue,
        damping: 18,
        stiffness: 320,
        mass: 0.6,
        useNativeDriver: true,
      }).start();
    },
    [addPressScale, reduceMotion]
  );

  const handleTabPress = useCallback(
    (routeName: TabRouteName) => {
      const targetRoute = state.routes.find((r) => r.name === routeName);
      if (!targetRoute) {
        return;
      }

      const event = emitter.emit({
        type: "tabPress",
        target: targetRoute.key,
        canPreventDefault: true,
      });

      if (activeRouteName !== routeName && !event.defaultPrevented) {
        navigateToTab(targetRoute.key);
      }
    },
    [state.routes, emitter, activeRouteName, navigateToTab]
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerWrapper,
        {
          paddingHorizontal: spacing.screenX,
          paddingBottom: Math.max(insets.bottom, 12) + 4,
        },
      ]}
    >
      <View pointerEvents="box-none" style={styles.row}>
        <View
          style={[
            styles.pill,
            isDark ? styles.pillShadowDark : styles.pillShadowLight,
            {
              backgroundColor: colors.card,
              borderColor: isDark ? colors.borderStrong : colors.separator,
              borderRadius: radii.pill,
            },
          ]}
        >
          <View style={styles.track} onLayout={handleTrackLayout}>
            {trackWidth > 0 && activeSlotIndex >= 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activePill,
                  {
                    width: indicatorWidth,
                    borderRadius: radii.pill,
                    backgroundColor: isDark
                      ? "rgba(255, 255, 255, 0.11)"
                      : colors.surface,
                    transform: [{ translateX: indicatorX }],
                  },
                ]}
              />
            ) : null}

            <NavTabItem
              routeName="index"
              label="Dashboard"
              active={activeRouteName === "index"}
              reduceMotion={reduceMotion}
              onPress={handleTabPress}
            />
            <NavTabItem
              routeName="accounts"
              label="Accounts"
              active={activeRouteName === "accounts"}
              reduceMotion={reduceMotion}
              onPress={handleTabPress}
            />
            <NavTabItem
              routeName="summary"
              label="Summary"
              active={activeRouteName === "summary"}
              reduceMotion={reduceMotion}
              onPress={handleTabPress}
            />
            <NavTabItem
              routeName="settings"
              label="Settings"
              active={activeRouteName === "settings"}
              reduceMotion={reduceMotion}
              onPress={handleTabPress}
            />
          </View>
        </View>

        <Pressable
          onPress={() => router.navigate("/transaction-form")}
          onPressIn={() => animateAddPress(0.9)}
          onPressOut={() => animateAddPress(1)}
          accessibilityRole="button"
          accessibilityLabel="Add Transaction"
        >
          <Animated.View
            style={[
              styles.fabButton,
              isDark ? styles.pillShadowDark : styles.pillShadowLight,
              {
                backgroundColor: colors.text,
                borderRadius: radii.pill,
                transform: [{ scale: addPressScale }],
              },
            ]}
          >
            <PlusIcon size={22} color={colors.bg} strokeWidth={2.2} />
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  row: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  pill: {
    flex: 1,
    height: FLOATING_NAV_HEIGHT,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  pillShadowLight: {
    shadowColor: "#111113",
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  pillShadowDark: {
    shadowColor: "#000000",
    shadowOpacity: 0.42,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  track: {
    flex: 1,
    height: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  activePill: {
    position: "absolute",
    left: 0,
    height: 46,
    borderCurve: "continuous",
  },
  tab: {
    flex: 1,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  fabButton: {
    width: FLOATING_NAV_HEIGHT,
    height: FLOATING_NAV_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
});
