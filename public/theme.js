/*
 * Applies the saved (or OS-preferred) theme before the page paints.
 * Kept tiny and separate so it can load in <head>; app.js owns the toggle.
 */
(function () {
  "use strict";

  var theme = null;
  try {
    // Older versions stored "theme-dark" / "theme-light".
    theme = (localStorage.getItem("pace-buddy-theme") || "").replace("theme-", "");
  } catch (error) {
    // Storage can be blocked (private mode); fall through to the OS setting.
  }

  if (theme !== "dark" && theme !== "light") {
    var prefersLight =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    theme = prefersLight ? "light" : "dark";
  }

  document.documentElement.setAttribute("data-theme", theme);
})();
