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

import type { PendingShareFallback } from "@/store/transactionStoreCore";

export type PendingNotificationRoute =
  | {
      dedupeKey: string;
      pathname: "/";
      params: { tab: "categories"; expandRules: "1" };
    }
  | {
      dedupeKey: string;
      pathname: "/transactions";
      params?: undefined;
    }
  | {
      dedupeKey: string;
      pathname: "/recurring";
      params?: undefined;
    }
  | {
      dedupeKey: string;
      pathname: "/transaction-form";
      params: { mode: "fallback" };
      fallback?: PendingShareFallback;
    };

function extractFallbackFromData(
  rawData?: Record<string, unknown> | null
): PendingShareFallback | undefined {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return undefined;
  }

  const nested = rawData.fallback;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const rec = nested as Record<string, unknown>;
    const rawTitle = typeof rec.rawTitle === "string" ? rec.rawTitle : "";
    const reason =
      typeof rec.reason === "string" && rec.reason.trim().length > 0
        ? rec.reason
        : "Could not read shared receipt.";
    const imageUri =
      typeof rec.imageUri === "string" && rec.imageUri.trim().length > 0
        ? rec.imageUri
        : null;
    return { rawTitle, reason, imageUri };
  }

  if (
    typeof rawData.fallbackRawTitle === "string" ||
    typeof rawData.fallbackReason === "string" ||
    typeof rawData.fallbackImageUri === "string"
  ) {
    return {
      rawTitle:
        typeof rawData.fallbackRawTitle === "string"
          ? rawData.fallbackRawTitle
          : "",
      reason:
        typeof rawData.fallbackReason === "string" &&
        rawData.fallbackReason.trim().length > 0
          ? rawData.fallbackReason
          : "Could not read shared receipt.",
      imageUri:
        typeof rawData.fallbackImageUri === "string" &&
        rawData.fallbackImageUri.trim().length > 0
          ? rawData.fallbackImageUri
          : null,
    };
  }

  return undefined;
}

export function resolveSupportedNotificationRoute(
  rawRoute: unknown,
  dedupeKey: string,
  rawData?: Record<string, unknown> | null
): PendingNotificationRoute | null {
  if (
    rawRoute === "/categories?tab=rules" ||
    rawRoute === "/categorize" ||
    rawRoute === "/?tab=categories"
  ) {
    return {
      dedupeKey,
      pathname: "/",
      params: { tab: "categories", expandRules: "1" },
    };
  }
  if (rawRoute === "/transactions") {
    return {
      dedupeKey,
      pathname: "/transactions",
    };
  }
  if (rawRoute === "/recurring") {
    return {
      dedupeKey,
      pathname: "/recurring",
    };
  }
  if (rawRoute === "/transaction-form?mode=fallback") {
    const fallback = extractFallbackFromData(rawData);
    return {
      dedupeKey,
      pathname: "/transaction-form",
      params: { mode: "fallback" },
      ...(fallback ? { fallback } : {}),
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
