import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyClockSelection,
  getClockwiseDeg,
  getInitialClockDeg,
  shortestDelta,
  toggleAmPmMs,
} from "@/utils/clockUtils";
import {
  CALCULATOR_KEY_ROWS,
  applyCalculatorKey,
  applyNumpadKey,
  applyQuickAmountPreset,
  evaluateCalculatorExpression,
  formatCalculatorExpression,
  formatNumpadBuffer,
  hasAmountInput,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
  previewCalculatorExpression,
  sanitizeProductAmountInput,
} from "@/utils/numpadUtils";

describe("numpadUtils", () => {
  it("caps integer and fractional digits independently", () => {
    let buf = "1234567";
    buf = applyNumpadKey(buf, ".");
    buf = applyNumpadKey(buf, "5");
    buf = applyNumpadKey(buf, "5");
    assert.equal(buf, "1234567.55");

    let maxBuf = "12345678";
    assert.equal(applyNumpadKey(maxBuf, "9"), "12345678");
    maxBuf = applyNumpadKey(maxBuf, ".");
    maxBuf = applyNumpadKey(maxBuf, "9");
    maxBuf = applyNumpadKey(maxBuf, "9");
    assert.equal(maxBuf, "12345678.99");

    assert.equal(applyNumpadKey("12.34", "5"), "12.34");
    assert.equal(applyNumpadKey("12.3", "."), "12.3");
    assert.equal(applyNumpadKey("", "."), "0.");
    assert.equal(applyNumpadKey("0", "7"), "7");
    assert.equal(applyNumpadKey("123", "⌫"), "12");
    assert.equal(applyNumpadKey("12", "x"), "12");
  });

  it("converts buffers, minor units, formatted strings, and product amounts", () => {
    assert.equal(minorToNumpadBuffer(0), "");
    assert.equal(minorToNumpadBuffer(-100), "");
    assert.equal(minorToNumpadBuffer(25000), "250");
    assert.equal(minorToNumpadBuffer(125050), "1250.50");

    assert.equal(parseNumpadBufferToMinor(""), 0);
    assert.equal(parseNumpadBufferToMinor("0."), 0);
    assert.equal(parseNumpadBufferToMinor("0.00"), 0);
    assert.equal(parseNumpadBufferToMinor("123."), 12300);
    assert.equal(parseNumpadBufferToMinor("123.45"), 12345);

    assert.equal(formatNumpadBuffer(""), "0");
    assert.equal(formatNumpadBuffer("125000"), "1,25,000");
    assert.equal(formatNumpadBuffer("1250."), "1,250.");
    assert.equal(formatNumpadBuffer("1250.5"), "1,250.5");

    assert.equal(sanitizeProductAmountInput("₹12a.3b45"), "12.34");
    assert.equal(sanitizeProductAmountInput("12.3.45"), "12.34");
    assert.equal(sanitizeProductAmountInput("1234567890.567"), "12345678.56");
    assert.equal(sanitizeProductAmountInput(".5"), "0.5");
    assert.equal(sanitizeProductAmountInput("abc"), "");
  });

  it("adds quick-amount presets safely without overflowing digit cap", () => {
    assert.equal(applyQuickAmountPreset("", 50), "50");
    assert.equal(applyQuickAmountPreset("100", 200), "300");
    assert.equal(applyQuickAmountPreset("12.50", 50), "62.50");
    assert.equal(applyQuickAmountPreset("12.", 100), "112");

    let stacked = "";
    stacked = applyQuickAmountPreset(stacked, 50);
    stacked = applyQuickAmountPreset(stacked, 100);
    stacked = applyQuickAmountPreset(stacked, 500);
    assert.equal(stacked, "650");

    // Cap at MAX_NUMPAD_INTEGER_DIGITS (99,999,999.99)
    assert.equal(applyQuickAmountPreset("99999960", 50), "99999960");
    assert.equal(applyQuickAmountPreset("99999949.99", 50), "99999999.99");

    // Reject non-positive or non-integer values
    assert.equal(applyQuickAmountPreset("100", 0), "100");
    assert.equal(applyQuickAmountPreset("100", -50), "100");
    assert.equal(applyQuickAmountPreset("100", 12.5), "100");
    assert.equal(applyQuickAmountPreset("100", Number.NaN), "100");
  });

  it("matches exact 4x4 calculator key layout", () => {
    assert.deepEqual(CALCULATOR_KEY_ROWS, [
      ["1", "2", "3", "/"],
      ["4", "5", "6", "*"],
      ["7", "8", "9", "-"],
      ["0", ".", "+", "⌫"],
    ]);
  });

  it("builds and edits calculator expressions safely with applyCalculatorKey", () => {
    // Ignore leading operators on empty buffer
    for (const op of ["+", "-", "*", "/", "÷", "×", "−"]) {
      assert.equal(applyCalculatorKey("", op), "");
    }

    // Build expression and replace consecutive operators
    let expr = "";
    for (const key of ["5", "0", "+", "*", "2"]) {
      expr = applyCalculatorKey(expr, key);
    }
    assert.equal(expr, "50*2");

    // Strip trailing dot before operator and insert 0. after operator
    assert.equal(applyCalculatorKey("50.", "+"), "50+");
    assert.equal(applyCalculatorKey("50+", "."), "50+0.");

    // Independent decimal & integer caps per operand
    assert.equal(applyCalculatorKey("10.25", "9"), "10.25");
    assert.equal(applyCalculatorKey("10+12.34", "5"), "10+12.34");
    assert.equal(applyCalculatorKey("10+12.3", "."), "10+12.3");
    assert.equal(applyCalculatorKey("10+12345678", "9"), "10+12345678");
    assert.equal(applyCalculatorKey("10+0", "7"), "10+7");

    // Symbol aliases and backspace
    assert.equal(applyCalculatorKey("12", "÷"), "12/");
    assert.equal(applyCalculatorKey("12", "×"), "12*");
    assert.equal(applyCalculatorKey("12", "−"), "12-");
    assert.equal(applyCalculatorKey("12+3", "<"), "12+");
    assert.equal(applyCalculatorKey("12+", "⌫"), "12");
    assert.equal(applyCalculatorKey("12", "x"), "12");
  });

  it("evaluates calculator expressions with exact BigInt rational precision and precedence", () => {
    assert.deepEqual(evaluateCalculatorExpression("10+20"), {
      ok: true,
      amountMinor: 3000,
      formattedBuffer: "30",
    });
    assert.deepEqual(evaluateCalculatorExpression("100-35.5"), {
      ok: true,
      amountMinor: 6450,
      formattedBuffer: "64.50",
    });
    assert.deepEqual(evaluateCalculatorExpression("19.99*3"), {
      ok: true,
      amountMinor: 5997,
      formattedBuffer: "59.97",
    });
    assert.deepEqual(evaluateCalculatorExpression("10.1+20.2"), {
      ok: true,
      amountMinor: 3030,
      formattedBuffer: "30.30",
    });
    assert.deepEqual(evaluateCalculatorExpression("100/3*3"), {
      ok: true,
      amountMinor: 10000,
      formattedBuffer: "100",
    });

    // Standard precedence (* and / before + and -)
    assert.deepEqual(evaluateCalculatorExpression("100+50*2"), {
      ok: true,
      amountMinor: 20000,
      formattedBuffer: "200",
    });
    assert.deepEqual(evaluateCalculatorExpression("200-100/4"), {
      ok: true,
      amountMinor: 17500,
      formattedBuffer: "175",
    });

    // Half-up rounding to paise
    assert.deepEqual(evaluateCalculatorExpression("100/3"), {
      ok: true,
      amountMinor: 3333,
      formattedBuffer: "33.33",
    });
    assert.deepEqual(evaluateCalculatorExpression("200/3"), {
      ok: true,
      amountMinor: 6667,
      formattedBuffer: "66.67",
    });

    // Trailing operator collapse
    assert.deepEqual(evaluateCalculatorExpression("120+"), {
      ok: true,
      amountMinor: 12000,
      formattedBuffer: "120",
    });

    // Error cases
    assert.equal(evaluateCalculatorExpression("").ok, false);
    const expectErrorReason = (expr: string, expected: string) => {
      const res = evaluateCalculatorExpression(expr);
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.reason, expected);
      }
    };
    expectErrorReason("10/0", "divide_by_zero");
    expectErrorReason("10/0.00", "divide_by_zero");
    expectErrorReason("50-50", "non_positive");
    expectErrorReason("50-100", "non_positive");
    expectErrorReason("99999999*2", "overflow");
  });

  it("previews live expression results and formats expressions with Indian grouping", () => {
    assert.deepEqual(previewCalculatorExpression(""), { kind: "none" });
    assert.deepEqual(previewCalculatorExpression("120"), { kind: "none" });
    assert.deepEqual(previewCalculatorExpression("120+"), { kind: "none" });
    assert.deepEqual(previewCalculatorExpression("100+50"), {
      kind: "value",
      signedMinor: 15000,
      isNegative: false,
    });
    assert.deepEqual(previewCalculatorExpression("50-50"), {
      kind: "value",
      signedMinor: 0,
      isNegative: false,
    });
    assert.deepEqual(previewCalculatorExpression("50-100"), {
      kind: "value",
      signedMinor: -5000,
      isNegative: true,
    });
    assert.equal(previewCalculatorExpression("10/0").kind, "error");
    assert.equal(previewCalculatorExpression("99999999*2").kind, "error");

    assert.equal(formatCalculatorExpression(""), "0");
    assert.equal(formatCalculatorExpression("125000"), "1,25,000");
    assert.equal(
      formatCalculatorExpression("12000+4500.5"),
      "12,000 + 4,500.5"
    );
    assert.equal(formatCalculatorExpression("120+"), "120 +");
    assert.equal(formatCalculatorExpression("100/2*3-1"), "100 ÷ 2 × 3 − 1");
  });

  it("supports quick presets on expressions and detects expression input", () => {
    assert.equal(applyQuickAmountPreset("100+50", 50), "200");
    assert.equal(applyQuickAmountPreset("120+", 50), "170");
    assert.equal(applyQuickAmountPreset("50-50", 50), "50");
    assert.equal(applyQuickAmountPreset("50-100", 50), "50-100");
    assert.equal(applyQuickAmountPreset("10/0", 50), "10/0");
    assert.equal(applyQuickAmountPreset("99999999+1", 50), "99999999+1");

    assert.equal(hasAmountInput(""), false);
    assert.equal(hasAmountInput("0"), false);
    assert.equal(hasAmountInput("0.00"), false);
    assert.equal(hasAmountInput("10"), true);
    assert.equal(hasAmountInput("10+"), true);
    assert.equal(hasAmountInput("50-50"), true);
  });
});

