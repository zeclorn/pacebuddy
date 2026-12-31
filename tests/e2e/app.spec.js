const { test, expect } = require("@playwright/test");

// Any console error or uncaught exception fails the test. This is also what
// catches a Content-Security-Policy violation.
test.beforeEach(async ({ page }) => {
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  page.problems = problems;
  await page.goto("/");
});

test.afterEach(async ({ page }) => {
  expect(page.problems).toEqual([]);
});

const fillTime = async (page, { hours = "", minutes = "", seconds = "" }) => {
  await page.getByLabel("Hours").fill(hours);
  await page.getByLabel("Minutes", { exact: true }).fill(minutes);
  await page.getByLabel("Seconds", { exact: true }).fill(seconds);
};

test.describe("security headers", () => {
  test("the page is served with a strict CSP and still works", async ({ page }) => {
    const response = await page.goto("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    expect(headers["content-security-policy"]).toContain("script-src 'self'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
  });
});

test.describe("find my pace", () => {
  test("shows live pace for 5K in 25:00", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("5000");
    await fillTime(page, { minutes: "25" });

    await expect(page.locator("#result-primary")).toHaveText("8:03 / mile");
    await expect(page.locator("#result-secondary")).toHaveText("5:00 / km");
    await expect(page.locator("#result-meta")).toHaveText(
      "5,000 meters (3.11 mi / 5.00 km) in 25:00."
    );
  });

  test("converts km and miles", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("1");
    await page.getByLabel("Distance unit").selectOption("miles");
    await fillTime(page, { minutes: "8" });
    await expect(page.locator("#result-primary")).toHaveText("8:00 / mile");

    await page.getByLabel("Distance unit").selectOption("km");
    await expect(page.locator("#result-secondary")).toHaveText("8:00 / km");
  });

  test("Calculate on an empty form explains what is missing", async ({ page }) => {
    await page.getByRole("button", { name: "Calculate Pace" }).click();

    await expect(page.locator("#distance-error")).toHaveText("Enter a distance.");
    await expect(page.locator("#time-error")).toHaveText("Enter your time.");
    await expect(page.getByLabel("Distance", { exact: true })).toBeFocused();
    await expect(page.getByLabel("Distance", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(page.locator("#result-summary")).toBeHidden();
  });

  test("out-of-range values are rejected, then errors clear once fixed", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("5000000");
    await fillTime(page, { minutes: "75" });
    await page.getByRole("button", { name: "Calculate Pace" }).click();

    await expect(page.locator("#distance-error")).toHaveText(
      "Distance can be at most 1,000 km."
    );
    await expect(page.locator("#time-error")).toContainText("minutes and seconds 0–59");
    await expect(page.locator("#result-summary")).toBeHidden();

    await page.getByLabel("Distance", { exact: true }).fill("5000");
    await fillTime(page, { minutes: "25" });

    await expect(page.locator("#distance-error")).toBeHidden();
    await expect(page.locator("#time-error")).toBeHidden();
    await expect(page.locator("#result-primary")).toHaveText("8:03 / mile");
  });

  test("time fields only keep digits", async ({ page }) => {
    const minutes = page.getByLabel("Minutes", { exact: true });
    await minutes.pressSequentially("-2e.5<");
    await expect(minutes).toHaveValue("25");
  });

  test("a zero time is an error, not a 0:00 pace", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("5000");
    await fillTime(page, { minutes: "0", seconds: "0" });
    await expect(page.locator("#result-summary")).toBeHidden();

    await page.getByRole("button", { name: "Calculate Pace" }).click();
    await expect(page.locator("#time-error")).toHaveText("Time must be greater than 0.");
  });
});

test.describe("find my finish time", () => {
  test.beforeEach(async ({ page }) => {
    await page.getByRole("radio", { name: "Find my finish time" }).check();
  });

  test("swaps the time fields for a target pace", async ({ page }) => {
    await expect(page.locator("#time-field")).toBeHidden();
    await expect(page.locator("#pace-field")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Calculate Finish Time" })
    ).toBeVisible();
  });

  test("5K at 5:00 per km finishes in 25:00", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("5");
    await page.getByLabel("Distance unit").selectOption("km");
    await page.getByLabel("Pace minutes").fill("5");
    await page.getByLabel("Pace seconds").fill("00");
    await page.getByLabel("Pace unit").selectOption("km");

    await expect(page.locator("#result-primary")).toHaveText("25:00 finish time");
    await expect(page.locator("#result-secondary")).toHaveText(
      "8:03 / mile · 5:00 / km"
    );
  });

  test("marathon at 8:00 per mile finishes in 3:29:45", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("42195");
    await page.getByLabel("Pace minutes").fill("8");
    await expect(page.locator("#result-primary")).toHaveText("3:29:45 finish time");
  });

  test("Calculate with no pace explains what is missing", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("5000");
    await page.getByRole("button", { name: "Calculate Finish Time" }).click();
    await expect(page.locator("#pace-error")).toHaveText("Enter your target pace.");
    await expect(page.getByLabel("Pace minutes")).toBeFocused();
  });

  test("the chosen mode is remembered", async ({ page }) => {
    await page.reload();
    await expect(page.locator("#mode-finish")).toBeChecked();
    await expect(page.locator("#pace-field")).toBeVisible();
  });
});

