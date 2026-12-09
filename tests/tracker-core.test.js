"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  DUE_SOON_DAYS,
  addMonths,
  buildCalendar,
  daysInMonth,
  dueDateFor,
  escapeIcsText,
  formatIcsDate,
  isStoredItem,
  isoFromMs,
  isoToday,
  parseDateOnly,
  plural,
  statusFor,
  todayUTC,
  validateValues,
} = require("../tracker-core.js");

function ms(value) {
  const result = parseDateOnly(value);
  assert.notEqual(result, null, `Test fixture is not a valid date: ${value}`);
  return result;
}

function makeItem(overrides = {}) {
  return {
    id: "test-item",
    name: "Test item",
    type: "watch",
    lastService: "2024-03-01",
    intervalMonths: 24,
    notes: "",
    ...overrides,
  };
}

function makeValues(overrides = {}) {
  return {
    name: "Olympus OM-1",
    type: "camera",
    lastService: "2024-03-01",
    intervalMonths: 24,
    notes: "",
    ...overrides,
  };
}

test("parseDateOnly accepts real dates and rejects malformed or impossible ones", () => {
  assert.equal(parseDateOnly("2024-02-29"), Date.UTC(2024, 1, 29));
  assert.equal(parseDateOnly("2023-02-29"), null);
  assert.equal(parseDateOnly("2024-13-01"), null);
  assert.equal(parseDateOnly("2024-04-31"), null);
  assert.equal(parseDateOnly("2024-3-01"), null);
  assert.equal(parseDateOnly(""), null);
  assert.equal(parseDateOnly(null), null);
});

test("addMonths clamps month-end dates instead of rolling into the next month", () => {
  assert.equal(isoFromMs(addMonths(ms("2024-01-31"), 1)), "2024-02-29");
  assert.equal(isoFromMs(addMonths(ms("2023-01-31"), 1)), "2023-02-28");
  assert.equal(isoFromMs(addMonths(ms("2024-12-31"), 2)), "2025-02-28");
  assert.equal(isoFromMs(addMonths(ms("2024-03-01"), 24)), "2026-03-01");
});

test("daysInMonth handles leap years", () => {
  assert.equal(daysInMonth(2024, 1), 29);
  assert.equal(daysInMonth(2023, 1), 28);
  assert.equal(daysInMonth(2024, 11), 31);
});

test("dueDateFor applies the interval to the last service date", () => {
  assert.equal(
    dueDateFor(makeItem({ lastService: "2024-01-31", intervalMonths: 1 })),
    ms("2024-02-29")
  );
  assert.equal(
    dueDateFor(makeItem({ lastService: "2024-03-01", intervalMonths: 24 })),
    ms("2026-03-01")
  );
});

test("statusFor marks a due date of today as due soon", () => {
  const info = statusFor(makeItem({ lastService: "2024-03-01" }), ms("2026-03-01"));
  assert.equal(info.status, "soon");
  assert.equal(info.label, "Due soon");
  assert.equal(info.detail, "Due today");
  assert.equal(info.days, 0);
});

test("statusFor uses a 30-day due-soon window", () => {
  assert.equal(DUE_SOON_DAYS, 30);

  const thirtyDays = statusFor(makeItem({ lastService: "2024-03-31" }), ms("2026-03-01"));
  assert.equal(thirtyDays.status, "soon");
  assert.equal(thirtyDays.detail, "Due in 30 days");
  assert.equal(thirtyDays.days, 30);

  const thirtyOneDays = statusFor(makeItem({ lastService: "2024-04-01" }), ms("2026-03-01"));
  assert.equal(thirtyOneDays.status, "ok");
  assert.equal(thirtyOneDays.detail, "Due in 31 days");
  assert.equal(thirtyOneDays.days, 31);
});