describe("clockUtils", () => {
  it("computes clockwise dial angles, initial clock degrees, and shortest deltas", () => {
    assert.equal(Math.round(getClockwiseDeg(0, -10)), 0);
    assert.equal(Math.round(getClockwiseDeg(10, 0)), 90);
    assert.equal(Math.round(getClockwiseDeg(0, 10)), 180);
    assert.equal(Math.round(getClockwiseDeg(-10, 0)), 270);

    const noon15 = new Date(2026, 5, 10, 12, 15, 0, 0).getTime();
    assert.equal(getInitialClockDeg(noon15, "hour"), 0);
    assert.equal(getInitialClockDeg(noon15, "minute"), 90);

    const three45 = new Date(2026, 5, 10, 15, 45, 0, 0).getTime();
    assert.equal(getInitialClockDeg(three45, "hour"), 90);
    assert.equal(getInitialClockDeg(three45, "minute"), 270);

    assert.equal(shortestDelta(350, 10), 20);
    assert.equal(shortestDelta(10, 350), -20);
    assert.equal(shortestDelta(90, 90), 0);
  });

  it("toggles AM/PM idempotently without shifting dates by 24h on double-tap", () => {
    const morning = new Date(2026, 5, 10, 9, 25, 0, 0).getTime();
    const afternoon = toggleAmPmMs(morning, true);
    const afternoonDate = new Date(afternoon);
    assert.equal(afternoonDate.getFullYear(), 2026);
    assert.equal(afternoonDate.getMonth(), 5);
    assert.equal(afternoonDate.getDate(), 10);
    assert.equal(afternoonDate.getHours(), 21);
    assert.equal(afternoonDate.getMinutes(), 25);

    assert.equal(toggleAmPmMs(afternoon, true), afternoon);

    const backMorning = toggleAmPmMs(afternoon, false);
    assert.equal(backMorning, morning);
    assert.equal(toggleAmPmMs(backMorning, false), morning);
  });

  it("snaps hour and minute dial selections while preserving AM/PM", () => {
    const startPm = new Date(2026, 5, 10, 15, 20, 0, 0).getTime();

    const sameHour = applyClockSelection(startPm, "hour", 92);
    assert.equal(sameHour.changed, false);
    assert.equal(sameHour.nextMs, startPm);

    const sixPm = applyClockSelection(startPm, "hour", 180);
    assert.equal(sixPm.changed, true);
    assert.equal(new Date(sixPm.nextMs).getHours(), 18);
    assert.equal(sixPm.hours12, 6);
    assert.equal(sixPm.minutes, 20);
    assert.equal(sixPm.activeDialValue, 6);
    assert.equal(sixPm.showMinuteSubDot, false);

    const noonPm = applyClockSelection(startPm, "hour", 0);
    assert.equal(noonPm.changed, true);
    assert.equal(new Date(noonPm.nextMs).getHours(), 12);
    assert.equal(noonPm.hours12, 12);

    const startAm = new Date(2026, 5, 10, 3, 20, 0, 0).getTime();
    const midnightAm = applyClockSelection(startAm, "hour", 0);
    assert.equal(midnightAm.changed, true);
    assert.equal(new Date(midnightAm.nextMs).getHours(), 0);
    assert.equal(midnightAm.hours12, 12);

    const sameMin = applyClockSelection(startPm, "minute", 120);
    assert.equal(sameMin.changed, false);
    assert.equal(sameMin.activeDialValue, 20);
    assert.equal(sameMin.showMinuteSubDot, false);

    const min17 = applyClockSelection(startPm, "minute", 17 * 6);
    assert.equal(min17.changed, true);
    assert.equal(min17.minutes, 17);
    assert.equal(min17.activeDialValue, -1);
    assert.equal(min17.showMinuteSubDot, true);

    const min25 = applyClockSelection(min17.nextMs, "minute", 25 * 6);
    assert.equal(min25.changed, true);
    assert.equal(min25.minutes, 25);
    assert.equal(min25.activeDialValue, 25);
    assert.equal(min25.showMinuteSubDot, false);
  });

  it("normalizes negative or wrapped degrees and ignores non-finite inputs cleanly (L1)", () => {
    const startPm = new Date(2026, 5, 10, 15, 20, 0, 0).getTime();

    const negHour = applyClockSelection(startPm, "hour", -90);
    assert.equal(negHour.changed, true);
    const negHourDate = new Date(negHour.nextMs);
    assert.equal(negHourDate.getDate(), 10);
    assert.equal(negHourDate.getHours(), 21);
    assert.equal(negHour.hours12, 9);

    const wrapHour = applyClockSelection(startPm, "hour", 450);
    assert.equal(wrapHour.changed, false);
    assert.equal(wrapHour.hours12, 3);

    const negMinute = applyClockSelection(startPm, "minute", -30);
    assert.equal(negMinute.changed, true);
    const negMinDate = new Date(negMinute.nextMs);
    assert.equal(negMinDate.getDate(), 10);
    assert.equal(negMinDate.getHours(), 15);
    assert.equal(negMinDate.getMinutes(), 55);

    const wrapMinute = applyClockSelection(startPm, "minute", 359.9);
    assert.equal(wrapMinute.changed, true);
    assert.equal(wrapMinute.minutes, 0);

    for (const badDeg of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const badHour = applyClockSelection(startPm, "hour", badDeg);
      assert.equal(badHour.changed, false);
      assert.equal(badHour.nextMs, startPm);

      const badMin = applyClockSelection(startPm, "minute", badDeg);
      assert.equal(badMin.changed, false);
      assert.equal(badMin.nextMs, startPm);
    }
  });
});
