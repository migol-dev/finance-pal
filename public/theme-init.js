(function () {
  try {
    var raw = localStorage.getItem("fp-theme-pref");
    var theme = "system";
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed.theme) theme = parsed.theme;
    }
    var isDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    var root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    root.classList.add("ui-v2");
    root.classList.remove("ui-classic");
    root.style.backgroundColor = isDark ? "#0C0C0B" : "#FAF8F5";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0C0C0B" : "#FAF8F5");
  } catch (e) {}
})();
