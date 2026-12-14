import { useCallback, useMemo, type ComponentProps } from "react";
import { Easing } from "react-native";
import { Tabs } from "expo-router";

import { BottomNav } from "@/components/BottomNav";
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

const TAB_TRANSITION_DURATION_MS = 200;
const TAB_SHIFT_DISTANCE_PX = 18;

const TAB_TRANSITION_SPEC: TabTransitionSpec = {
  animation: "timing",
  config: {
    duration: TAB_TRANSITION_DURATION_MS,
    easing: Easing.out(Easing.cubic),
  },
};

const subtleShiftInterpolator: TabSceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: [-1, 0, 1],
      outputRange: [0, 1, 0],
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-TAB_SHIFT_DISTANCE_PX, 0, TAB_SHIFT_DISTANCE_PX],
        }),
      },
    ],
  },
});

export default function TabsLayout() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();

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
    (props) => <BottomNav {...props} />,
    []
  );

  return (
    <Tabs screenOptions={screenOptions} tabBar={renderTabBar}>
      <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions" }} />
      <Tabs.Screen name="summary" options={{ title: "Summary" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}
