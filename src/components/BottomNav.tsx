import { memo, useCallback, useEffect, useRef, type ComponentProps } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { router, type Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  DashboardIcon,
  PlusIcon,
  SettingsIcon,
  SummaryIcon,
  TransactionsIcon,
} from "@/components/ui/Icons";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";

type BottomNavProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type TabRouteName = "index" | "transactions" | "summary" | "settings";

const DOT_TRANSITION_DURATION_MS = 160;

function renderTabIcon(routeName: TabRouteName, color: string) {
  switch (routeName) {
    case "index":
      return <DashboardIcon size={20} color={color} />;
    case "transactions":
      return <TransactionsIcon size={20} color={color} />;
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
  const dotProgress = useRef(new Animated.Value(active ? 1 : 0)).current;
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      dotProgress.setValue(active ? 1 : 0);
      return;
    }

    dotProgress.stopAnimation();

    if (reduceMotion) {
      dotProgress.setValue(active ? 1 : 0);
      return;
    }

    const anim = Animated.timing(dotProgress, {
      toValue: active ? 1 : 0,
      duration: DOT_TRANSITION_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [active, reduceMotion, dotProgress]);

  useEffect(() => {
    return () => {
      dotProgress.stopAnimation();
    };
  }, [dotProgress]);

  const iconColor = active ? colors.text : colors.textTertiary;
  const dotScale = dotProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  return (
    <Pressable
      onPress={() => onPress(routeName)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.tab,
        {
          borderRadius: radii.md,
          backgroundColor: pressed ? colors.surface : "transparent",
        },
      ]}
    >
      {renderTabIcon(routeName, iconColor)}
      <Animated.View
        style={[
          styles.dot,
          {
            backgroundColor: colors.text,
            borderRadius: radii.pill,
            opacity: dotProgress,
            transform: [{ scale: dotScale }],
          },
        ]}
      />
    </Pressable>
  );
});

export function BottomNav({ state, emitter, navigateToTab }: BottomNavProps) {
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = useTheme();
  const reduceMotion = useReduceMotion();

  const activeRouteName = state.routes[state.index]?.name;
  const extraBottom = Math.max(insets.bottom - 10, 0);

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
      style={[
        styles.container,
        {
          backgroundColor: colors.navGlass,
          borderTopColor: colors.separator,
          paddingHorizontal: spacing.screenX,
          paddingBottom: Math.max(insets.bottom, 10),
          minHeight: 66 + extraBottom,
        },
      ]}
    >
      <NavTabItem
        routeName="index"
        label="Dashboard"
        active={activeRouteName === "index"}
        reduceMotion={reduceMotion}
        onPress={handleTabPress}
      />
      <NavTabItem
        routeName="transactions"
        label="Transactions"
        active={activeRouteName === "transactions"}
        reduceMotion={reduceMotion}
        onPress={handleTabPress}
      />

      <View style={styles.addSlot}>
        <Pressable
          onPress={() => router.navigate("/transaction-form")}
          accessibilityRole="button"
          accessibilityLabel="Add Transaction"
          style={({ pressed }) => [
            styles.addButton,
            styles.addButtonShadow,
            {
              backgroundColor: colors.text,
              borderRadius: radii.pill,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <PlusIcon size={19} color={colors.bg} />
        </Pressable>
      </View>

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
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  tab: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  dot: {
    width: 4,
    height: 4,
  },
  addSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  addButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonShadow: {
    shadowColor: "#111113",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});