test("statusFor counts overdue days", () => {
  const oneDay = statusFor(makeItem({ lastService: "2024-02-28" }), ms("2026-03-01"));
  assert.equal(oneDay.status, "overdue");
  assert.equal(oneDay.detail, "1 day overdue");
  assert.equal(oneDay.days, -1);

  const twoDays = statusFor(makeItem({ lastService: "2024-02-27" }), ms("2026-03-01"));
  assert.equal(twoDays.status, "overdue");
  assert.equal(twoDays.detail, "2 days overdue");
  assert.equal(twoDays.days, -2);
});

test("statusFor returns a safe unknown state for an invalid date", () => {
  const info = statusFor(makeItem({ lastService: "2024-02-30" }), ms("2026-03-01"));
  assert.equal(info.status, "unknown");
  assert.equal(info.label, "Check date");
  assert.equal(Number.isNaN(info.due), true);
  assert.equal(Number.isNaN(info.days), true);
});

test("validateValues accepts a complete, valid item", () => {
  assert.deepEqual(validateValues(makeValues(), ms("2026-03-01")), {});
});

test("validateValues rejects empty names and future service dates", () => {
  const today = ms("2026-03-01");
  assert.deepEqual(validateValues(makeValues({ name: "   " }), today), {
    name: "Enter a name for this piece.",
  });
  assert.deepEqual(validateValues(makeValues({ lastService: "2026-03-02" }), today), {
    lastService: "The last service date cannot be in the future.",
  });
});

test("validateValues rejects empty and impossible dates", () => {
  const today = ms("2026-03-01");
  assert.deepEqual(validateValues(makeValues({ lastService: "" }), today), {
    lastService: "Choose the last service date.",
  });
  assert.deepEqual(validateValues(makeValues({ lastService: "2024-02-30" }), today), {
    lastService: "Enter a valid calendar date.",
  });
});

test("validateValues rejects non-integer and out-of-range intervals", () => {
  const today = ms("2026-03-01");
  for (const intervalMonths of [NaN, 1.5, 0, 121]) {
    const errors = validateValues(makeValues({ intervalMonths }), today);
    assert.ok(errors.interval, `Expected an interval error for ${intervalMonths}`);
  }

  assert.deepEqual(validateValues(makeValues({ intervalMonths: NaN }), today), {
    interval: "Use a whole number of months.",
  });
  assert.deepEqual(validateValues(makeValues({ intervalMonths: 0 }), today), {
    interval: "Use an interval from 1 to 120 months.",
  });
});

test("isStoredItem accepts valid saved rows and filters bad ones", () => {
  assert.equal(isStoredItem(makeItem()), true);
  assert.equal(isStoredItem(makeItem({ name: "   " })), false);
  assert.equal(isStoredItem(makeItem({ type: "clock" })), false);
  assert.equal(isStoredItem(makeItem({ lastService: "2024-02-30" })), false);
  assert.equal(isStoredItem(makeItem({ intervalMonths: 0 })), false);
  assert.equal(isStoredItem(makeItem({ intervalMonths: 121 })), false);
  assert.equal(isStoredItem(makeItem({ intervalMonths: 24.5 })), false);
  assert.equal(isStoredItem(null), false);
});

test("plural chooses singular and plural labels", () => {
  assert.equal(plural(1, "day"), "day");
  assert.equal(plural(2, "day"), "days");
  assert.equal(plural(1, "item"), "item");
  assert.equal(plural(3, "item"), "items");
});

test("isoFromMs and isoToday use UTC calendar dates", () => {
  assert.equal(isoFromMs(Date.UTC(2024, 0, 5)), "2024-01-05");
  assert.equal(isoFromMs(Date.UTC(2024, 11, 31)), "2024-12-31");
  assert.equal(todayUTC(new Date(2026, 2, 1, 23, 30)), Date.UTC(2026, 2, 1));
  assert.equal(isoToday(new Date(2026, 2, 1, 23, 30)), "2026-03-01");
});

