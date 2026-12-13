const themeButton = document.getElementById("theme-toggle");
const themeIcon = document.getElementById("theme-icon");
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const rootElement = document.documentElement;
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const themeColors = { light: "#f6f7f6", dark: "#0e1311" };
let themeTransitionTimeout;

// Storage can be unavailable (privacy modes, blocked cookies); theming must still work.
function readSavedTheme() {
  try {
    const value = localStorage.getItem("theme");
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

function saveTheme(theme) {
  try { localStorage.setItem("theme", theme); } catch {}
}

function applyTheme(theme, animate = false) {
  if (animate) {
    rootElement.classList.add("theme-transitioning");
    window.clearTimeout(themeTransitionTimeout);
    themeTransitionTimeout = window.setTimeout(() => {
      rootElement.classList.remove("theme-transitioning");
    }, 450);
  }

  rootElement.dataset.theme = theme;
  themeIcon?.classList.toggle("bi-moon-stars-fill", theme === "dark");
  themeIcon?.classList.toggle("bi-sun-fill", theme !== "dark");
  if (themeColorMeta) themeColorMeta.content = themeColors[theme] || themeColors.light;
}

applyTheme(readSavedTheme() || (systemTheme.matches ? "dark" : "light"));

themeButton?.addEventListener("click", () => {
  const nextTheme = rootElement.dataset.theme === "dark" ? "light" : "dark";
  saveTheme(nextTheme);
  applyTheme(nextTheme, true);
});

systemTheme.addEventListener("change", (event) => {
  if (!readSavedTheme()) applyTheme(event.matches ? "dark" : "light", true);
});
