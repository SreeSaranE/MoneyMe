import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TAB_TRANSITION_EASING } from "@/components/tabTransition";
import { EyeIcon, EyeOffIcon } from "@/components/ui";
import {
  getUserInitial,
  sanitizeUserName,
} from "@/features/onboarding/userName";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

export const TABS_TOP_BAR_MIN_HEIGHT = 52;

export const TabsHeaderHeightContext = createContext<number | null>(null);

export function useTabsHeaderHeight(): number {
  const insets = useSafeAreaInsets();
  const contextHeight = useContext(TabsHeaderHeightContext);
  return contextHeight ?? insets.top + TABS_TOP_BAR_MIN_HEIGHT;
}

export interface TabsTopBarProps {
  activeRouteName: string | undefined;
  onHeightChange?: (height: number) => void;
}

function TopBarFadeSlot({
  animateOnMount,
  reduceMotion,
  children,
}: {
  animateOnMount: boolean;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const opacity = useRef(
    new Animated.Value(!animateOnMount || reduceMotion ? 1 : 0)
  ).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.stopAnimation();
      opacity.setValue(1);
      return;
    }

    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: 160,
      easing: TAB_TRANSITION_EASING,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [reduceMotion, opacity]);

  useEffect(() => {
    return () => {
      opacity.stopAnimation();
    };
  }, [opacity]);

  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

export function TabsTopBar({
  activeRouteName,
  onHeightChange,
}: TabsTopBarProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const userName = useTransactionStore((s) => s.userName);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const toggleHideAmounts = useTransactionStore((s) => s.toggleHideAmounts);

  const cleanName = useMemo(() => sanitizeUserName(userName), [userName]);
  const userInitial = useMemo(() => getUserInitial(userName), [userName]);

  const routeKey = activeRouteName ?? "index";
  const hasMountedRef = useRef(false);
  useEffect(() => {
    hasMountedRef.current = true;
  }, []);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const nextHeight = e.nativeEvent.layout.height;
      if (nextHeight > 0 && onHeightChange) {
        onHeightChange(nextHeight);
      }
    },
    [onHeightChange]
  );

  const privacyToggle = (
    <Pressable
      onPress={toggleHideAmounts}
      accessibilityRole="button"
      accessibilityLabel={hideAmounts ? "Show amounts" : "Hide amounts"}
      accessibilityState={{ selected: hideAmounts }}
      style={({ pressed }) => [
        styles.iconBtn,
        {
          borderRadius: radii.sm,
          backgroundColor: pressed ? colors.surface : "transparent",
        },
      ]}
    >
      {hideAmounts ? (
        <EyeOffIcon size={20} color={colors.textSecondary} />
      ) : (
        <EyeIcon size={20} color={colors.text} />
      )}
    </Pressable>
  );

  let topBarContent: React.JSX.Element;
  switch (activeRouteName) {
    case "index":
    default:
      topBarContent = (
        <View style={[styles.homeBar, { backgroundColor: colors.canvas }]}>
          <Pressable
            onPress={() => router.push("/settings")}
            accessibilityRole="button"
            accessibilityLabel="Profile, open settings"
            style={({ pressed }) => [
              styles.profileTrigger,
              pressed && { opacity: 0.78 },
            ]}
          >
            <View
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: colors.avatarBg,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.avatarFg }]}>
                {userInitial}
              </Text>
            </View>
            <View style={styles.greetingCol}>
              <Text
                style={[styles.greetHi, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                Hi,
              </Text>
              <Text
                style={[styles.greetName, { color: colors.text }]}
                numberOfLines={1}
              >
                {cleanName || "MoneyMe"}
              </Text>
            </View>
          </Pressable>
          <View style={styles.homeRight}>{privacyToggle}</View>
        </View>
      );
      break;
  }

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: colors.canvas,
        },
      ]}
      onLayout={handleLayout}
    >
      <TopBarFadeSlot
        key={routeKey}
        animateOnMount={hasMountedRef.current}
        reduceMotion={reduceMotion}
      >
        {topBarContent}
      </TopBarFadeSlot>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  homeBar: {
    minHeight: 58,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  profileTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 15,
    lineHeight: 19,
  },
  greetingCol: {
    justifyContent: "center",
    flexShrink: 1,
  },
  greetHi: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 15,
  },
  greetName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 19,
    letterSpacing: -0.25,
  },
  homeRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  iconBtn: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
});
