const fursuitGallery = document.getElementById("fursuit-gallery");
const fursuitViewer = document.getElementById("fursuit-viewer");
const fursuitRoot = window.siteRoot || "/";
const fursuitIcons = { tiktok: "bi-tiktok", instagram: "bi-instagram", youtube: "bi-youtube", twitch: "bi-twitch", bluesky: "bi-cloud", x: "bi-twitter-x" };
const fallbackFursuitText = {
  empty: "The gallery is getting ready. Come back soon for fursuit photos!",
  error: "Could not load fursuit photos right now.",
  openPost: "View original post",
  photoAlt: "Fursuit photo",
  by: "Photo by",
};

function localAsset(path) {
  return path.startsWith("/") && fursuitRoot !== "/" ? `${fursuitRoot.slice(0, -1)}${path}` : path;
}

function fursuitText(key) {
  const value = window.siteTranslations?.fursuit?.[key];
  return typeof value === "string" ? value : fallbackFursuitText[key] || "";
}

function safeHttpsUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function showPhoto(photo, image, opener) {
  const viewerImage = document.getElementById("fursuit-viewer-image");
  viewerImage.src = image.src;
  viewerImage.alt = image.alt;
  document.getElementById("fursuit-viewer-title").textContent = photo.title || "";
  document.getElementById("fursuit-viewer-description").textContent = photo.description || "";
  const source = document.getElementById("fursuit-viewer-source");
  const sourceUrl = safeHttpsUrl(photo.post_url);
  if (sourceUrl) source.href = sourceUrl;
  else source.removeAttribute("href");
  source.hidden = !sourceUrl;
  openLightbox(fursuitViewer, opener);
}

function appendSocialLinks(links) {
  const container = document.getElementById("fursuit-social-links");
  container.replaceChildren();
  for (const item of Array.isArray(links) ? links : []) {
    const href = safeHttpsUrl(item?.url);
    if (!href || typeof item.label !== "string") continue;
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const icon = document.createElement("i");
    const label = item.label.toLowerCase();
    const iconName = Object.entries(fursuitIcons).find(([name]) => label === name || label.includes(name))?.[1];
    icon.className = `bi ${iconName || "bi-arrow-up-right"}`;
    icon.setAttribute("aria-hidden", "true");
    link.append(icon, document.createTextNode(item.label));
    container.append(link);
  }
}

function showGalleryMessage(text) {
  const message = document.createElement("p");
  message.className = "fursuit-empty";
  message.textContent = text;
  fursuitGallery.replaceChildren(message);
}

function buildPhotoCard(photo, dateFormatter) {
  const card = document.createElement("article");
  card.className = "fursuit-photo-card";

  const imageButton = document.createElement("button");
  imageButton.className = "fursuit-photo-image";
  imageButton.type = "button";
  imageButton.setAttribute("aria-haspopup", "dialog");
  const image = document.createElement("img");
  image.src = localAsset(photo.src);
  image.alt = photo.title || fursuitText("photoAlt");
  image.loading = "lazy";
  image.decoding = "async";
  image.width = 400;
  image.height = 300;
  imageButton.append(image);
  imageButton.addEventListener("click", () => showPhoto(photo, image, imageButton));

  const body = document.createElement("div");
  body.className = "fursuit-photo-copy";
  if (photo.title) {
    const heading = document.createElement("h3");
    heading.textContent = photo.title;
    body.append(heading);
  }
  if (photo.description) {
    const description = document.createElement("p");
    description.textContent = photo.description;
    body.append(description);
  }

  const meta = document.createElement("div");
  meta.className = "fursuit-photo-meta";
  if (photo.author) {
    const author = document.createElement("span");
    author.textContent = `${fursuitText("by")} ${photo.author}`;
    meta.append(author);
  }
  const timestamp = Number(photo.timestamp_added);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    const date = new Date(timestamp);
    const time = document.createElement("time");
    time.dateTime = date.toISOString();
    time.textContent = dateFormatter.format(date);
    meta.append(time);
  }
  if (meta.childElementCount) body.append(meta);

  const sourceUrl = safeHttpsUrl(photo.post_url);
  if (sourceUrl) {
    const source = document.createElement("a");
    source.className = "fursuit-photo-source";
    source.href = sourceUrl;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = fursuitText("openPost");
    body.append(source);
  }

  card.append(imageButton);
  if (body.childElementCount) card.append(body);
  return card;
}

async function loadFursuitGallery() {
  if (!fursuitGallery) return;
  try {
    await window.translationsReady;
    const response = await fetch(localAsset("/data/fursuit.json"));
    if (!response.ok) throw new Error(`Gallery request failed (${response.status}).`);
    const data = await response.json();
    const photos = (Array.isArray(data.photos) ? data.photos : []).filter((photo) => typeof photo?.src === "string");
    photos.sort((a, b) => Number(b.timestamp_added) - Number(a.timestamp_added));
    appendSocialLinks(data.socialLinks);

    const profileImage = document.getElementById("fursuit-profile-image");
    const chosenImage = typeof data.profileImage === "string" ? data.profileImage : photos[0]?.src;
    if (profileImage && chosenImage) {
      profileImage.onerror = () => {
        profileImage.onerror = null;
        profileImage.src = localAsset("/assets/img/avatar.gif");
      };
      profileImage.src = localAsset(chosenImage);
    }

    if (!photos.length) {
      showGalleryMessage(fursuitText("empty"));
      return;
    }

    const dateFormatter = new Intl.DateTimeFormat(document.documentElement.lang === "pl" ? "pl-PL" : "en-GB", { dateStyle: "medium" });
    fursuitGallery.replaceChildren(...photos.map((photo) => buildPhotoCard(photo, dateFormatter)));
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogImage) ogImage.content = new URL(localAsset(photos[0].src), window.location.origin).href;
  } catch (error) {
    console.warn("Fursuit gallery could not be loaded.", error);
    showGalleryMessage(fursuitText("error"));
  } finally {
    fursuitGallery.removeAttribute("aria-busy");
  }
}

loadFursuitGallery();
