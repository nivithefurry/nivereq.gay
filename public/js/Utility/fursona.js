const referenceButton = document.getElementById("fursona-image-button");
const referenceModal = document.getElementById("image-modal");
const referenceImage = document.getElementById("modal-img");
const copyStatus = document.getElementById("copy-status");

referenceButton?.addEventListener("click", () => {
  if (!referenceModal || !referenceImage) return;
  referenceImage.src = document.getElementById("fursona-img").src;
  openLightbox(referenceModal, referenceButton);
});

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for browsers or contexts without the async Clipboard API.
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Copy command was rejected.");
}

window.translationsReady.then(() => {
  const copyLabel = window.siteTranslations?.fursona?.copyColor || "Copy color";
  const copiedLabel = window.siteTranslations?.fursona?.copied || "Copied!";
  document.querySelectorAll(".color-swatch").forEach((swatch) => {
    const color = swatch.dataset.color;
    const label = swatch.querySelector(".color-swatch-label span");
    let resetTimer;
    const name = swatch.querySelector(".color-swatch-name")?.textContent.trim();
    swatch.setAttribute("aria-label", name ? `${copyLabel} ${color} — ${name}` : `${copyLabel} ${color}`);
    swatch.addEventListener("click", async () => {
      try {
        await copyText(color);
        window.clearTimeout(resetTimer);
        label.textContent = copiedLabel;
        if (copyStatus) copyStatus.textContent = `${copiedLabel} ${color}`;
        swatch.classList.remove("copied");
        void swatch.offsetWidth;
        swatch.classList.add("copied");
        resetTimer = window.setTimeout(() => {
          label.textContent = color;
          swatch.classList.remove("copied");
        }, 900);
      } catch (error) {
        console.info("Clipboard access is unavailable.", error);
      }
    });
  });
});
