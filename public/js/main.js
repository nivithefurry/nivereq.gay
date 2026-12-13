const query = new URLSearchParams(window.location.search);
let savedLanguage = null;
try { savedLanguage = localStorage.getItem("language"); } catch {}
const storedLanguage = savedLanguage === "en" || savedLanguage === "pl" ? savedLanguage : null;
const pathParts = window.location.pathname.split("/").filter(Boolean);
const isHomeRoute = pathParts.length === 0 || (pathParts.length === 1 && ["en", "pl"].includes(pathParts[0]));
const routeLanguage = pathParts.includes("pl") ? "pl" : "en";
const currentLang = isHomeRoute
  ? routeLanguage
  : query.get("lang") === "en"
  ? "en"
  : query.get("lang") === "pl"
    ? "pl"
    : storedLanguage || routeLanguage;

document.querySelectorAll("[data-lang]").forEach((link) => {
  if (isHomeRoute) {
    link.href = link.dataset.lang === "pl" ? "/pl" : "/en";
  } else {
    const destination = new URL(window.location.href);
    destination.searchParams.set("lang", link.dataset.lang);
    link.href = destination.href;
  }
});

function readTranslation(dictionary, key) {
  return key.split(".").reduce((value, part) => value?.[part], dictionary);
}

/** Reads a key from the loaded dictionary, falling back when translations are unavailable. */
function translate(key, fallback = "") {
  const value = window.siteTranslations ? readTranslation(window.siteTranslations, key) : undefined;
  return typeof value === "string" ? value : fallback;
}

function sitePath(path) {
  const root = window.siteRoot || "/";
  return root === "/" ? path : `${root.slice(0, -1)}${path}`;
}

// Each page's <body data-i18n-title> identifies which copy describes it in structured data.
const pageDescriptionKeys = {
  "meta.title": "meta.description",
  "fursona.metaTitle": "fursona.metaDescription",
  "fursuit.title": "fursuit.metaDescription",
};

function localizeStructuredData(dictionary, titleKey) {
  const structuredData = document.getElementById("page-structured-data");
  if (!structuredData) return;
  try {
    const schema = JSON.parse(structuredData.textContent);
    schema.inLanguage = currentLang;
    const description = readTranslation(dictionary, pageDescriptionKeys[titleKey] || "meta.description");
    if (description) schema.description = description;
    if (titleKey === "fursona.metaTitle") {
      if (schema.mainEntity?.["@type"] === "Person") schema.mainEntity.description = dictionary.fursona.intro2;
      if (schema.hasPart) schema.hasPart.description = dictionary.fursona.metaDescription;
    }
    structuredData.textContent = JSON.stringify(schema);
  } catch (error) {
    console.warn("Structured data could not be localized.", error);
  }
}

async function loadTranslations() {
  const response = await fetch(`i18n/${currentLang}.json`);
  if (!response.ok) throw new Error(`Could not load ${currentLang} translations (${response.status}).`);
  const dictionary = await response.json();
  window.siteTranslations = dictionary;
  document.documentElement.lang = currentLang;

  const titleKey = document.body.dataset.i18nTitle;
  if (titleKey) document.title = readTranslation(dictionary, titleKey) || dictionary.meta.title;
  const socialLocale = document.querySelector('meta[property="og:locale"]');
  if (socialLocale) socialLocale.content = currentLang === "en" ? "en_US" : "pl_PL";
  localizeStructuredData(dictionary, titleKey);

  // Dictionary strings are first-party content and may contain inline markup (e.g. highlights).
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const translated = readTranslation(dictionary, element.dataset.i18n);
    if (translated === undefined) return;

    if (element.hasAttribute("data-i18n-age")) {
      const age = document.getElementById("age")?.textContent || "";
      element.innerHTML = translated.replace("{age}", `<span id="age">${age}</span>`);
    } else {
      element.innerHTML = translated;
    }
  });

  document.querySelectorAll("[data-i18n-content]").forEach((element) => {
    const translated = readTranslation(dictionary, element.dataset.i18nContent);
    if (translated !== undefined) element.content = translated;
  });
  document.querySelectorAll("[data-i18n-title]").forEach((element) => {
    if (element === document.body) return;
    const translated = readTranslation(dictionary, element.dataset.i18nTitle);
    if (translated !== undefined) element.title = translated;
  });
  document.querySelectorAll("[data-i18n-alt]").forEach((element) => {
    const translated = readTranslation(dictionary, element.dataset.i18nAlt);
    if (translated !== undefined) element.alt = translated;
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    const translated = readTranslation(dictionary, element.dataset.i18nAriaLabel);
    if (translated !== undefined) element.setAttribute("aria-label", translated);
  });
  document.querySelectorAll("[data-i18n-href]").forEach((element) => {
    const translated = readTranslation(dictionary, element.dataset.i18nHref);
    if (translated !== undefined) element.href = sitePath(translated);
  });

  document.querySelectorAll("[data-lang]").forEach((link) => {
    link.classList.toggle("active", link.dataset.lang === currentLang);
    if (link.dataset.lang === currentLang) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (query.has("lang")) {
    try { localStorage.setItem("language", currentLang); } catch {}
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("translations-ready")));
  return dictionary;
}