test.describe("splits", () => {
  test("lists cumulative times and stays open while typing", async ({ page }) => {
    await expect(page.locator("#splits")).toBeHidden();

    await page.getByLabel("Distance", { exact: true }).fill("5000");
    await fillTime(page, { minutes: "25" });
    await page.locator("#splits summary").click();

    const rows = page.locator("#splits-body tr");
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toHaveText(/1\s*8:03/);
    await expect(rows.last()).toHaveText(/3\.11\s*25:00/);

    await page.getByLabel("Split every").selectOption("km");
    await expect(rows).toHaveCount(5);
    await expect(rows.last()).toHaveText(/5\s*25:00/);

    await fillTime(page, { minutes: "20" });
    await expect(page.locator("#splits")).toHaveAttribute("open", "");
    await expect(rows.last()).toHaveText(/5\s*20:00/);
  });

  test("very long runs are capped at 200 rows", async ({ page }) => {
    await page.getByLabel("Distance", { exact: true }).fill("1000");
    await page.getByLabel("Distance unit").selectOption("km");
    await fillTime(page, { hours: "99" });
    await page.locator("#splits summary").click();
    await page.getByLabel("Split every").selectOption("km");

    await expect(page.locator("#splits-body tr")).toHaveCount(200);
    await expect(page.locator("#splits-note")).toHaveText(
      "Showing the first 200 of 1,000 splits."
    );
  });
});

test.describe("quick distance reference", () => {
  test("fills an exact distance without changing the saved unit", async ({ page }) => {
    await page.getByLabel("Distance unit").selectOption("km");
    await page.getByRole("button", { name: "Quick Distance Reference" }).click();
    await page.getByRole("button", { name: "1 Mile" }).click();

    await expect(page.getByLabel("Distance", { exact: true })).toHaveValue("1609.344");
    await expect(page.getByLabel("Distance unit")).toHaveValue("meters");

    await fillTime(page, { minutes: "8" });
    await expect(page.locator("#result-primary")).toHaveText("8:00 / mile");

    await page.reload();
    await expect(page.getByLabel("Distance unit")).toHaveValue("km");
  });
});

test.describe("theme and saved settings", () => {
  test("the theme toggle switches and persists", async ({ page }) => {
    const html = page.locator("html");
    const before = await html.getAttribute("data-theme");
    const after = before === "dark" ? "light" : "dark";

    await page.locator("#theme-toggle").click();
    await expect(html).toHaveAttribute("data-theme", after);

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", after);
  });

  test("a theme saved by the previous version still applies", async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("pace-buddy-theme", "theme-light"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#theme-toggle")).toHaveText("Dark mode");
  });

  test("tampered saved settings are ignored", async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem("pace-buddy-theme", '"><img src=x onerror=alert(1)>');
      localStorage.setItem("pace-buddy-unit", "constructor");
      localStorage.setItem("pace-buddy-mode", "<script>alert(1)</script>");
      localStorage.setItem("pace-buddy-split-unit", "__proto__");
    });
    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("data-theme", /^(dark|light)$/);
    await expect(page.getByLabel("Distance unit")).toHaveValue("meters");
    await expect(page.locator("#mode-pace")).toBeChecked();
    await expect(page.locator("img")).toHaveCount(0);
  });
});

test.describe("layout", () => {
  test("nothing overflows sideways, even with everything open", async ({ page }) => {
    await page.getByRole("button", { name: "Quick Distance Reference" }).click();
    await page.getByLabel("Distance", { exact: true }).fill("42195");
    await fillTime(page, { hours: "3", minutes: "29", seconds: "45" });
    await page.locator("#splits summary").click();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("unknown addresses", () => {
  for (const address of ["/package.json", "/tests/unit/nope.js", "/no-such-page"]) {
    test(`${address} is a real 404 with a way home`, async ({ page }) => {
      const response = await page.goto(address);
      expect(response.status()).toBe(404);
      expect(response.headers()["content-security-policy"]).toContain("default-src 'none'");

      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      await expect(page.locator("#pace-form")).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);

      // The browser logs the 404 itself; anything else is still a failure.
      page.problems.splice(
        0,
        page.problems.length,
        ...page.problems.filter((text) => !text.includes("status of 404"))
      );

      await page.getByRole("link", { name: "Go to Pace Buddy" }).click();
      await expect(page.locator("#pace-form")).toBeVisible();
    });
  }
});
