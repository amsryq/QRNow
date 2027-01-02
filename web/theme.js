(() => {
  let pref = null;
  try {
    pref = localStorage.getItem("qrnow-theme");
  } catch {
    // Ignore restricted storage contexts.
  }
  const dark =
    pref === "Dark" ||
    (pref !== "Light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const scheme = dark ? "dark" : "light";
  const surface = dark ? "#111318" : "#F7F8FC";
  const onSurface = dark ? "#E3E6EE" : "#161B26";
  const root = document.documentElement;
  root.dataset.theme = scheme;
  root.style.colorScheme = scheme;
  root.style.backgroundColor = surface;
  root.style.setProperty("--surface", surface);
  root.style.setProperty("--onSurface", onSurface);
  const colorScheme = document.querySelector('meta[name="color-scheme"]');
  if (colorScheme) {
    colorScheme.setAttribute("content", scheme);
  }
  const statusBar = document.querySelector(
    'meta[name="apple-mobile-web-app-status-bar-style"]',
  );
  if (statusBar) {
    statusBar.setAttribute("content", dark ? "black" : "default");
  }
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.remove();
  }
  const themeMeta = document.createElement("meta");
  themeMeta.name = "theme-color";
  themeMeta.content = surface;
  document.head.append(themeMeta);
})();
