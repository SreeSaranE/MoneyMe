import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, type Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  DashboardIcon,
  PlusIcon,
  SettingsIcon,
  SummaryIcon,
  TransactionsIcon,
} from "@/components/ui/Icons";
import { useTheme } from "@/theme";

type BottomNavProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type TabRouteName = "index" | "transactions" | "summary" | "settings";

export function BottomNav({ state, emitter, navigateToTab }: BottomNavProps) {
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = useTheme();

  const activeRouteName = state.routes[state.index]?.name;
  const extraBottom = Math.max(insets.bottom - 10, 0);

  const handleTabPress = (routeName: TabRouteName) => {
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
  };

  const renderTab = (
    routeName: TabRouteName,
    label: string,
    renderIcon: (color: string) => React.ReactNode
  ) => {
    const active = activeRouteName === routeName;
    const iconColor = active ? colors.text : colors.textTertiary;

    return (
      <Pressable
        key={routeName}
        onPress={() => handleTabPress(routeName)}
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
        {renderIcon(iconColor)}
        <View
          style={[
            styles.dot,
            {
              backgroundColor: colors.text,
              borderRadius: radii.pill,
              opacity: active ? 1 : 0,
            },
          ]}
        />
      </Pressable>
    );
  };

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
      {renderTab("index", "Dashboard", (color) => (
        <DashboardIcon size={20} color={color} />
      ))}
      {renderTab("transactions", "Transactions", (color) => (
        <TransactionsIcon size={20} color={color} />
      ))}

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

      {renderTab("summary", "Summary", (color) => (
        <SummaryIcon size={20} color={color} />
      ))}
      {renderTab("settings", "Settings", (color) => (
        <SettingsIcon size={20} color={color} />
      ))}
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
