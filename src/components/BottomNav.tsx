import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { router, useIsFocused, type Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  TAB_TRANSITION_DURATION_MS,
  TAB_TRANSITION_EASING,
  TAB_TRANSITION_FALLBACK_MS,
} from "@/components/tabTransition";
import {
  AccountsIcon,
  DashboardIcon,
  ExpenseIcon,
  IncomeIcon,
  PlusIcon,
  SettingsIcon,
  SummaryIcon,
  TransferIcon,
} from "@/components/ui/Icons";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  completeTabTransition,
  createTabSwitchState,
  requestTabSwitch,
  syncNavigatorRoute,
  type TabSwitchState,
} from "@/utils/tabSwitchQueue";

type BottomNavProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type TabRouteName = "index" | "accounts" | "summary" | "settings";
type QuickActionKey = "income" | "expense" | "transfer";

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

const RADIAL_ITEM_WIDTH = 78;
const RADIAL_ITEM_HEIGHT = 74;
const RADIAL_CIRCLE_SIZE = 52;

const RADIAL_ACTIONS: readonly {
  key: QuickActionKey;
  label: string;
  accessibilityLabel: string;
  dx: number;
  dy: number;
}[] = [
  {
    key: "income",
    label: "Income",
    accessibilityLabel: "Add Income",
    dx: 0,
    dy: -144,
  },
  {
    key: "expense",
    label: "Expense",
    accessibilityLabel: "Add Expense",
    dx: -100,
    dy: -118,
  },
  {
    key: "transfer",
    label: "Transfer",
    accessibilityLabel: "Add Self Transfer",
    dx: -148,
    dy: -24,
  },
];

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
      return <DashboardIcon size={18} color={color} />;
    case "accounts":
      return <AccountsIcon size={18} color={color} />;
    case "summary":
      return <SummaryIcon size={18} color={color} />;
    case "settings":
      return <SettingsIcon size={18} color={color} />;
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

    const anim = Animated.timing(activeProgress, {
      toValue: active ? 1 : 0,
      duration: TAB_TRANSITION_DURATION_MS,
      easing: TAB_TRANSITION_EASING,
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
  const { combinedScale, activeLift } = useMemo(() => {
    const activeScale = activeProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.04],
    });
    return {
      combinedScale: Animated.multiply(activeScale, pressScale),
      activeLift: activeProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, -1],
      }),
    };
  }, [activeProgress, pressScale]);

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
        style={[
          styles.tabInner,
          {
            transform: [{ scale: combinedScale }, { translateY: activeLift }],
          },
        ]}
      >
        {renderTabIcon(routeName, iconColor)}
        <Text
          style={[
            styles.tabLabel,
            {
              color: iconColor,
              fontFamily: active ? FONT_FAMILY.semiBold : FONT_FAMILY.medium,
            },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

export function BottomNav({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomNavProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { colors, isDark, radii, spacing } = useTheme();
  const isFocused = useIsFocused();
  const reduceMotion = useReduceMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const indicatorX = useRef(new Animated.Value(0)).current;
  const prevTrackWidthRef = useRef(0);
  const hasPositionedIndicatorRef = useRef(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const menuMountedRef = useRef(menuMounted);
  menuMountedRef.current = menuMounted;

  const menuProgress = useRef(new Animated.Value(0)).current;
  const itemProgresses = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  const addPressScale = useRef(new Animated.Value(1)).current;

  const activeRoute = state.routes[state.index];
  const activeRouteKey = activeRoute?.key;
  const activeRouteName = activeRoute?.name;
  const normalizedActiveRoute: TabRouteName | null = isTabRouteName(
    activeRouteName
  )
    ? activeRouteName
    : null;

  const queueRef = useRef<TabSwitchState<TabRouteName>>(
    createTabSwitchState(normalizedActiveRoute)
  );
  const [visualRouteName, setVisualRouteName] = useState<TabRouteName | null>(
    normalizedActiveRoute
  );
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRef = useRef({
    routes: state.routes,
    emitter,
    navigateToTab,
    reduceMotion,
  });
  navRef.current = {
    routes: state.routes,
    emitter,
    navigateToTab,
    reduceMotion,
  };

  const activeSlotIndex =
    visualRouteName !== null ? TAB_SLOT_INDEX[visualRouteName] : -1;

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

    const anim = Animated.timing(indicatorX, {
      toValue: targetX,
      duration: TAB_TRANSITION_DURATION_MS,
      easing: TAB_TRANSITION_EASING,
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
    if (menuOpen) {
      setMenuMounted(true);
      menuProgress.stopAnimation();
      for (const v of itemProgresses) {
        v.stopAnimation();
      }

      if (reduceMotion) {
        menuProgress.setValue(1);
        for (const v of itemProgresses) {
          v.setValue(1);
        }
        return;
      }

      const anim = Animated.parallel([
        Animated.timing(menuProgress, {
          toValue: 1,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.stagger(
          35,
          itemProgresses.map((v) =>
            Animated.spring(v, {
              toValue: 1,
              damping: 16,
              stiffness: 260,
              mass: 0.75,
              useNativeDriver: true,
            })
          )
        ),
      ]);
      anim.start();
      return () => {
        anim.stop();
      };
    }

    menuProgress.stopAnimation();
    for (const v of itemProgresses) {
      v.stopAnimation();
    }

    if (reduceMotion) {
      menuProgress.setValue(0);
      for (const v of itemProgresses) {
        v.setValue(0);
      }
      setMenuMounted(false);
      return;
    }

    if (!menuMountedRef.current) {
      return;
    }

    const anim = Animated.parallel([
      Animated.timing(menuProgress, {
        toValue: 0,
        duration: 170,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      ...itemProgresses.map((v) =>
        Animated.timing(v, {
          toValue: 0,
          duration: 140,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        })
      ),
    ]);
    anim.start(({ finished }) => {
      if (finished && !menuOpenRef.current) {
        setMenuMounted(false);
      }
    });
    return () => {
      anim.stop();
    };
  }, [itemProgresses, menuOpen, menuProgress, reduceMotion]);

  useEffect(() => {
    if (!menuOpen || !isFocused) {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenuOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [isFocused, menuOpen]);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const dispatchRouteByName = useCallback((routeName: TabRouteName) => {
    const target = navRef.current.routes.find((r) => r.name === routeName);
    if (target) {
      navRef.current.navigateToTab(target.key);
    }
  }, []);

  const finishInFlightRef = useRef<() => void>(() => {});

  const scheduleFallbackTimer = useCallback(() => {
    clearFallbackTimer();
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null;
      finishInFlightRef.current();
    }, TAB_TRANSITION_FALLBACK_MS);
  }, [clearFallbackTimer]);

  const finishInFlightTransition = useCallback(() => {
    clearFallbackTimer();
    const next = completeTabTransition(queueRef.current);
    queueRef.current = next.state;
    setVisualRouteName(next.state.visualRoute);
    if (next.navigateNow !== null) {
      scheduleFallbackTimer();
      dispatchRouteByName(next.navigateNow);
    }
  }, [clearFallbackTimer, dispatchRouteByName, scheduleFallbackTimer]);

  finishInFlightRef.current = finishInFlightTransition;

  useEffect(() => {
    if (!activeRouteKey) {
      return;
    }
    const unsubscribe = descriptors[activeRouteKey]?.navigation?.addListener?.(
      "transitionEnd",
      () => {
        if (queueRef.current.inFlightTarget === normalizedActiveRoute) {
          finishInFlightTransition();
        }
      }
    );
    return () => {
      unsubscribe?.();
    };
  }, [
    activeRouteKey,
    descriptors,
    finishInFlightTransition,
    normalizedActiveRoute,
  ]);

  useEffect(() => {
    const next = syncNavigatorRoute(queueRef.current, normalizedActiveRoute);
    if (next !== queueRef.current) {
      queueRef.current = next;
      if (next.inFlightTarget === null) {
        clearFallbackTimer();
      }
      setVisualRouteName(next.visualRoute);
    }
  }, [clearFallbackTimer, normalizedActiveRoute]);

  useEffect(() => {
    setMenuOpen(false);
  }, [activeRouteName]);

  useEffect(() => {
    if (!isFocused) {
      setMenuOpen(false);
    }
  }, [isFocused]);

  useEffect(() => {
    return () => {
      clearFallbackTimer();
      indicatorX.stopAnimation();
      addPressScale.stopAnimation();
      menuProgress.stopAnimation();
      for (const v of itemProgresses) {
        v.stopAnimation();
      }
    };
  }, [
    addPressScale,
    clearFallbackTimer,
    indicatorX,
    itemProgresses,
    menuProgress,
  ]);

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
      if (menuOpenRef.current) {
        return;
      }
      const {
        routes,
        emitter: currentEmitter,
        navigateToTab: navigate,
        reduceMotion: isReduced,
      } = navRef.current;
      const targetRoute = routes.find((r) => r.name === routeName);
      if (!targetRoute) {
        return;
      }

      const event = currentEmitter.emit({
        type: "tabPress",
        target: targetRoute.key,
        canPreventDefault: true,
      });

      if (event.defaultPrevented) {
        return;
      }

      const { state: nextState, navigateNow } = requestTabSwitch(
        queueRef.current,
        routeName,
        { reduceMotion: isReduced }
      );
      queueRef.current = nextState;
      setVisualRouteName(nextState.visualRoute);

      if (navigateNow !== null) {
        if (nextState.inFlightTarget !== null) {
          scheduleFallbackTimer();
        } else {
          clearFallbackTimer();
        }
        navigate(targetRoute.key);
      }
    },
    [clearFallbackTimer, scheduleFallbackTimer]
  );

  const handleSelectAction = useCallback((key: QuickActionKey) => {
    if (!menuOpenRef.current) {
      return;
    }
    menuOpenRef.current = false;
    setMenuOpen(false);
    if (key === "income") {
      router.push({
        pathname: "/transaction-form",
        params: { direction: "credit" },
      });
      return;
    }
    if (key === "expense") {
      router.push({
        pathname: "/transaction-form",
        params: { direction: "debit" },
      });
      return;
    }
    router.push("/self-transfer");
  }, []);

  const rowWidth = Math.min(windowWidth - spacing.screenX * 2, 420);
  const bottomBarPadding = Math.max(insets.bottom, 12) + 4;
  const fabCenterRight =
    (windowWidth - rowWidth) / 2 + FLOATING_NAV_HEIGHT / 2;
  const fabCenterBottom = bottomBarPadding + FLOATING_NAV_HEIGHT / 2;

  const { pillOpacity, pillTranslateY, pillScale, fabRotate } = useMemo(
    () => ({
      pillOpacity: menuProgress.interpolate({
        inputRange: [0, 0.7, 1],
        outputRange: [1, 0, 0],
      }),
      pillTranslateY: menuProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 26],
      }),
      pillScale: menuProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.95],
      }),
      fabRotate: menuProgress.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "45deg"],
      }),
    }),
    [menuProgress]
  );

  const radialAnimStyles = useMemo(
    () =>
      RADIAL_ACTIONS.map((action, idx) => {
        const p = itemProgresses[idx];
        return {
          translateX: p.interpolate({
            inputRange: [0, 1],
            outputRange: [0, action.dx],
          }),
          translateY: p.interpolate({
            inputRange: [0, 1],
            outputRange: [0, action.dy],
          }),
          scale: p.interpolate({
            inputRange: [0, 1],
            outputRange: [0.45, 1],
          }),
          opacity: p.interpolate({
            inputRange: [0, 0.35, 1],
            outputRange: [0, 1, 1],
          }),
        };
      }),
    [itemProgresses]
  );

  const renderQuickActionIcon = (key: QuickActionKey) => {
    switch (key) {
      case "income":
        return <IncomeIcon size={21} color={colors.success} />;
      case "expense":
        return <ExpenseIcon size={21} color={colors.danger} />;
      case "transfer":
        return <TransferIcon size={21} color={colors.accent} />;
    }
  };

  const showMenuOverlay = menuOpen || menuMounted;

  return (
    <View pointerEvents="box-none" style={styles.fullOverlay}>
      {showMenuOverlay ? (
        <Animated.View
          pointerEvents={menuOpen ? "auto" : "none"}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: colors.backdrop,
              opacity: menuProgress,
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close quick actions"
          />
        </Animated.View>
      ) : null}

      {showMenuOverlay
        ? RADIAL_ACTIONS.map((action, idx) => {
            const { translateX, translateY, scale, opacity } =
              radialAnimStyles[idx];

            return (
              <Animated.View
                key={action.key}
                pointerEvents={menuOpen ? "box-none" : "none"}
                style={[
                  styles.radialItem,
                  {
                    right: fabCenterRight - RADIAL_ITEM_WIDTH / 2,
                    bottom: fabCenterBottom - 48,
                    opacity,
                    transform: [{ translateX }, { translateY }, { scale }],
                  },
                ]}
              >
                <Pressable
                  onPress={() => handleSelectAction(action.key)}
                  accessibilityRole="button"
                  accessibilityLabel={action.accessibilityLabel}
                  style={({ pressed }) => [
                    styles.radialPressable,
                    { opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.radialCircle,
                      isDark ? styles.pillShadowDark : styles.pillShadowLight,
                      {
                        backgroundColor: colors.card,
                        borderColor: isDark
                          ? colors.borderStrong
                          : colors.separator,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    {renderQuickActionIcon(action.key)}
                  </View>
                  <View
                    style={[
                      styles.radialLabelPill,
                      {
                        backgroundColor: colors.card,
                        borderColor: isDark
                          ? colors.borderStrong
                          : colors.separator,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.radialLabel, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {action.label}
                    </Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })
        : null}

      <View
        pointerEvents="box-none"
        style={[
          styles.bottomBarAnchor,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: bottomBarPadding,
          },
        ]}
      >
        <View pointerEvents="box-none" style={styles.row}>
          <Animated.View
            pointerEvents={menuOpen ? "none" : "auto"}
            style={[
              styles.pillAnimatedWrap,
              {
                opacity: pillOpacity,
                transform: [
                  { translateY: pillTranslateY },
                  { scale: pillScale },
                ],
              },
            ]}
          >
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
                  label="Home"
                  active={visualRouteName === "index"}
                  reduceMotion={reduceMotion}
                  onPress={handleTabPress}
                />
                <NavTabItem
                  routeName="accounts"
                  label="Accounts"
                  active={visualRouteName === "accounts"}
                  reduceMotion={reduceMotion}
                  onPress={handleTabPress}
                />
                <NavTabItem
                  routeName="summary"
                  label="Summary"
                  active={visualRouteName === "summary"}
                  reduceMotion={reduceMotion}
                  onPress={handleTabPress}
                />
                <NavTabItem
                  routeName="settings"
                  label="Settings"
                  active={visualRouteName === "settings"}
                  reduceMotion={reduceMotion}
                  onPress={handleTabPress}
                />
              </View>
            </View>
          </Animated.View>

          <Pressable
            onPress={() => setMenuOpen((prev) => !prev)}
            onPressIn={() => animateAddPress(0.9)}
            onPressOut={() => animateAddPress(1)}
            accessibilityRole="button"
            accessibilityLabel={
              menuOpen ? "Close quick actions" : "Add Transaction"
            }
            accessibilityState={{ expanded: menuOpen }}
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
              <Animated.View style={{ transform: [{ rotate: fabRotate }] }}>
                <PlusIcon size={22} color={colors.bg} strokeWidth={2.2} />
              </Animated.View>
            </Animated.View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fullOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
  },
  bottomBarAnchor: {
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
  pillAnimatedWrap: {
    flex: 1,
  },
  pill: {
    width: "100%",
    height: FLOATING_NAV_HEIGHT,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  pillShadowLight: {
    boxShadow: "0px 6px 16px rgba(17, 17, 19, 0.10)",
  },
  pillShadowDark: {
    boxShadow: "0px 8px 18px rgba(0, 0, 0, 0.42)",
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
  tabInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabLabel: {
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: -0.1,
  },
  fabButton: {
    width: FLOATING_NAV_HEIGHT,
    height: FLOATING_NAV_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  radialItem: {
    position: "absolute",
    width: RADIAL_ITEM_WIDTH,
    height: RADIAL_ITEM_HEIGHT,
    alignItems: "center",
  },
  radialPressable: {
    alignItems: "center",
    gap: 5,
  },
  radialCircle: {
    width: RADIAL_CIRCLE_SIZE,
    height: RADIAL_CIRCLE_SIZE,
    borderWidth: 1,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  radialLabelPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  radialLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    lineHeight: 14,
  },
});
