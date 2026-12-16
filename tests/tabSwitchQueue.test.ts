import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  completeTabTransition,
  createTabSwitchState,
  requestTabSwitch,
  syncNavigatorRoute,
} from "@/utils/tabSwitchQueue";

type TabName = "index" | "accounts" | "summary" | "settings";

describe("tabSwitchQueue", () => {
  it("handles a normal single switch, navigator sync, and transition completion", () => {
    let state = createTabSwitchState<TabName>("index");

    const req = requestTabSwitch(state, "accounts", { reduceMotion: false });
    assert.equal(req.navigateNow, "accounts");
    assert.deepEqual(req.state, {
      activeRoute: "index",
      inFlightTarget: "accounts",
      pendingRoute: null,
      visualRoute: "accounts",
    });

    state = syncNavigatorRoute(req.state, "accounts");
    assert.deepEqual(state, {
      activeRoute: "accounts",
      inFlightTarget: "accounts",
      pendingRoute: null,
      visualRoute: "accounts",
    });

    const done = completeTabTransition(state);
    assert.equal(done.navigateNow, null);
    assert.deepEqual(done.state, {
      activeRoute: "accounts",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "accounts",
    });
  });

  it("queues a rapid second tap and flushes after the first transition completes", () => {
    let state = createTabSwitchState<TabName>("index");

    const first = requestTabSwitch(state, "accounts", { reduceMotion: false });
    assert.equal(first.navigateNow, "accounts");
    state = syncNavigatorRoute(first.state, "accounts");

    const second = requestTabSwitch(state, "summary", { reduceMotion: false });
    assert.equal(second.navigateNow, null);
    assert.deepEqual(second.state, {
      activeRoute: "accounts",
      inFlightTarget: "accounts",
      pendingRoute: "summary",
      visualRoute: "summary",
    });

    const flush = completeTabTransition(second.state);
    assert.equal(flush.navigateNow, "summary");
    assert.deepEqual(flush.state, {
      activeRoute: "accounts",
      inFlightTarget: "summary",
      pendingRoute: null,
      visualRoute: "summary",
    });

    state = syncNavigatorRoute(flush.state, "summary");
    const settled = completeTabTransition(state);
    assert.equal(settled.navigateNow, null);
    assert.deepEqual(settled.state, {
      activeRoute: "summary",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "summary",
    });
  });

  it("coalesces a 3-tap burst so only the final destination flushes", () => {
    let state = createTabSwitchState<TabName>("index");

    const tap1 = requestTabSwitch(state, "accounts", { reduceMotion: false });
    state = syncNavigatorRoute(tap1.state, "accounts");

    const tap2 = requestTabSwitch(state, "summary", { reduceMotion: false });
    assert.equal(tap2.navigateNow, null);

    const tap3 = requestTabSwitch(tap2.state, "settings", {
      reduceMotion: false,
    });
    assert.equal(tap3.navigateNow, null);
    assert.deepEqual(tap3.state, {
      activeRoute: "accounts",
      inFlightTarget: "accounts",
      pendingRoute: "settings",
      visualRoute: "settings",
    });

    const flush = completeTabTransition(tap3.state);
    assert.equal(flush.navigateNow, "settings");
    assert.equal(flush.state.inFlightTarget, "settings");
    assert.equal(flush.state.pendingRoute, null);
    assert.equal(flush.state.visualRoute, "settings");
  });

  it("cancels a pending route when tapping back to the in-flight target", () => {
    let state = createTabSwitchState<TabName>("index");

    const tap1 = requestTabSwitch(state, "accounts", { reduceMotion: false });
    state = syncNavigatorRoute(tap1.state, "accounts");

    const tap2 = requestTabSwitch(state, "summary", { reduceMotion: false });
    assert.equal(tap2.state.pendingRoute, "summary");
    assert.equal(tap2.state.visualRoute, "summary");

    const tap3 = requestTabSwitch(tap2.state, "accounts", {
      reduceMotion: false,
    });
    assert.equal(tap3.navigateNow, null);
    assert.deepEqual(tap3.state, {
      activeRoute: "accounts",
      inFlightTarget: "accounts",
      pendingRoute: null,
      visualRoute: "accounts",
    });

    const settled = completeTabTransition(tap3.state);
    assert.equal(settled.navigateNow, null);
    assert.deepEqual(settled.state, {
      activeRoute: "accounts",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "accounts",
    });
  });

  it("queues reversing back to the original tab while leaving it", () => {
    let state = createTabSwitchState<TabName>("index");

    const tap1 = requestTabSwitch(state, "accounts", { reduceMotion: false });
    state = syncNavigatorRoute(tap1.state, "accounts");

    const tap2 = requestTabSwitch(state, "index", { reduceMotion: false });
    assert.equal(tap2.navigateNow, null);
    assert.equal(tap2.state.pendingRoute, "index");
    assert.equal(tap2.state.visualRoute, "index");

    const flush = completeTabTransition(tap2.state);
    assert.equal(flush.navigateNow, "index");
    assert.equal(flush.state.inFlightTarget, "index");
  });

  it("bypasses queuing and navigates immediately when reduceMotion is true", () => {
    const state = createTabSwitchState<TabName>("index");

    const req = requestTabSwitch(state, "summary", { reduceMotion: true });
    assert.equal(req.navigateNow, "summary");
    assert.deepEqual(req.state, {
      activeRoute: "index",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "summary",
    });

    const synced = syncNavigatorRoute(req.state, "summary");
    assert.deepEqual(synced, {
      activeRoute: "summary",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "summary",
    });

    const noop = requestTabSwitch(synced, "summary", { reduceMotion: true });
    assert.equal(noop.navigateNow, null);
  });

  it("resets queue and updates visualRoute on external route changes", () => {
    let state = createTabSwitchState<TabName>("index");
    const req = requestTabSwitch(state, "accounts", { reduceMotion: false });
    const queued = requestTabSwitch(req.state, "summary", {
      reduceMotion: false,
    });
    assert.equal(queued.state.inFlightTarget, "accounts");
    assert.equal(queued.state.pendingRoute, "summary");

    // External route change (e.g., hardware back or deep link to settings)
    state = syncNavigatorRoute(queued.state, "settings");
    assert.deepEqual(state, {
      activeRoute: "settings",
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: "settings",
    });

    // Matching current activeRoute does not disturb existing state
    assert.equal(syncNavigatorRoute(state, "settings"), state);
  });

  it("guards against no-op taps and completing when idle", () => {
    const state = createTabSwitchState<TabName>("index");

    const sameTab = requestTabSwitch(state, "index", { reduceMotion: false });
    assert.equal(sameTab.navigateNow, null);
    assert.equal(sameTab.state.inFlightTarget, null);
    assert.equal(sameTab.state.visualRoute, "index");

    const idleComplete = completeTabTransition(state);
    assert.equal(idleComplete.navigateNow, null);
    assert.equal(idleComplete.state, state);
  });

  it("handles null navigatorRoute when idle and allows rapid flip-back under reduceMotion (M12)", () => {
    const idleState = createTabSwitchState<TabName>("index");
    const syncedNull = syncNavigatorRoute(idleState, null);
    assert.deepEqual(syncedNull, {
      activeRoute: null,
      inFlightTarget: null,
      pendingRoute: null,
      visualRoute: null,
    });
    assert.equal(syncNavigatorRoute(syncedNull, null), syncedNull);

    // Rapid flip-back with reduceMotion: index -> accounts -> index before navigator sync.
    const toAccounts = requestTabSwitch(idleState, "accounts", {
      reduceMotion: true,
    });
    assert.equal(toAccounts.navigateNow, "accounts");
    assert.equal(toAccounts.state.visualRoute, "accounts");
    assert.equal(toAccounts.state.activeRoute, "index");

    const flipBack = requestTabSwitch(toAccounts.state, "index", {
      reduceMotion: true,
    });
    assert.equal(flipBack.navigateNow, "index");
    assert.equal(flipBack.state.visualRoute, "index");

    const settled = syncNavigatorRoute(flipBack.state, "index");
    const noop = requestTabSwitch(settled, "index", { reduceMotion: true });
    assert.equal(noop.navigateNow, null);
  });
});
