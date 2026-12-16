export type ClockMode = "hour" | "minute";

export interface ClockSelectionResult {
  changed: boolean;
  nextMs: number;
  hours12: number;
  minutes: number;
  activeDialValue: number;
  showMinuteSubDot: boolean;
}

export function getClockwiseDeg(dx: number, dy: number): number {
  const rad = Math.atan2(dy, dx);
  return ((rad * 180) / Math.PI + 90 + 360) % 360;
}

export function getInitialClockDeg(epochMs: number, mode: ClockMode): number {
  const d = new Date(epochMs);
  if (mode === "hour") {
    const h12 = d.getHours() % 12 || 12;
    return (h12 % 12) * 30;
  }
  return d.getMinutes() * 6;
}

export function shortestDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

export function toggleAmPmMs(epochMs: number, nextPm: boolean): number {
  const next = new Date(epochMs);
  const curHours24 = next.getHours();
  const curPm = curHours24 >= 12;
  if (nextPm === curPm) {
    return epochMs;
  }
  next.setHours(nextPm ? curHours24 + 12 : curHours24 - 12);
  return next.getTime();
}

function normalizeDegrees(deg: number): number | null {
  if (!Number.isFinite(deg)) {
    return null;
  }
  return ((deg % 360) + 360) % 360;
}

export function applyClockSelection(
  epochMs: number,
  mode: ClockMode,
  deg: number
): ClockSelectionResult {
  const current = new Date(epochMs);
  const normalizedDeg = normalizeDegrees(deg);
  if (normalizedDeg === null || Number.isNaN(current.getTime())) {
    const curHours24 = Number.isNaN(current.getTime()) ? 0 : current.getHours();
    const curMinutes = Number.isNaN(current.getTime())
      ? 0
      : current.getMinutes();
    const curHours12 = curHours24 % 12 || 12;
    return {
      changed: false,
      nextMs: epochMs,
      hours12: curHours12,
      minutes: curMinutes,
      activeDialValue:
        mode === "hour" ? curHours12 : curMinutes % 5 === 0 ? curMinutes : -1,
      showMinuteSubDot: mode === "minute" && curMinutes % 5 !== 0,
    };
  }

  if (mode === "hour") {
    const snappedHour12 = Math.round(normalizedDeg / 30) % 12 || 12;
    const curPm = current.getHours() >= 12;
    const nextHour24 = (snappedHour12 % 12) + (curPm ? 12 : 0);

    if (nextHour24 === current.getHours()) {
      const h12 = current.getHours() % 12 || 12;
      return {
        changed: false,
        nextMs: epochMs,
        hours12: h12,
        minutes: current.getMinutes(),
        activeDialValue: h12,
        showMinuteSubDot: false,
      };
    }

    current.setHours(nextHour24);
    const actualHours12 = current.getHours() % 12 || 12;
    const actualMinutes = current.getMinutes();
    return {
      changed: true,
      nextMs: current.getTime(),
      hours12: actualHours12,
      minutes: actualMinutes,
      activeDialValue: actualHours12,
      showMinuteSubDot: false,
    };
  }

  const snappedMinute = Math.round(normalizedDeg / 6) % 60;
  if (snappedMinute === current.getMinutes()) {
    const curMin = current.getMinutes();
    return {
      changed: false,
      nextMs: epochMs,
      hours12: current.getHours() % 12 || 12,
      minutes: curMin,
      activeDialValue: curMin % 5 === 0 ? curMin : -1,
      showMinuteSubDot: curMin % 5 !== 0,
    };
  }

  current.setMinutes(snappedMinute);
  const actualHours12 = current.getHours() % 12 || 12;
  const actualMinutes = current.getMinutes();
  return {
    changed: true,
    nextMs: current.getTime(),
    hours12: actualHours12,
    minutes: actualMinutes,
    activeDialValue: actualMinutes % 5 === 0 ? actualMinutes : -1,
    showMinuteSubDot: actualMinutes % 5 !== 0,
  };
}
