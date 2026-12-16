export interface TabSwitchState<T extends string = string> {
  activeRoute: T | null;
  inFlightTarget: T | null;
  pendingRoute: T | null;
  visualRoute: T | null;
}

export interface TabSwitchAction<T extends string = string> {
  state: TabSwitchState<T>;
  navigateNow: T | null;
}

export function createTabSwitchState<T extends string>(
  initialRoute: T | null
): TabSwitchState<T> {
  return {
    activeRoute: initialRoute,
    inFlightTarget: null,
    pendingRoute: null,
    visualRoute: initialRoute,
  };
}

export function requestTabSwitch<T extends string>(
  state: TabSwitchState<T>,
  target: T,
  options: { reduceMotion: boolean }
): TabSwitchAction<T> {
  if (options.reduceMotion) {
    if (
      target === state.activeRoute &&
      state.visualRoute === target &&
      state.inFlightTarget === null
    ) {
      return {
        state: {
          activeRoute: state.activeRoute,
          inFlightTarget: null,
          pendingRoute: null,
          visualRoute: target,
        },
        navigateNow: null,
      };
    }

    return {
      state: {
        activeRoute: state.activeRoute,
        inFlightTarget: null,
        pendingRoute: null,
        visualRoute: target,
      },
      navigateNow: target,
    };
  }

  if (state.inFlightTarget !== null) {
    if (target === state.inFlightTarget) {
      return {
        state: {
          ...state,
          pendingRoute: null,
          visualRoute: target,
        },
        navigateNow: null,
      };
    }

    return {
      state: {
        ...state,
        pendingRoute: target,
        visualRoute: target,
      },
      navigateNow: null,
    };
  }

  if (target === state.activeRoute) {
    return {
      state: {
        ...state,
        visualRoute: target,
      },
      navigateNow: null,
    };
  }

  return {
    state: {
      activeRoute: state.activeRoute,
      inFlightTarget: target,
      pendingRoute: null,
      visualRoute: target,
    },
    navigateNow: target,
  };
}

export function completeTabTransition<T extends string>(
  state: TabSwitchState<T>
): TabSwitchAction<T> {
  if (state.inFlightTarget === null) {
    return {
      state,
      navigateNow: null,
    };
  }

  const settledRoute = state.inFlightTarget;
  if (state.pendingRoute !== null && state.pendingRoute !== settledRoute) {
    const nextTarget = state.pendingRoute;
    return {
      state: {
        activeRoute: settledRoute,
        inFlightTarget: nextTarget,
        pendingRoute: null,
        visualRoute: nextTarget,
      },
      navigateNow: nextTarget,
    };
  }

  return {
    state: {
      activeRoute: settledRoute,
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: settledRoute,
    },
    navigateNow: null,
  };
}

export function syncNavigatorRoute<T extends string>(
  state: TabSwitchState<T>,
  navigatorRoute: T | null
): TabSwitchState<T> {
  if (
    state.inFlightTarget !== null &&
    navigatorRoute === state.inFlightTarget
  ) {
    return {
      ...state,
      activeRoute: navigatorRoute,
    };
  }

  if (navigatorRoute !== state.activeRoute) {
    return {
      activeRoute: navigatorRoute,
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: navigatorRoute,
    };
  }

  return state;
}
