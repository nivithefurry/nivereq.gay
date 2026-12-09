let activeTrackId = null;
let progressStart = 0;
let currentProgress = 0;
let duration = 0;
let playing = false;
let raf = 0;

function formatTime(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function renderProgress() {
  const elapsed = Math.min(duration, currentProgress + (playing ? performance.now() - progressStart : 0));
  const percent = duration ? Math.min(100, elapsed / duration * 100) : 0;
  document.getElementById("progress-fill").style.width = `${percent}%`;
  document.getElementById("progress-current").textContent = formatTime(elapsed);
  document.querySelector(".progress-track").setAttribute("aria-valuenow", String(Math.round(percent)));
  if (playing && elapsed < duration) raf = requestAnimationFrame(renderProgress);
}

function setProgress(track, isPlaying) {
  cancelAnimationFrame(raf);
  duration = track.durationMs || 0;
  currentProgress = Math.min(track.progressMs || 0, duration);
  progressStart = performance.now();
  playing = isPlaying;
  document.getElementById("progress-duration").textContent = formatTime(duration);
  document.getElementById("track-progress").hidden = !duration;
  renderProgress();
}

async function updateSpotify() {
  try {
    await window.translationsReady;
    const response = await fetch("api/spotify", { headers: { "x-internal-request": "yes" } });
    if (!response.ok) throw new Error(`Spotify request failed (${response.status}).`);
    const status = await response.json();
    const track = status.track;
    const card = document.getElementById("spotify-link");
    const artwork = document.getElementById("album-art");
    const statusLabel = document.getElementById("status-label");
    if (!track) {
      card.hidden = true;
      document.getElementById("track-progress").hidden = true;
      cancelAnimationFrame(raf);
      return;
    }
    card.hidden = false;
    const isPlaying = Boolean(status.isPlaying);
    const title = `${track.artist} — ${track.name}`;
    const nextId = track.id || title;
    const changed = nextId !== activeTrackId;
    if (changed) {
      card.classList.add("fade-out");
      artwork.classList.add("fade-img");
      window.setTimeout(() => {
        document.getElementById("now-playing").textContent = title;
        document.getElementById("status-text").textContent = isPlaying
          ? window.siteTranslations.widgets.spotify.now
          : window.siteTranslations.widgets.spotify.paused;
        card.href = track.url || "https://open.spotify.com/";
        if (track.albumArt) artwork.src = track.albumArt;
        else artwork.removeAttribute("src");
        artwork.alt = `${track.album} album artwork`;
        activeTrackId = nextId;
        card.classList.remove("fade-out");
        artwork.classList.remove("fade-img");
      }, 220);
    } else {
      document.getElementById("status-text").textContent = isPlaying
        ? window.siteTranslations.widgets.spotify.now
        : window.siteTranslations.widgets.spotify.paused;
    }
    document.getElementById("live-dot").classList.toggle("active", isPlaying);
    statusLabel.classList.toggle("active", isPlaying);
    setProgress(track, isPlaying);
  } catch (error) {
    console.info("Spotify live status is unavailable; keeping the last displayed state.", error);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  updateSpotify();
  window.setInterval(updateSpotify, 20_000);
});
