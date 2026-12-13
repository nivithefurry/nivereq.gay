const SPOTIFY_POLL_INTERVAL = 20_000;

let activeTrackId = null;
let progressStart = 0;
let currentProgress = 0;
let duration = 0;
let playing = false;
let raf = 0;
let lastRenderedSecond = -1;
let hasShownTrack = false;
let lastSpotifyUpdate = 0;

const spotifyElements = {
  card: document.getElementById("spotify-link"),
  empty: document.getElementById("spotify-empty"),
  artwork: document.getElementById("album-art"),
  statusLabel: document.getElementById("status-label"),
  statusText: document.getElementById("status-text"),
  track: document.getElementById("now-playing"),
  liveDot: document.getElementById("live-dot"),
  progress: document.getElementById("track-progress"),
  progressFill: document.getElementById("progress-fill"),
  progressTrack: document.querySelector(".progress-track"),
  progressCurrent: document.getElementById("progress-current"),
  progressDuration: document.getElementById("progress-duration"),
};

function spotifyText(key, fallback) {
  const value = window.siteTranslations?.widgets?.spotify?.[key];
  return typeof value === "string" ? value : fallback;
}

function formatTime(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function renderProgress() {
  const elapsed = Math.min(duration, currentProgress + (playing ? performance.now() - progressStart : 0));
  const ratio = duration ? Math.min(1, elapsed / duration) : 0;
  spotifyElements.progressFill.style.transform = `scaleX(${ratio})`;
  const second = Math.floor(elapsed / 1000);
  if (second !== lastRenderedSecond) {
    lastRenderedSecond = second;
    spotifyElements.progressCurrent.textContent = formatTime(elapsed);
    spotifyElements.progressTrack.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
  }
  if (playing && elapsed < duration) raf = requestAnimationFrame(renderProgress);
}

function setProgress(track, isPlaying) {
  cancelAnimationFrame(raf);
  duration = track.durationMs || 0;
  currentProgress = Math.min(track.progressMs || 0, duration);
  progressStart = performance.now();
  playing = isPlaying;
  lastRenderedSecond = -1;
  spotifyElements.progressDuration.textContent = formatTime(duration);
  spotifyElements.progress.hidden = !duration;
  renderProgress();
}

function showEmptyState(message) {
  cancelAnimationFrame(raf);
  spotifyElements.card.hidden = true;
  spotifyElements.progress.hidden = true;
  spotifyElements.empty.textContent = message;
  spotifyElements.empty.hidden = false;
}

function renderStatusText(isPlaying) {
  spotifyElements.statusText.textContent = isPlaying
    ? spotifyText("now", "Currently listening")
    : spotifyText("paused", "Paused");
}

async function updateSpotify() {
  lastSpotifyUpdate = Date.now();
  try {
    await window.translationsReady;
    const response = await fetch("api/spotify", { headers: { "x-internal-request": "yes" } });
    if (!response.ok) throw new Error(`Spotify request failed (${response.status}).`);
    const status = await response.json();
    const track = status.track;
    const { card, artwork } = spotifyElements;
    if (!track) {
      hasShownTrack = false;
      activeTrackId = null;
      showEmptyState(spotifyText("idle", "Nothing is playing right now."));
      return;
    }

    const isPlaying = Boolean(status.isPlaying);
    const title = `${track.artist} — ${track.name}`;
    const nextId = track.id || title;
    const changed = nextId !== activeTrackId;
    spotifyElements.empty.hidden = true;
    card.hidden = false;

    const applyTrack = () => {
      spotifyElements.track.textContent = title;
      renderStatusText(isPlaying);
      card.href = track.url || "https://open.spotify.com/";
      if (track.albumArt) artwork.src = track.albumArt;
      else artwork.removeAttribute("src");
      artwork.alt = spotifyText("albumArt", "{album} album artwork").replace("{album}", track.album || "");
      activeTrackId = nextId;
      card.classList.remove("fade-out");
      artwork.classList.remove("fade-img");
    };

    if (changed && hasShownTrack) {
      card.classList.add("fade-out");
      artwork.classList.add("fade-img");
      window.setTimeout(applyTrack, 220);
    } else if (changed) {
      applyTrack();
    } else {
      renderStatusText(isPlaying);
    }
    hasShownTrack = true;
    spotifyElements.liveDot.classList.toggle("active", isPlaying);
    spotifyElements.statusLabel.classList.toggle("active", isPlaying);
    setProgress(track, isPlaying);
  } catch (error) {
    console.info("Spotify live status is unavailable; keeping the last displayed state.", error);
    if (!hasShownTrack) showEmptyState(spotifyText("unavailable", "Spotify status is unavailable right now."));
  }
}

if (spotifyElements.card) {
  updateSpotify();
  // Skip polling while the tab is hidden; refresh as soon as it becomes visible again.
  window.setInterval(() => {
    if (!document.hidden) updateSpotify();
  }, SPOTIFY_POLL_INTERVAL);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - lastSpotifyUpdate >= SPOTIFY_POLL_INTERVAL) updateSpotify();
  });
}
