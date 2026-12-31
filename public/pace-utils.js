/*
 * Pure pace maths for Pace Buddy. No DOM access, so the same file is loaded
 * by the page (as window.PaceBuddy) and by the Node unit tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PaceBuddy = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const METERS_PER_MILE = 1609.344;
  const METERS_PER_KM = 1000;

  // Null-prototype so lookups like "constructor" can never match.
  const DISTANCE_UNITS = Object.freeze(
    Object.assign(Object.create(null), {
      meters: 1,
      km: METERS_PER_KM,
      miles: METERS_PER_MILE,
    })
  );

  const LIMITS = Object.freeze({
    MIN_DISTANCE_METERS: 1,
    MAX_DISTANCE_METERS: 1000000, // 1,000 km
    MAX_HOURS: 99,
    MAX_MINUTES: 59,
    MAX_SECONDS: 59,
    MAX_SPLIT_ROWS: 200,
  });

  // Plain decimals only: no signs, exponents, hex, or "Infinity".
  const DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  const WHOLE = /^\d+$/;
  const MAX_INPUT_LENGTH = 16;

  const isUnit = (unit) => typeof unit === "string" && unit in DISTANCE_UNITS;

  const isPositiveFinite = (value) =>
    typeof value === "number" && Number.isFinite(value) && value > 0;

  /**
   * Validate a distance typed by the user.
   * Returns { meters } or { error } where error is one of
   * "empty" | "invalid" | "too-small" | "too-large".
   */
  const parseDistance = (raw, unit = "meters") => {
    if (!isUnit(unit)) {
      return { error: "invalid" };
    }

    const text = typeof raw === "number" ? String(raw) : raw;
    if (typeof text !== "string") {
      return { error: "invalid" };
    }

    const trimmed = text.trim();
    if (!trimmed) {
      return { error: "empty" };
    }
    if (trimmed.length > MAX_INPUT_LENGTH || !DECIMAL.test(trimmed)) {
      return { error: "invalid" };
    }

    const meters = Number(trimmed) * DISTANCE_UNITS[unit];
    if (!Number.isFinite(meters)) {
      return { error: "invalid" };
    }
    if (meters < LIMITS.MIN_DISTANCE_METERS) {
      return { error: "too-small" };
    }
    if (meters > LIMITS.MAX_DISTANCE_METERS) {
      return { error: "too-large" };
    }
    return { meters };
  };

  /**
   * Validate a duration typed into separate hours / minutes / seconds fields.
   * Blank fields count as zero. Returns { seconds } or { error } where error
   * is one of "empty" | "invalid" | "zero".
   */
  const parseDuration = (parts) => {
    const fields = [
      { raw: parts && parts.hours, max: LIMITS.MAX_HOURS, weight: 3600 },
      { raw: parts && parts.minutes, max: LIMITS.MAX_MINUTES, weight: 60 },
      { raw: parts && parts.seconds, max: LIMITS.MAX_SECONDS, weight: 1 },
    ];

    let total = 0;
    let anyFilled = false;

    for (const { raw, max, weight } of fields) {
      const text = raw === undefined || raw === null ? "" : raw;
      if (typeof text !== "string") {
        return { error: "invalid" };
      }

      const trimmed = text.trim();
      if (!trimmed) {
        continue;
      }
      anyFilled = true;

      if (trimmed.length > MAX_INPUT_LENGTH || !WHOLE.test(trimmed)) {
        return { error: "invalid" };
      }
      const value = Number(trimmed);
      if (value > max) {
        return { error: "invalid" };
      }
      total += value * weight;
    }

    if (!anyFilled) {
      return { error: "empty" };
    }
    if (total <= 0) {
      return { error: "zero" };
    }
    return { seconds: total };
  };

  /** Format seconds as m:ss, or h:mm:ss once it reaches an hour. */
  const formatTime = (totalSeconds) => {
    if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
      return "--:--";
    }

    const rounded = Math.round(totalSeconds);
    const hours = Math.floor(rounded / 3600);
    const minutes = Math.floor((rounded % 3600) / 60);
    const seconds = String(rounded % 60).padStart(2, "0");

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`;
    }
    return `${minutes}:${seconds}`;
  };

  /** Pace for a run of `meters` completed in `totalSeconds`. */
  const calculatePace = (meters, totalSeconds) => {
    if (!isPositiveFinite(meters) || !isPositiveFinite(totalSeconds)) {
      return null;
    }

    return {
      meters,
      totalSeconds,
      secondsPerMile: (totalSeconds * METERS_PER_MILE) / meters,
      secondsPerKm: (totalSeconds * METERS_PER_KM) / meters,
    };
  };

  /** Finish time for `meters` run at `paceSeconds` per `paceUnit` (miles | km). */
  const calculateFinishTime = (meters, paceSeconds, paceUnit) => {
    if (
      !isPositiveFinite(meters) ||
      !isPositiveFinite(paceSeconds) ||
      (paceUnit !== "miles" && paceUnit !== "km")
    ) {
      return null;
    }

    return calculatePace(
      meters,
      (paceSeconds * meters) / DISTANCE_UNITS[paceUnit]
    );
  };

  /**
   * Even-pace splits: cumulative time at each whole mile or km, plus a final
   * row for any leftover partial distance. Capped at LIMITS.MAX_SPLIT_ROWS.
   */
  const buildSplits = (meters, totalSeconds, splitUnit) => {
    if (
      !isPositiveFinite(meters) ||
      !isPositiveFinite(totalSeconds) ||
      (splitUnit !== "miles" && splitUnit !== "km")
    ) {
      return null;
    }

    const totalUnits = meters / DISTANCE_UNITS[splitUnit];
    const secondsPerUnit = totalSeconds / totalUnits;
    // Tolerance so 5000 m is exactly 5 km splits despite float division.
    const wholeUnits = Math.floor(totalUnits + 1e-9);
    const hasPartial = totalUnits - wholeUnits > 1e-9;
    const rowCount = wholeUnits + (hasPartial ? 1 : 0);
    const shown = Math.min(rowCount, LIMITS.MAX_SPLIT_ROWS);

    const rows = [];
    for (let index = 1; index <= shown; index += 1) {
      const isPartialRow = hasPartial && index === rowCount;
      rows.push({
        distance: isPartialRow ? totalUnits : index,
        seconds: isPartialRow ? totalSeconds : index * secondsPerUnit,
        partial: isPartialRow,
      });
    }

    return { unit: splitUnit, rows, totalRows: rowCount, truncated: shown < rowCount };
  };

  return Object.freeze({
    METERS_PER_MILE,
    METERS_PER_KM,
    DISTANCE_UNITS,
    LIMITS,
    isUnit,
    parseDistance,
    parseDuration,
    formatTime,
    calculatePace,
    calculateFinishTime,
    buildSplits,
  });
});