test("escapeIcsText escapes calendars delimiters and newlines", () => {
  assert.equal(escapeIcsText("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
});

test("formatIcsDate writes UTC dates as YYYYMMDD", () => {
  assert.equal(formatIcsDate(ms("2024-03-01")), "20240301");
  assert.equal(formatIcsDate(ms("2026-12-09")), "20261209");
});

test("buildCalendar emits sorted all-day events with the expected fields", () => {
  const now = new Date(Date.UTC(2026, 2, 1, 12, 0, 0));
  const calendar = buildCalendar(
    [
      makeItem({
        id: "camera-1",
        name: "Olympus OM-1",
        type: "camera",
        lastService: "2024-04-01",
        notes: "Light seals replaced.",
      }),
      makeItem({
        id: "watch-1",
        name: "Brass field watch",
        type: "watch",
        lastService: "2024-03-01",
        notes: "Hand-wound.",
      }),
    ],
    { now }
  );

  assert.match(calendar, /^BEGIN:VCALENDAR\r\n/);
  assert.match(calendar, /END:VCALENDAR\r\n$/);
  assert.match(calendar, /DTSTAMP:20260301T120000Z\r\n/);
  assert.equal((calendar.match(/BEGIN:VEVENT/g) || []).length, 2);

  const watchIndex = calendar.indexOf("SUMMARY:Service: Brass field watch");
  const cameraIndex = calendar.indexOf("SUMMARY:Service: Olympus OM-1");
  assert.ok(watchIndex > -1);
  assert.ok(cameraIndex > watchIndex, "Events should be sorted by due date");

  assert.match(calendar, /UID:watch-1-20260301@bench-book\.local/);
  assert.match(calendar, /DTSTART;VALUE=DATE:20260301\r\n/);
  assert.match(calendar, /DTEND;VALUE=DATE:20260302\r\n/);
  assert.match(calendar, /DTSTART;VALUE=DATE:20260401\r\n/);
  assert.match(calendar, /DTEND;VALUE=DATE:20260402\r\n/);
  assert.match(calendar, /CATEGORIES:Watch/);
  assert.match(calendar, /CATEGORIES:Camera/);

  const unfolded = calendar.replace(/\r\n /g, "");
  assert.match(unfolded, /DESCRIPTION:.*Last service: 2024-03-01/);
  assert.match(unfolded, /DESCRIPTION:.*Interval: 24 months/);
});

test("buildCalendar escapes user text and keeps every folded line under 76 octets", () => {
  const now = new Date(Date.UTC(2026, 2, 1, 12, 0, 0));
  const calendar = buildCalendar(
    [
      makeItem({
        id: "escape",
        name: "Smith, Jones; Ltd\\Co",
        notes: "First line\nSecond line",
      }),
    ],
    { now }
  );
  const unfolded = calendar.replace(/\r\n /g, "");
  const encoder = new TextEncoder();

  assert.match(unfolded, /SUMMARY:Service: Smith\\, Jones\\; Ltd\\\\Co/);
  assert.match(unfolded, /DESCRIPTION:.*First line\\nSecond line/);
  for (const line of calendar.split("\r\n")) {
    assert.ok(
      encoder.encode(line).length <= 75,
      `Calendar line exceeds 75 octets: ${line}`
    );
  }
  assert.ok(calendar.includes("\r\n "), "Expected at least one folded line");
});

test("buildCalendar skips invalid dates and still returns a valid empty calendar", () => {
  const now = new Date(Date.UTC(2026, 2, 1, 12, 0, 0));
  const invalid = buildCalendar([makeItem({ lastService: "2024-02-30" })], { now });
  const empty = buildCalendar([], { now });

  assert.equal((invalid.match(/BEGIN:VEVENT/g) || []).length, 0);
  assert.match(invalid, /BEGIN:VCALENDAR/);
  assert.match(invalid, /END:VCALENDAR/);
  assert.equal(empty.includes("BEGIN:VEVENT"), false);
  assert.match(empty, /END:VCALENDAR\r\n$/);
});
