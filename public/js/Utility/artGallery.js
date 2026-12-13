const galleryTrack = document.querySelector(".carousel-track");
const galleryViewport = document.querySelector(".carousel-viewport");
const previousArtwork = document.querySelector(".carousel-btn.prev");
const nextArtwork = document.querySelector(".carousel-btn.next");
const artViewer = document.getElementById("art-viewer");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let galleryFrame = 0;

function updateGalleryControls() {
  galleryFrame = 0;
  if (!galleryViewport) return;
  const maxScroll = Math.max(0, galleryViewport.scrollWidth - galleryViewport.clientWidth);
  const position = Math.abs(galleryViewport.scrollLeft);
  if (previousArtwork) previousArtwork.disabled = position <= 2;
  if (nextArtwork) nextArtwork.disabled = position >= maxScroll - 2;
}

function scheduleGalleryControls() {
  if (!galleryFrame) galleryFrame = requestAnimationFrame(updateGalleryControls);
}

function scrollGallery(direction) {
  if (!galleryViewport) return;
  galleryViewport.scrollBy({
    left: direction * galleryViewport.clientWidth * 0.8,
    behavior: reducedMotion.matches ? "auto" : "smooth",
  });
}

function openArtwork(image, opener) {
  const viewerImage = document.getElementById("viewer-img");
  const authorLabel = document.getElementById("viewer-author");
  const translations = window.siteTranslations?.fursona;
  viewerImage.src = image.src;
  viewerImage.alt = image.alt;
  authorLabel.textContent = `${translations?.artBy || "Art"}: ${image.dataset.author || translations?.unknownArtist || "Unknown artist"}`;
  openLightbox(artViewer, opener);
}

async function loadGallery() {
  if (!galleryTrack) return;

  try {
    await window.translationsReady;
    const response = await fetch("data/arts.json");
    if (!response.ok) throw new Error(`Gallery data request failed (${response.status}).`);
    const artworks = await response.json();
    if (!Array.isArray(artworks)) throw new Error("Gallery data is not a list.");
    artworks.sort((first, second) => second.timestamp_added - first.timestamp_added);

    const rootPath = window.siteRoot || "/";
    const translations = window.siteTranslations?.fursona;
    const artBy = translations?.artBy || "Art";
    const unknownArtist = translations?.unknownArtist || "Unknown artist";
    const artworkElements = artworks.filter((artwork) => typeof artwork?.src === "string").map((artwork) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "art-tile";
      tile.setAttribute("aria-haspopup", "dialog");

      const image = document.createElement("img");
      image.src = artwork.src.startsWith("/") && rootPath !== "/"
        ? `${rootPath.slice(0, -1)}${artwork.src}`
        : artwork.src;
      image.dataset.author = artwork.author || unknownArtist;
      image.alt = `${artBy}: ${image.dataset.author}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.width = 256;
      image.height = 256;

      tile.append(image);
      tile.addEventListener("click", () => openArtwork(image, tile));
      return tile;
    });

    galleryTrack.replaceChildren(...artworkElements);
  } catch (error) {
    console.warn("Art gallery could not be loaded.", error);
    const translations = window.siteTranslations?.fursona;
    const useEnglish = currentLang === "en";
    const message = translations?.galleryError || (useEnglish ? "Could not load the art gallery." : "Nie udało się załadować galerii sztuki.");
    const errorMessage = document.createElement("p");
    errorMessage.className = "gallery-error";
    errorMessage.textContent = message;
    galleryTrack.replaceChildren(errorMessage);
  } finally {
    galleryTrack.removeAttribute("aria-busy");
    updateGalleryControls();
  }
}

previousArtwork?.addEventListener("click", () => scrollGallery(-1));
nextArtwork?.addEventListener("click", () => scrollGallery(1));
galleryViewport?.addEventListener("scroll", scheduleGalleryControls, { passive: true });
window.addEventListener("resize", scheduleGalleryControls);

loadGallery();
