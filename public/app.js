/*
 * Browser-only UI for Pace Buddy: reads the form, asks pace-utils.js for the
 * maths, and renders results. Everything is written with textContent, never
 * innerHTML, so user input can never be interpreted as markup.
 */
(function () {
  "use strict";

  const utils = window.PaceBuddy;
  const byId = (id) => document.getElementById(id);

  const form = byId("pace-form");
  const distanceInput = byId("distance");
  const unitSelect = byId("distance-unit");
  const timeField = byId("time-field");
  const timeInputs = {
    hours: byId("time-hours"),
    minutes: byId("time-minutes"),
    seconds: byId("time-seconds"),
  };
  const paceField = byId("pace-field");
  const paceInputs = {
    minutes: byId("pace-minutes"),
    seconds: byId("pace-seconds"),
  };
  const paceUnitSelect = byId("pace-unit");
  const submitButton = byId("submit-button");
  const modeRadios = Array.from(document.querySelectorAll('input[name="mode"]'));

  const errorEls = {
    distance: byId("distance-error"),
    time: byId("time-error"),
    pace: byId("pace-error"),
  };

  const resultSummary = byId("result-summary");
  const resultPrimary = byId("result-primary");
  const resultSecondary = byId("result-secondary");
  const resultMeta = byId("result-meta");

  const splits = byId("splits");
  const splitUnitSelect = byId("split-unit");
  const splitsHeading = byId("splits-distance-heading");
  const splitsBody = byId("splits-body");
  const splitsNote = byId("splits-note");

  const themeToggle = byId("theme-toggle");
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const guideToggle = byId("distance-guide-toggle");
  const guideContent = byId("distance-guide-content");

  if (!utils) {
    errorEls.distance.textContent =
      "Pace Buddy could not load. Please refresh the page.";
    errorEls.distance.hidden = false;
    return;
  }

  /* ---------- Saved preferences ---------- */

  const KEYS = {
    theme: "pace-buddy-theme", // also read by theme.js
    unit: "pace-buddy-unit",
    mode: "pace-buddy-mode",
    paceUnit: "pace-buddy-pace-unit",
    splitUnit: "pace-buddy-split-unit",
  };

  const readStorage = (key) => {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  };

  const writeStorage = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      // Storage can be blocked (private mode); the app works without it.
    }
  };

  // Stored values are only ever used if they match one of our own options.
  const restoreSelect = (select, key) => {
    const stored = readStorage(key);
    if (Array.from(select.options).some((option) => option.value === stored)) {
      select.value = stored;
    }
  };

  /* ---------- Theme ---------- */

  const THEME_COLORS = { dark: "#050b16", light: "#f3f6fc" };

  const currentTheme = () =>
    document.documentElement.getAttribute("data-theme") === "light"
      ? "light"
      : "dark";

  const applyTheme = (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", THEME_COLORS[theme]);
    }
  };

  themeToggle.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    writeStorage(KEYS.theme, next);
  });

  /* ---------- Quick distance reference ---------- */

  const setGuideVisibility = (isVisible) => {
    guideContent.hidden = !isVisible;
    guideToggle.setAttribute("aria-expanded", String(isVisible));
    guideToggle.textContent = isVisible
      ? "Hide Distance Reference"
      : "Quick Distance Reference";
  };

  guideToggle.addEventListener("click", () => {
    setGuideVisibility(guideContent.hidden);
  });

  /* ---------- Reading and validating the form ---------- */

  const MESSAGES = {
    distance: {
      empty: "Enter a distance.",
      invalid: "Enter the distance as a plain number, like 5000 or 3.1.",
      "too-small": "Distance must be at least 1 meter.",
      "too-large": "Distance can be at most 1,000 km.",
    },
    time: {
      empty: "Enter your time.",
      invalid: "Use whole numbers: hours 0–99, minutes and seconds 0–59.",
      zero: "Time must be greater than 0.",
    },
    pace: {
      empty: "Enter your target pace.",
      invalid: "Minutes and seconds must be whole numbers from 0 to 59.",
      zero: "Pace must be greater than 0.",
    },
  };

  const currentMode = () =>
    modeRadios.some((radio) => radio.checked && radio.value === "finish")
      ? "finish"
      : "pace";

  const readInputs = () => {
    const mode = currentMode();

    // A number input reports "" for text it cannot parse; badInput tells
    // that apart from a genuinely empty field.
    const distance = distanceInput.validity.badInput
      ? { error: "invalid" }
      : utils.parseDistance(distanceInput.value, unitSelect.value);

    const source = mode === "pace" ? timeInputs : paceInputs;
    const duration = utils.parseDuration({
      hours: source.hours ? source.hours.value : "",
      minutes: source.minutes.value,
      seconds: source.seconds.value,
    });

    return { mode, distance, duration };
  };

  const compute = ({ mode, distance, duration }) => {
    if (distance.error || duration.error) {
      return null;
    }
    return mode === "pace"
      ? utils.calculatePace(distance.meters, duration.seconds)
      : utils.calculateFinishTime(
          distance.meters,
          duration.seconds,
          paceUnitSelect.value
        );
  };

  /* ---------- Rendering ---------- */

  const setFieldError = (errorEl, inputs, message) => {
    errorEl.textContent = message || "";
    errorEl.hidden = !message;
    inputs.forEach((input) => {
      if (message) {
        input.setAttribute("aria-invalid", "true");
      } else {
        input.removeAttribute("aria-invalid");
      }
    });
  };

  const clearErrors = () => {
    setFieldError(errorEls.distance, [distanceInput], null);
    setFieldError(errorEls.time, Object.values(timeInputs), null);
    setFieldError(errorEls.pace, Object.values(paceInputs), null);
  };

  const renderErrors = ({ mode, distance, duration }) => {
    clearErrors();
    setFieldError(
      errorEls.distance,
      [distanceInput],
      distance.error ? MESSAGES.distance[distance.error] : null
    );
    if (mode === "pace") {
      setFieldError(
        errorEls.time,
        Object.values(timeInputs),
        duration.error ? MESSAGES.time[duration.error] : null
      );
    } else {
      setFieldError(
        errorEls.pace,
        Object.values(paceInputs),
        duration.error ? MESSAGES.pace[duration.error] : null
      );
    }
  };

  const formatNumber = (value, maximumFractionDigits) =>
    value.toLocaleString("en-US", { maximumFractionDigits });

  const describeDistance = (meters) => {
    const miles = (meters / utils.METERS_PER_MILE).toFixed(2);
    const km = (meters / utils.METERS_PER_KM).toFixed(2);
    return `${formatNumber(meters, 1)} meters (${miles} mi / ${km} km)`;
  };

  const renderSplits = (result) => {
    const unit = splitUnitSelect.value === "km" ? "km" : "miles";
    const table = utils.buildSplits(result.meters, result.totalSeconds, unit);

    splitsHeading.textContent = unit === "km" ? "Km" : "Mile";

    const rows = table.rows.map((row) => {
      const distanceCell = document.createElement("th");
      distanceCell.scope = "row";
      distanceCell.textContent = row.partial
        ? row.distance.toFixed(2)
        : String(row.distance);

      const timeCell = document.createElement("td");
      timeCell.textContent = utils.formatTime(row.seconds);

      const tr = document.createElement("tr");
      tr.append(distanceCell, timeCell);
      return tr;
    });
    splitsBody.replaceChildren(...rows);

    splitsNote.hidden = !table.truncated;
    splitsNote.textContent = table.truncated
      ? `Showing the first ${table.rows.length} of ${formatNumber(table.totalRows, 0)} splits.`
      : "";

    splits.hidden = false;
  };

  const renderResult = (result, mode) => {
    const milePace = `${utils.formatTime(result.secondsPerMile)} / mile`;
    const kmPace = `${utils.formatTime(result.secondsPerKm)} / km`;
    const time = utils.formatTime(result.totalSeconds);
    const distance = describeDistance(result.meters);

    if (mode === "pace") {
      resultPrimary.textContent = milePace;
      resultSecondary.textContent = kmPace;
      resultMeta.textContent = `${distance} in ${time}.`;
    } else {
      resultPrimary.textContent = `${time} finish time`;
      resultSecondary.textContent = `${milePace} · ${kmPace}`;
      resultMeta.textContent = `${distance} at ${
        paceUnitSelect.value === "km" ? kmPace : milePace
      }.`;
    }

    resultSummary.hidden = false;
    renderSplits(result);
  };

  const clearResult = () => {
    resultSummary.hidden = true;
    splits.hidden = true;
    splitsBody.replaceChildren();
  };

  /* ---------- Wiring ---------- */

  // Errors stay hidden while typing until the user presses Calculate; after
  // that they update live until the form is valid again.
  let showErrors = false;

  const update = () => {
    const inputs = readInputs();
    const result = compute(inputs);

    if (result) {
      showErrors = false;
      clearErrors();
      renderResult(result, inputs.mode);
      return inputs;
    }

    clearResult();
    if (showErrors) {
      renderErrors(inputs);
    }
    return inputs;
  };

  const applyMode = (mode) => {
    const isPace = mode === "pace";
    timeField.hidden = !isPace;
    paceField.hidden = isPace;
    submitButton.textContent = isPace
      ? "Calculate Pace"
      : "Calculate Finish Time";
    showErrors = false;
    clearErrors();
    update();
  };

  modeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      const mode = currentMode();
      writeStorage(KEYS.mode, mode);
      applyMode(mode);
    });
  });

  const digitFields = [
    ...Object.values(timeInputs),
    ...Object.values(paceInputs),
  ];

  digitFields.forEach((input) => {
    input.addEventListener("input", () => {
      const digitsOnly = input.value.replace(/\D/g, "");
      if (digitsOnly !== input.value) {
        input.value = digitsOnly;
      }
      update();
    });
  });

  distanceInput.addEventListener("input", update);

  const persistAndUpdate = (select, key) => {
    select.addEventListener("change", () => {
      writeStorage(key, select.value);
      update();
    });
  };

  persistAndUpdate(unitSelect, KEYS.unit);
  persistAndUpdate(paceUnitSelect, KEYS.paceUnit);
  persistAndUpdate(splitUnitSelect, KEYS.splitUnit);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    showErrors = true;
    const { mode, distance, duration } = update();

    if (distance.error) {
      distanceInput.focus();
    } else if (duration.error) {
      (mode === "pace" ? timeInputs.minutes : paceInputs.minutes).focus();
    }
  });

  document
    .querySelectorAll(".distance-guide__table tbody tr")
    .forEach((row) => {
      const button = row.querySelector(".distance-guide__fill");
      if (!button) {
        return;
      }

      button.addEventListener("click", () => {
        // Reference distances are in meters. The select switches for this
        // entry but the user's saved unit preference is left alone.
        unitSelect.value = "meters";
        distanceInput.value = button.dataset.meters;
        update();

        row.classList.add("distance-guide__row--selected");
        setTimeout(() => {
          row.classList.remove("distance-guide__row--selected");
        }, 700);
      });

      row.addEventListener("click", (event) => {
        if (event.target !== button) {
          button.click();
        }
      });
    });

  /* ---------- Start-up ---------- */

  applyTheme(currentTheme());
  setGuideVisibility(false);
  restoreSelect(unitSelect, KEYS.unit);
  restoreSelect(paceUnitSelect, KEYS.paceUnit);
  restoreSelect(splitUnitSelect, KEYS.splitUnit);

  const storedMode = readStorage(KEYS.mode) === "finish" ? "finish" : "pace";
  modeRadios.forEach((radio) => {
    radio.checked = radio.value === storedMode;
  });
  applyMode(storedMode);
})();