window.translationsReady = loadTranslations().catch((error) => {
  console.warn(error);
  window.siteTranslations = null;
  requestAnimationFrame(() => document.documentElement.classList.add("translations-ready"));
});

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

function logConsoleBanner(dictionary) {
  const consoleMessage = readTranslation(dictionary, "console.message");
  const consoleRows = [" /\\_/\\", `( o.o )  ${consoleMessage}`, "stay fluffy · nivereq"];
  const consoleFontSize = window.innerWidth < 480 ? 11 : 13;
  const consoleHeight = 82;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) {
    console.log(`${consoleRows[0]}\n${consoleRows[1]}\n${consoleRows[2]}`);
    return;
  }

  const fontFamily = "ui-monospace, SFMono-Regular, Consolas, monospace";
  context.font = `600 ${consoleFontSize}px ${fontFamily}`;
  const firstRowWidth = context.measureText(consoleRows[0]).width;
  context.font = `700 ${consoleFontSize}px ${fontFamily}`;
  const secondRowWidth = context.measureText(consoleRows[1]).width;
  context.font = `500 ${consoleFontSize - 2}px ${fontFamily}`;
  const footerWidth = context.measureText(consoleRows[2]).width;
  const consoleWidth = Math.ceil(Math.max(firstRowWidth, secondRowWidth, footerWidth) + 36);
  const scale = 2;
  canvas.width = consoleWidth * scale;
  canvas.height = consoleHeight * scale;
  context.scale(scale, scale);

  const surface = context.createLinearGradient(0, 0, consoleWidth, consoleHeight);
  surface.addColorStop(0, "#1f2825");
  surface.addColorStop(1, "#263b35");
  context.beginPath();
  context.roundRect(0.5, 0.5, consoleWidth - 1, consoleHeight - 1, 11);
  context.fillStyle = surface;
  context.fill();
  context.strokeStyle = "rgba(128,198,185,.3)";
  context.stroke();

  context.textBaseline = "alphabetic";
  context.fillStyle = "#9ad7ca";
  context.font = `600 ${consoleFontSize}px ${fontFamily}`;
  context.fillText(consoleRows[0], 18, 25);
  context.fillStyle = "#eef3f0";
  context.font = `700 ${consoleFontSize}px ${fontFamily}`;
  context.fillText(consoleRows[1], 18, 46);
  context.fillStyle = "#a1ada7";
  context.font = `500 ${consoleFontSize - 2}px ${fontFamily}`;
  context.fillText(consoleRows[2], 18, 67);

  const consoleBannerImage = canvas.toDataURL("image/png");
  const horizontalPadding = Math.ceil(consoleWidth / 2);
  const verticalPadding = Math.ceil(consoleHeight / 2);
  console.log("%c.", `color:transparent;font-size:1px;line-height:0;padding:${verticalPadding}px ${horizontalPadding}px;background:url("${consoleBannerImage}") center / 100% 100% no-repeat;`);
}

window.translationsReady.then((dictionary) => {
  if (dictionary) logConsoleBanner(dictionary);
});

requestAnimationFrame(() => document.body.classList.add("page-loaded"));

/* Lightbox dialogs ----------------------------------------------------------
   Image viewers are native <dialog> elements: the browser handles the focus
   trap, Escape and the inert background. Focus returns to the opener. */

function openLightbox(dialog, opener = document.activeElement) {
  if (!dialog || dialog.open) return;
  dialog.returnFocusTarget = opener;
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  dialog.querySelector(".modal-close")?.focus();
}

function closeLightbox(dialog) {
  if (!dialog?.open) return;
  if (typeof dialog.close === "function") dialog.close();
  else {
    dialog.removeAttribute("open");
    dialog.dispatchEvent(new Event("close"));
  }
}

document.querySelectorAll("dialog.lightbox").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest(".modal-close")) closeLightbox(dialog);
  });
  dialog.addEventListener("close", () => {
    const target = dialog.returnFocusTarget;
    dialog.returnFocusTarget = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  });
});

/* In-page links -------------------------------------------------------------
   Pages use <base href>, which makes "#id" links resolve against the site root
   (e.g. /pl#about would load /#about). Handle them on the current page instead. */

document.addEventListener("click", (event) => {
  const link = event.target.closest?.('a[href^="#"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
  if (!target) return;
  event.preventDefault();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${target.id}`);
});

/* Header and reveal-on-scroll ---------------------------------------------- */

const siteHeader = document.querySelector(".site-header");
let headerFrame = 0;

function updateHeaderScrollState() {
  const scrollPosition = window.scrollY;
  if (scrollPosition > 24) siteHeader?.classList.add("is-scrolled");
  else if (scrollPosition < 8) siteHeader?.classList.remove("is-scrolled");
}

updateHeaderScrollState();
window.addEventListener("scroll", () => {
  if (headerFrame) return;
  headerFrame = requestAnimationFrame(() => {
    headerFrame = 0;
    updateHeaderScrollState();
  });
}, { passive: true });

const revealElements = document.querySelectorAll(".content-section, .character-feature, .fursona-section, .fursuit-gallery-section");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -28px 0px" });

  revealElements.forEach((element) => {
    element.classList.add("reveal-ready");
    revealObserver.observe(element);
  });
}
