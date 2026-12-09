// Bench Book — local service tracker. No dependencies, no network calls.
(() => {
  "use strict";

  const {
    DAY_MS,
    addMonths,
    buildCalendar,
    dueDateFor,
    isStoredItem,
    isoFromMs,
    isoToday,
    parseDateOnly,
    plural,
    statusFor,
    todayUTC,
    validateValues,
  } = window.BenchBookCore;

  const STORAGE_KEY = "bench-book-items-v1";
  const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  const form = document.getElementById("gear-form");
  const nameInput = document.getElementById("gear-name");
  const typeInput = document.getElementById("gear-type");
  const lastServiceInput = document.getElementById("last-service");
  const intervalInput = document.getElementById("interval");
  const notesInput = document.getElementById("notes");
  const loadExamplesButton = document.getElementById("load-examples");
  const exportCalendarButton = document.getElementById("export-calendar");
  const formStatus = document.getElementById("form-status");
  const gearList = document.getElementById("gear-list");
  const emptyState = document.getElementById("empty-state");
  const listStatus = document.getElementById("list-status");
  const summaryTotal = document.getElementById("summary-total");
  const summaryOverdue = document.getElementById("summary-overdue");
  const summarySoon = document.getElementById("summary-soon");
  const filterButtons = Array.from(document.querySelectorAll(".filters button"));

  const fieldInputs = {
    name: nameInput,
    lastService: lastServiceInput,
    interval: intervalInput,
  };

  const fieldErrors = {
    name: document.getElementById("name-error"),
    lastService: document.getElementById("last-service-error"),
    interval: document.getElementById("interval-error"),
  };

  const state = {
    items: [],
    filter: "all",
  };

  init();

  function init() {
    lastServiceInput.max = isoToday();
    state.items = loadItems();
    bindEvents();
    render();
  }

  function bindEvents() {
    form.addEventListener("submit", handleSubmit);
    loadExamplesButton.addEventListener("click", handleLoadExamples);
    exportCalendarButton.addEventListener("click", handleExportCalendar);
    gearList.addEventListener("click", handleListClick);

    for (const button of filterButtons) {
      button.addEventListener("click", () => {
        state.filter = button.dataset.filter;
        render();
      });
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    clearErrors();

    const values = readForm();
    const errors = validateValues(values);
    if (Object.keys(errors).length > 0) {
      showErrors(errors);
      setFormStatus("Check the highlighted fields and try again.", true);
      const firstInvalid = ["name", "lastService", "interval"].find((key) => errors[key]);
      if (firstInvalid) fieldInputs[firstInvalid].focus();
      return;
    }

    const item = {
      id: makeId(),
      name: values.name,
      type: values.type,
      lastService: values.lastService,
      intervalMonths: values.intervalMonths,
      notes: values.notes,
    };

    state.items.push(item);
    const saved = saveItems();
    form.reset();
    lastServiceInput.max = isoToday();
    render();
    setFormStatus(
      saved
        ? `Added ${item.name}. Next due ${formatDate(dueDateFor(item))}.`
        : `${item.name} was added for this session, but this browser could not save it.`,
      !saved
    );
    nameInput.focus();
  }

  function handleListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const item = state.items.find((candidate) => candidate.id === button.dataset.id);
    if (!item) return;

    if (button.dataset.action === "service") {
      markServiced(item);
    } else if (button.dataset.action === "remove") {
      removeItem(item);
    }
  }

  function markServiced(item) {
    item.lastService = isoToday();
    const saved = saveItems();
    render();
    setFormStatus(
      saved
        ? `Logged today's service for ${item.name}. Next due ${formatDate(dueDateFor(item))}.`
        : `Service for ${item.name} was logged for this session, but this browser could not save it.`,
      !saved
    );
    focusAction(item.id, "service");
  }

  function removeItem(item) {
    if (!window.confirm(`Remove "${item.name}" from the bench?`)) return;

    state.items = state.items.filter((candidate) => candidate.id !== item.id);
    const saved = saveItems();
    render();
    setFormStatus(
      saved ? `Removed ${item.name}.` : `${item.name} was removed for this session, but this browser could not save it.`,
      !saved
    );

    const nextAction = gearList.querySelector('button[data-action="service"]');
    (nextAction || nameInput).focus();
  }

  function handleLoadExamples() {
    if (state.items.length > 0 && !window.confirm("Add three example items to your bench?")) {
      return;
    }

    const samples = createSamples();
    state.items.push(...samples);
    const saved = saveItems();
    render();
    setFormStatus(
      saved
        ? `Added ${samples.length} examples. Try the filters, or mark one serviced.`
        : `Examples were added for this session, but this browser could not save them.`,
      !saved
    );
  }

  function handleExportCalendar() {
    if (state.items.length === 0) {
      setFormStatus("Add gear before exporting a calendar.", true);
      return;
    }

    try {
      if (typeof URL.createObjectURL !== "function") {
        throw new Error("Object URLs are not supported.");
      }

      const calendar = buildCalendar(state.items, { now: new Date() });
      const blob = new Blob([calendar], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const filename = `bench-book-${isoToday()}.ics`;
      const link = document.createElement("a");

      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setFormStatus(
        `Exported ${state.items.length} ${plural(state.items.length, "service reminder")} to ${filename}.`
      );
    } catch {
      setFormStatus("This browser could not create the calendar file.", true);
    }
  }

  function readForm() {
    return {
      name: nameInput.value.trim(),
      type: typeInput.value,
      lastService: lastServiceInput.value,
      intervalMonths: intervalInput.value.trim() === "" ? NaN : Number(intervalInput.value),
      notes: notesInput.value.trim(),
    };
  }

  function showErrors(errors) {
    for (const key of Object.keys(fieldErrors)) {
      setFieldError(key, errors[key] || "");
    }
  }

  function clearErrors() {
    for (const key of Object.keys(fieldErrors)) {
      setFieldError(key, "");
    }
  }

  function setFieldError(key, message) {
    const input = fieldInputs[key];
    const error = fieldErrors[key];
    if (!input || !error) return;

    if (message) {
      error.textContent = message;
      error.hidden = false;
      input.setAttribute("aria-invalid", "true");
    } else {
      error.textContent = "";
      error.hidden = true;
      input.removeAttribute("aria-invalid");
    }
  }

  function setFormStatus(message, isError) {
    formStatus.textContent = message;
    formStatus.classList.toggle("is-error", Boolean(isError));
  }

  function loadItems() {
    let raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      setFormStatus("This browser is blocking local storage. Items will last only for this session.", true);
      return [];
    }

    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("Saved bench is not a list.");

      const valid = parsed.filter(isStoredItem).map((item) => ({
        id: typeof item.id === "string" && item.id ? item.id : makeId(),
        name: item.name.trim(),
        type: item.type,
        lastService: item.lastService,
        intervalMonths: Math.trunc(item.intervalMonths),
        notes: typeof item.notes === "string" ? item.notes.trim().slice(0, 140) : "",
      }));

      if (valid.length !== parsed.length) {
        setFormStatus("Some saved items could not be read and were skipped.", true);
      }
      return valid;
    } catch {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Nothing else to do; the in-memory bench starts empty.
      }
      setFormStatus("Saved bench data could not be read. Starting with an empty bench.", true);
      return [];
    }
  }

  function saveItems() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
      return true;
    } catch {
      return false;
    }
  }

  function render() {
    const today = todayUTC();
    const enriched = state.items.map((item) => {
      const info = statusFor(item, today);
      return { ...item, ...info };
    });

    const overdueCount = enriched.filter((item) => item.status === "overdue").length;
    const soonCount = enriched.filter((item) => item.status === "soon").length;

    summaryTotal.textContent = String(enriched.length);
    summaryOverdue.textContent = String(overdueCount);
    summarySoon.textContent = String(soonCount);

    const visible = enriched
      .filter((item) => state.filter === "all" || item.type === state.filter)
      .sort((a, b) => a.due - b.due || a.name.localeCompare(b.name));

    gearList.replaceChildren(...visible.map(buildCard));
    updateEmptyState(visible.length, enriched.length);
    updateListStatus(
      visible.length,
      enriched.length,
      visible.filter((item) => item.status === "overdue").length,
      visible.filter((item) => item.status === "soon").length
    );

    for (const button of filterButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === state.filter));
    }
  }

  function buildCard(item) {
    const card = document.createElement("li");
    card.className = "gear-card";
    card.dataset.status = item.status;

    const top = element("div", "gear-top");
    top.append(
      element("h3", null, item.name),
      element(
        "span",
        `type-badge type-badge--${item.type}`,
        item.type === "watch" ? "Watch" : "Camera"
      )
    );

    const statusLine = element("p", "status-line");
    statusLine.append(
      element("span", `status-pill status-pill--${item.status}`, item.label),
      element("span", "status-detail", item.detail)
    );

    const dates = element("dl", "gear-dates");
    appendPair(dates, "Last service", formatDate(parseDateOnly(item.lastService)));
    appendPair(dates, "Next due", formatDate(item.due));
    appendPair(dates, "Interval", `${item.intervalMonths} ${plural(item.intervalMonths, "month")}`);

    const actions = element("div", "card-actions");
    const serviceButton = element("button", null, "Mark serviced today");
    serviceButton.type = "button";
    serviceButton.dataset.action = "service";
    serviceButton.dataset.id = item.id;
    serviceButton.setAttribute("aria-label", `Mark ${item.name} as serviced today`);

    const removeButton = element("button", "button--quiet", "Remove");
    removeButton.type = "button";
    removeButton.dataset.action = "remove";
    removeButton.dataset.id = item.id;
    removeButton.setAttribute("aria-label", `Remove ${item.name}`);

    actions.append(serviceButton, removeButton);

    card.append(top, statusLine, dates);
    if (item.notes) {
      card.append(element("p", "gear-note", `Note: ${item.notes}`));
    }
    card.append(actions);

    return card;
  }

  function updateEmptyState(visibleCount, totalCount) {
    if (totalCount === 0) {
      emptyState.textContent =
        "Your bench is empty. Add a piece above, or load the examples to see how the statuses work.";
      emptyState.hidden = false;
      return;
    }

    if (visibleCount === 0) {
      const label = state.filter === "watch" ? "watches" : "cameras";
      emptyState.textContent = `No ${label} on the bench yet. Choose All to see all ${totalCount} ${plural(
        totalCount,
        "item"
      )}.`;
      emptyState.hidden = false;
      return;
    }

    emptyState.hidden = true;
  }

  function updateListStatus(visibleCount, totalCount, overdueCount, soonCount) {
    let message = `Showing ${visibleCount} of ${totalCount} ${plural(totalCount, "item")}.`;
    if (overdueCount > 0) message += ` ${overdueCount} overdue.`;
    if (soonCount > 0) message += ` ${soonCount} due soon.`;
    listStatus.textContent = message;
  }

  function focusAction(id, action) {
    const target = Array.from(
      gearList.querySelectorAll(`button[data-action="${action}"]`)
    ).find((button) => button.dataset.id === id);
    if (target) target.focus();
  }

  function createSamples() {
    const today = todayUTC();
    return [
      {
        name: "Brass field watch",
        type: "watch",
        lastService: isoFromMs(addMonths(today, -26)),
        intervalMonths: 24,
        notes: "Hand-wound, bought at a flea market.",
      },
      {
        name: "Olympus OM-1",
        type: "camera",
        lastService: isoFromMs(today - 350 * DAY_MS),
        intervalMonths: 12,
        notes: "Light seals replaced last year.",
      },
      {
        name: "Mamiya C330",
        type: "camera",
        lastService: isoFromMs(addMonths(today, -3)),
        intervalMonths: 36,
        notes: "CLA before the last trip.",
      },
    ].map((item) => ({ ...item, id: makeId() }));
  }

  function formatDate(milliseconds) {
    return DATE_FORMATTER.format(milliseconds);
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function appendPair(list, term, description) {
    const wrapper = document.createElement("div");
    wrapper.append(element("dt", null, term), element("dd", null, description));
    list.append(wrapper);
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
})();
