/**
 * Pure routing helpers for deciding when incoming share fallback navigation
 * can run immediately versus when it must wait for onboarding completion and
 * main-app route mounting.
 */

export interface MainAppShareRouteReadinessParams {
  onboardingCompleted: boolean | null;
  initError: string | null;
  firstSegment: string | undefined;
}

export function isMainAppReadyForShareRoute(
  params: MainAppShareRouteReadinessParams
): boolean {
  if (params.onboardingCompleted !== true && params.initError === null) {
    return false;
  }
  if (!params.firstSegment || params.firstSegment === "(onboarding)") {
    return false;
  }
  return true;
}

export interface DeferredFallbackRouter {
  /**
   * Records a newly queued unmatched share. Returns true when navigation to
   * the fallback form should execute immediately.
   */
  onUnmatchedShare(ready: boolean): boolean;
  /**
   * Flushes any deferred fallback navigation once the main app is ready and
   * pending fallback items remain. Clears deferred state if queue empties.
   */
  flush(ready: boolean, pendingCount: number): boolean;
  hasDeferred(): boolean;
}

export function createDeferredFallbackRouter(): DeferredFallbackRouter {
  let deferred = false;

  return {
    onUnmatchedShare(ready: boolean): boolean {
      if (ready) {
        deferred = false;
        return true;
      }
      deferred = true;
      return false;
    },

    flush(ready: boolean, pendingCount: number): boolean {
      if (pendingCount <= 0) {
        deferred = false;
        return false;
      }
      if (!deferred || !ready) {
        return false;
      }
      deferred = false;
      return true;
    },

    hasDeferred(): boolean {
      return deferred;
    },
  };
}

export interface PendingNotificationRoute {
  dedupeKey: string;
  pathname: "/categories";
  params: { tab: "rules" };
}

export function resolveSupportedNotificationRoute(
  rawRoute: unknown,
  dedupeKey: string
): PendingNotificationRoute | null {
  if (rawRoute === "/categories?tab=rules" || rawRoute === "/categorize") {
    return {
      dedupeKey,
      pathname: "/categories",
      params: { tab: "rules" },
    };
  }
  return null;
}

export interface DeferredNotificationRouter {
  /**
   * Processes a tapped notification route. Returns it immediately when ready;
   * otherwise queues it until main-app routes become ready.
   */
  onNotificationResponse(
    route: PendingNotificationRoute | null,
    ready: boolean
  ): PendingNotificationRoute | null;
  /**
   * Flushes any deferred notification route once main-app routes are ready.
   */
  flush(ready: boolean): PendingNotificationRoute | null;
  hasPending(): boolean;
}

export function createDeferredNotificationRouter(): DeferredNotificationRouter {
  let pending: PendingNotificationRoute | null = null;
  let lastHandledKey: string | null = null;

  return {
    onNotificationResponse(
      route: PendingNotificationRoute | null,
      ready: boolean
    ): PendingNotificationRoute | null {
      if (!route || route.dedupeKey === lastHandledKey) {
        return null;
      }
      if (ready) {
        pending = null;
        lastHandledKey = route.dedupeKey;
        return route;
      }
      pending = route;
      return null;
    },

    flush(ready: boolean): PendingNotificationRoute | null {
      if (!ready || !pending) {
        return null;
      }
      const next = pending;
      pending = null;
      lastHandledKey = next.dedupeKey;
      return next;
    },

    hasPending(): boolean {
      return pending !== null;
    },
  };
}
