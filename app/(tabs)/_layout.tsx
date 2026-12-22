import { useCallback, useMemo, useState, type ComponentProps } from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  TABS_TOP_BAR_MIN_HEIGHT,
  TabsHeaderHeightContext,
  TabsTopBar,
} from "@/components/TabsTopBar";
import { useTheme } from "@/theme";

type RawTabScreenOptions = ComponentProps<typeof Tabs>["screenOptions"];
type TabScreenOptions = Exclude<
  RawTabScreenOptions,
  ((...args: never[]) => unknown) | undefined
>;
type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>["tabBar"]>;

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = useState<
    number | null
  >(null);

  const handleHeaderHeightChange = useCallback((height: number) => {
    setMeasuredHeaderHeight((prev) =>
      prev !== null && Math.abs(prev - height) < 0.5 ? prev : height
    );
  }, []);

  const headerHeight =
    measuredHeaderHeight ?? insets.top + TABS_TOP_BAR_MIN_HEIGHT;

  const screenOptions = useMemo<TabScreenOptions>(
    () => ({
      headerShown: false,
      lazy: false,
      sceneStyle: { backgroundColor: colors.canvas },
      animation: "none",
    }),
    [colors.canvas]
  );

  const renderTabBar = useCallback<TabBarRenderer>(
    () => <TabsTopBar onHeightChange={handleHeaderHeightChange} />,
    [handleHeaderHeightChange]
  );

  return (
    <TabsHeaderHeightContext.Provider value={headerHeight}>
      <Tabs
        detachInactiveScreens={false}
        screenOptions={screenOptions}
        tabBar={renderTabBar}
      >
        <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
      </Tabs>
    </TabsHeaderHeightContext.Provider>
  );
}
