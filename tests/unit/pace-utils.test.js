const test = require("node:test");
const assert = require("node:assert/strict");

const {
  METERS_PER_MILE,
  LIMITS,
  isUnit,
  parseDistance,
  parseDuration,
  formatTime,
  calculatePace,
  calculateFinishTime,
  buildSplits,
} = require("../../public/pace-utils.js");

test("parseDistance converts each unit to meters", () => {
  assert.deepEqual(parseDistance("5000", "meters"), { meters: 5000 });
  assert.deepEqual(parseDistance("5", "km"), { meters: 5000 });
  assert.deepEqual(parseDistance("1", "miles"), { meters: METERS_PER_MILE });
  assert.deepEqual(parseDistance(" 3.1 ", "miles"), {
    meters: 3.1 * METERS_PER_MILE,
  });
  assert.deepEqual(parseDistance(".5", "km"), { meters: 500 });
  assert.deepEqual(parseDistance(400), { meters: 400 });
});

test("parseDistance reports why a value was rejected", () => {
  assert.deepEqual(parseDistance("", "meters"), { error: "empty" });
  assert.deepEqual(parseDistance("   ", "meters"), { error: "empty" });
  assert.deepEqual(parseDistance("0", "meters"), { error: "too-small" });
  assert.deepEqual(parseDistance("0.5", "meters"), { error: "too-small" });
  assert.deepEqual(parseDistance("1000001", "meters"), { error: "too-large" });
  assert.deepEqual(parseDistance("1001", "km"), { error: "too-large" });
});

test("parseDistance accepts the exact limits", () => {
  assert.deepEqual(parseDistance("1", "meters"), {
    meters: LIMITS.MIN_DISTANCE_METERS,
  });
  assert.deepEqual(parseDistance("1000", "km"), {
    meters: LIMITS.MAX_DISTANCE_METERS,
  });
});

test("parseDistance only accepts plain decimal numbers", () => {
  for (const value of [
    "abc",
    "-5",
    "+5",
    "1e5",
    "0x10",
    "Infinity",
    "NaN",
    "5,000",
    "1.2.3",
    "5 km",
    "<b>5</b>",
    "9".repeat(400),
  ]) {
    assert.deepEqual(parseDistance(value, "meters"), { error: "invalid" }, value);
  }
  assert.deepEqual(parseDistance(null, "meters"), { error: "invalid" });
  assert.deepEqual(parseDistance({}, "meters"), { error: "invalid" });
  assert.deepEqual(parseDistance(Infinity, "meters"), { error: "invalid" });
});

test("units are matched exactly, never via inherited object properties", () => {
  assert.equal(isUnit("km"), true);
  for (const unit of ["furlongs", "constructor", "__proto__", "toString", "", null]) {
    assert.equal(isUnit(unit), false, String(unit));
    assert.deepEqual(parseDistance("5", unit), { error: "invalid" });
  }
});

test("parseDuration adds hours, minutes and seconds", () => {
  assert.deepEqual(parseDuration({ hours: "1", minutes: "05", seconds: "30" }), {
    seconds: 3930,
  });
  assert.deepEqual(parseDuration({ hours: "", minutes: "25", seconds: "" }), {
    seconds: 1500,
  });
  assert.deepEqual(parseDuration({ minutes: "8", seconds: "3" }), {
    seconds: 483,
  });
  assert.deepEqual(parseDuration({ hours: "99", minutes: "59", seconds: "59" }), {
    seconds: 359999,
  });
});

test("parseDuration reports why a value was rejected", () => {
  assert.deepEqual(parseDuration({ hours: "", minutes: "", seconds: "" }), {
    error: "empty",
  });
  assert.deepEqual(parseDuration({}), { error: "empty" });
  assert.deepEqual(parseDuration(undefined), { error: "empty" });
  assert.deepEqual(parseDuration({ minutes: "0", seconds: "00" }), {
    error: "zero",
  });

  for (const parts of [
    { minutes: "60" },
    { seconds: "75" },
    { hours: "100" },
    { minutes: "1.5" },
    { minutes: "-1" },
    { seconds: "1e1" },
    { seconds: "abc" },
    { seconds: 30 },
  ]) {
    assert.deepEqual(parseDuration(parts), { error: "invalid" }, JSON.stringify(parts));
  }
});

