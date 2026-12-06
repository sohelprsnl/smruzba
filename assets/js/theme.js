/* Theme boot. Loaded in <head> without defer on purpose: it sets the theme
   before first paint, so a dark-mode visitor never sees a white flash. */
(function () { try {
  var s = localStorage.getItem("theme");
  var d = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", s || (d ? "dark" : "light"));
} catch (e) {} })();
