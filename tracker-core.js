// Bench Book pure logic. Loaded as a classic script in the browser and
// required directly by the Node test runner. No dependencies.
(function (root) {
  "use strict";

  const DUE_SOON_DAYS = 30;
  const DAY_MS = 24 * 60 * 60 * 1000;

  function todayUTC(now = new Date()) {
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function isoToday(now = new Date()) {
    return isoFromMs(todayUTC(now));
  }

  function isoFromMs(milliseconds) {
    const date = new Date(milliseconds);
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }

  function parseDateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date.getTime();
  }

  function addMonths(milliseconds, months) {
    const date = new Date(milliseconds);
    const totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
    const year = Math.floor(totalMonths / 12);
    const monthIndex = totalMonths % 12;
    const day = Math.min(date.getUTCDate(), daysInMonth(year, monthIndex));
    return Date.UTC(year, monthIndex, day);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function dueDateFor(item) {
    const lastService = parseDateOnly(item.lastService);
    if (lastService === null) return null;
    return addMonths(lastService, item.intervalMonths);
  }

  function statusFor(item, today = todayUTC()) {
    const due = dueDateFor(item);
    if (due === null) {
      return {
        status: "unknown",
        label: "Check date",
        detail: "The last service date is invalid.",
        due: NaN,
        days: NaN,
      };
    }

    const days = Math.round((due - today) / DAY_MS);

    if (days < 0) {
      return {
        status: "overdue",
        label: "Overdue",
        detail: days === -1 ? "1 day overdue" : `${Math.abs(days)} days overdue`,
        due,
        days,
      };
    }

    if (days <= DUE_SOON_DAYS) {
      return {
        status: "soon",
        label: "Due soon",
        detail: days === 0 ? "Due today" : `Due in ${days} ${plural(days, "day")}`,
        due,
        days,
      };
    }

    return {
      status: "ok",
      label: "OK",
      detail: `Due in ${days} ${plural(days, "day")}`,
      due,
      days,
    };
  }

  function escapeIcsText(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  function formatIcsDate(milliseconds) {
    const date = new Date(milliseconds);
    return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
  }

  function formatIcsDateTime(date) {
    return (
      `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
      `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    );
  }

  function foldIcsLine(line) {
    const encoder = new TextEncoder();
    const parts = [];
    let current = "";
    let bytes = 0;

    for (const character of line) {
      const characterBytes = encoder.encode(character).length;
      if (bytes + characterBytes > 75) {
        parts.push(current);
        current = ` ${character}`;
        bytes = 1 + characterBytes;
      } else {
        current += character;
        bytes += characterBytes;
      }
    }

    parts.push(current);
    return parts.join("\r\n");
  }

  function buildCalendar(items, options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const stamp = formatIcsDateTime(now);
    const eventLines = items
      .map((item) => ({ item, due: dueDateFor(item) }))
      .filter(({ due }) => due !== null)
      .sort((a, b) => a.due - b.due || a.item.name.localeCompare(b.item.name))
      .flatMap(({ item, due }) => buildCalendarEvent(item, due, stamp));

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Bench Book//Service Tracker//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeIcsText(options.calendarName || "Bench Book service due dates")}`,
      ...eventLines,
      "END:VCALENDAR",
    ];

    return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
  }

  function buildCalendarEvent(item, due, stamp) {
    const safeId = String(item.id || "item").replace(/[^A-Za-z0-9._-]/g, "-");
    const description = [
      "Bench Book service reminder.",
      `Type: ${item.type === "watch" ? "Watch" : "Camera"}`,
      `Last service: ${item.lastService}`,
      `Interval: ${item.intervalMonths} ${plural(item.intervalMonths, "month")}`,
      item.notes ? `Note: ${item.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    return [
      "BEGIN:VEVENT",
      `UID:${safeId}-${formatIcsDate(due)}@bench-book.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${formatIcsDate(due)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(due + DAY_MS)}`,
      `SUMMARY:${escapeIcsText(`Service: ${item.name}`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `CATEGORIES:${item.type === "watch" ? "Watch" : "Camera"}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ];
  }

  function validateValues(values, today = todayUTC()) {
    const errors = {};
    const name = typeof values.name === "string" ? values.name.trim() : "";

    if (!name) {
      errors.name = "Enter a name for this piece.";
    } else if (name.length > 60) {
      errors.name = "Keep the name to 60 characters or fewer.";
    }

    const lastService = parseDateOnly(values.lastService);
    if (!values.lastService) {
      errors.lastService = "Choose the last service date.";
    } else if (!lastService) {
      errors.lastService = "Enter a valid calendar date.";
    } else if (lastService > today) {
      errors.lastService = "The last service date cannot be in the future.";
    }

    if (!Number.isFinite(values.intervalMonths) || !Number.isInteger(values.intervalMonths)) {
      errors.interval = "Use a whole number of months.";
    } else if (values.intervalMonths < 1 || values.intervalMonths > 120) {
      errors.interval = "Use an interval from 1 to 120 months.";
    }

    return errors;
  }

  function isStoredItem(item) {
    return Boolean(
      item &&
        typeof item === "object" &&
        typeof item.name === "string" &&
        item.name.trim().length > 0 &&
        item.name.trim().length <= 60 &&
        (item.type === "watch" || item.type === "camera") &&
        typeof item.lastService === "string" &&
        parseDateOnly(item.lastService) !== null &&
        Number.isInteger(item.intervalMonths) &&
        item.intervalMonths >= 1 &&
        item.intervalMonths <= 120
    );
  }

  function plural(count, singular, pluralForm) {
    return count === 1 ? singular : pluralForm || `${singular}s`;
  }

  function pad(number) {
    return String(number).padStart(2, "0");
  }

  const api = {
    DAY_MS,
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
  };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.BenchBookCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
