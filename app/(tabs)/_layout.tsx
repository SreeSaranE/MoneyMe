import { useCallback, useMemo, useState, type ComponentProps } from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomNav } from "@/components/BottomNav";
import {
  TABS_TOP_BAR_MIN_HEIGHT,
  TabsHeaderHeightContext,
  TabsTopBar,
} from "@/components/TabsTopBar";
import {
  TAB_SHIFT_DISTANCE_PX,
  TAB_TRANSITION_DURATION_MS,
  TAB_TRANSITION_EASING,
} from "@/components/tabTransition";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";

type RawTabScreenOptions = ComponentProps<typeof Tabs>["screenOptions"];
type TabScreenOptions = Exclude<
  RawTabScreenOptions,
  ((...args: never[]) => unknown) | undefined
>;
type TabTransitionSpec = NonNullable<TabScreenOptions["transitionSpec"]>;
type TabSceneStyleInterpolator = NonNullable<
  TabScreenOptions["sceneStyleInterpolator"]
>;
type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>["tabBar"]>;

const TAB_TRANSITION_SPEC: TabTransitionSpec = {
  animation: "timing",
  config: {
    duration: TAB_TRANSITION_DURATION_MS,
    easing: TAB_TRANSITION_EASING,
  },
};

const subtleShiftInterpolator: TabSceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: [-1, -0.5, 0, 0.5, 1],
      outputRange: [0, 0, 1, 0, 0],
      extrapolate: "clamp",
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-TAB_SHIFT_DISTANCE_PX, 0, TAB_SHIFT_DISTANCE_PX],
          extrapolate: "clamp",
        }),
      },
    ],
  },
});

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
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
    () =>
      reduceMotion
        ? {
            headerShown: false,
            lazy: false,
            sceneStyle: { backgroundColor: colors.bg },
            animation: "none",
          }
        : {
            headerShown: false,
            lazy: false,
            sceneStyle: { backgroundColor: colors.bg },
            animation: "shift",
            transitionSpec: TAB_TRANSITION_SPEC,
            sceneStyleInterpolator: subtleShiftInterpolator,
          },
    [colors.bg, reduceMotion]
  );

  const renderTabBar = useCallback<TabBarRenderer>(
    (props) => (
      <>
        <TabsTopBar
          activeRouteName={props.state.routes[props.state.index]?.name}
          onHeightChange={handleHeaderHeightChange}
        />
        <BottomNav {...props} />
      </>
    ),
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
        <Tabs.Screen name="accounts" options={{ title: "Accounts" }} />
        <Tabs.Screen name="summary" options={{ title: "Summary" }} />
        <Tabs.Screen name="settings" options={{ title: "Settings" }} />
      </Tabs>
    </TabsHeaderHeightContext.Provider>
  );
}
