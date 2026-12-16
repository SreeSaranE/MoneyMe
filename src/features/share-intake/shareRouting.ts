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
