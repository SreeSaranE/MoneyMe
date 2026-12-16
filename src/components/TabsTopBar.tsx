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
import { EyeIcon, EyeOffIcon, StatusPill, TopBar } from "@/components/ui";
import { formatHomeGreeting } from "@/features/onboarding/userName";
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
  const pendingRecipientCount = useTransactionStore(
    (s) => s.pendingRecipientCount
  );
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const toggleHideAmounts = useTransactionStore((s) => s.toggleHideAmounts);
  const accountCount = useTransactionStore((s) => s.accounts.length);

  const greeting = useMemo(() => formatHomeGreeting(userName), [userName]);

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

  let topBarContent: React.JSX.Element;
  switch (activeRouteName) {
    case "accounts":
      topBarContent = (
        <TopBar
          variant="title"
          title="Accounts"
          right={
            <Text style={[styles.metaLabel, { color: colors.textTertiary }]}>
              {accountCount} active
            </Text>
          }
        />
      );
      break;
    case "summary":
      topBarContent = (
        <TopBar
          variant="title"
          title="Summary"
          right={
            <Text style={[styles.metaLabel, { color: colors.textTertiary }]}>
              INR
            </Text>
          }
        />
      );
      break;
    case "settings":
      topBarContent = <TopBar variant="title" title="Settings" />;
      break;
    case "index":
    default:
      topBarContent = (
        <TopBar
          variant={greeting ? "title" : "brand"}
          title={greeting ?? undefined}
          right={
            <>
              {pendingRecipientCount > 0 ? (
                <StatusPill
                  label={`${pendingRecipientCount} needs category`}
                  tone="warning"
                  onPress={() =>
                    router.push({
                      pathname: "/categories",
                      params: { tab: "rules" },
                    })
                  }
                />
              ) : null}
              <Pressable
                onPress={toggleHideAmounts}
                accessibilityRole="button"
                accessibilityLabel={
                  hideAmounts ? "Show amounts" : "Hide amounts"
                }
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
            </>
          }
        />
      );
      break;
  }

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: colors.bg,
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
  iconBtn: {
    width: 44,
    height: 44,
    marginRight: -6,
    alignItems: "center",
    justifyContent: "center",
  },
  metaLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
  },
});
