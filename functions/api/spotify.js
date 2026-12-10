const CACHE_KEY = "currently-playing";
const CACHE_TTL = 20;

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function token(env) {
  let refresh = env.SPOTIFY_REFRESH_TOKEN;
  if (env.SPOTIFY_TOKEN_STORE) refresh = await env.SPOTIFY_TOKEN_STORE.get("refresh-token") || refresh;
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET || !refresh) throw new Error("Spotify is not configured.");
  const credentials = btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`);
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
  });
  if (!response.ok) throw new Error(`Spotify token refresh failed (${response.status}).`);
  const data = await response.json();
  if (data.refresh_token && env.SPOTIFY_TOKEN_STORE) await env.SPOTIFY_TOKEN_STORE.put("refresh-token", data.refresh_token);
  return data.access_token;
}

export async function onRequestGet({ env, request }) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).origin !== new URL(request.url).origin) return json({ error: "Cross-origin request rejected." }, 403);
  const store = env.SPOTIFY_TOKEN_STORE;
  try {
    const cached = store && await store.get(CACHE_KEY, "json");
    if (cached && cached.expiresAt > Date.now()) return json(cached.data);
  } catch { /* Continue with Spotify; the cache is an optimization. */ }

  try {
    const accessToken = await token(env);
    const response = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (response.status === 204) {
      const empty = { isPlaying: false, track: null };
      if (store) await store.put(CACHE_KEY, JSON.stringify({ data: empty, expiresAt: Date.now() + CACHE_TTL * 1000 }), { expirationTtl: CACHE_TTL });
      return json(empty);
    }
    if (response.status === 401) throw new Error("Spotify authorization expired.");
    if (response.status === 429) throw new Error("Spotify rate limit reached.");
    if (!response.ok) throw new Error(`Spotify API failed (${response.status}).`);
    const data = await response.json();
    const track = data.item;
    const output = !track ? { isPlaying: false, track: null } : {
      isPlaying: Boolean(data.is_playing),
      track: {
        id: track.id, name: track.name,
        artist: track.artists?.map((artist) => artist.name).join(", ") || "",
        album: track.album?.name || "",
        albumArt: track.album?.images?.[0]?.url || null,
        durationMs: track.duration_ms,
        progressMs: data.progress_ms || 0,
        url: track.external_urls?.spotify || "https://open.spotify.com/",
      },
    };
    if (store) {
      await store.put(CACHE_KEY, JSON.stringify({ data: output, expiresAt: Date.now() + CACHE_TTL * 1000 }), { expirationTtl: CACHE_TTL });
      if (output.track) await store.put("last-good", JSON.stringify(output));
    }
    return json(output);
  } catch (error) {
    // Keep diagnostics server-side; never log tokens, credentials, or request headers.
    console.error("Spotify currently-playing request failed:", error instanceof Error ? error.message : "Unknown error");
    try {
      const last = store && await store.get("last-good", "json");
      if (last) return json({ ...last, stale: true });
    } catch { /* No cached state available. */ }
    return json({ error: "Spotify status is temporarily unavailable." }, 502);
  }
}