test("formatTime rolls over to hours and rounds to the second", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(483), "8:03");
  assert.equal(formatTime(4530), "1:15:30");
  assert.equal(formatTime(59.6), "1:00");
  assert.equal(formatTime(3599.5), "1:00:00");
});

test("formatTime never prints NaN or negative times", () => {
  assert.equal(formatTime(NaN), "--:--");
  assert.equal(formatTime(Infinity), "--:--");
  assert.equal(formatTime(-5), "--:--");
});

test("calculatePace returns known paces for 5K in 25:00", () => {
  const result = calculatePace(5000, 1500);
  assert.equal(formatTime(result.secondsPerMile), "8:03");
  assert.equal(formatTime(result.secondsPerKm), "5:00");
  assert.equal(result.meters, 5000);
  assert.equal(result.totalSeconds, 1500);
});

test("calculatePace: one exact mile in 8:00 is an 8:00 mile", () => {
  const result = calculatePace(METERS_PER_MILE, 480);
  assert.equal(result.secondsPerMile, 480);
});

test("calculatePace rejects non-positive and non-numeric input", () => {
  assert.equal(calculatePace(0, 1500), null);
  assert.equal(calculatePace(5000, 0), null);
  assert.equal(calculatePace(-1, 1500), null);
  assert.equal(calculatePace("5000", 1500), null);
  assert.equal(calculatePace(5000, NaN), null);
  assert.equal(calculatePace(Infinity, 1500), null);
});

test("calculateFinishTime is the inverse of calculatePace", () => {
  const perKm = calculateFinishTime(5000, 300, "km");
  assert.equal(perKm.totalSeconds, 1500);
  assert.equal(formatTime(perKm.secondsPerMile), "8:03");

  const marathon = calculateFinishTime(42195, 480, "miles");
  assert.equal(formatTime(marathon.totalSeconds), "3:29:45");
  assert.ok(Math.abs(marathon.secondsPerMile - 480) < 1e-9);
});

test("calculateFinishTime rejects bad input", () => {
  assert.equal(calculateFinishTime(5000, 300, "meters"), null);
  assert.equal(calculateFinishTime(5000, 300, "constructor"), null);
  assert.equal(calculateFinishTime(5000, 0, "km"), null);
  assert.equal(calculateFinishTime(0, 300, "km"), null);
});

test("buildSplits gives one row per whole unit for an exact distance", () => {
  const splits = buildSplits(5000, 1500, "km");
  assert.equal(splits.truncated, false);
  assert.deepEqual(
    splits.rows.map((row) => [row.distance, formatTime(row.seconds)]),
    [
      [1, "5:00"],
      [2, "10:00"],
      [3, "15:00"],
      [4, "20:00"],
      [5, "25:00"],
    ]
  );
});

test("buildSplits ends with a partial row at the full time", () => {
  const splits = buildSplits(5000, 1500, "miles");
  assert.equal(splits.rows.length, 4);
  assert.equal(formatTime(splits.rows[0].seconds), "8:03");

  const last = splits.rows[3];
  assert.equal(last.partial, true);
  assert.equal(last.distance.toFixed(2), "3.11");
  assert.equal(last.seconds, 1500);
});

test("buildSplits handles a distance shorter than one unit", () => {
  const splits = buildSplits(400, 90, "km");
  assert.equal(splits.rows.length, 1);
  assert.equal(splits.rows[0].partial, true);
  assert.equal(splits.rows[0].seconds, 90);
});

test("buildSplits caps the number of rows", () => {
  const splits = buildSplits(LIMITS.MAX_DISTANCE_METERS, 360000, "km");
  assert.equal(splits.rows.length, LIMITS.MAX_SPLIT_ROWS);
  assert.equal(splits.totalRows, 1000);
  assert.equal(splits.truncated, true);
});

test("buildSplits rejects bad input", () => {
  assert.equal(buildSplits(5000, 1500, "meters"), null);
  assert.equal(buildSplits(0, 1500, "km"), null);
  assert.equal(buildSplits(5000, NaN, "km"), null);
});
