export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const store = env.SPOTIFY_TOKEN_STORE;
  if (!store || !state || !code || !env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return new Response("Spotify authorization could not be completed.", { status: 400 });
  const stateKey = `oauth-state:${state}`;
  if (await store.get(stateKey) !== "authorized") return new Response("Invalid or expired OAuth state.", { status: 400 });
  await store.delete(stateKey);
  const redirectUri = `${url.origin}/api/spotify/callback`;
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),
  });
  if (!response.ok) return new Response("Spotify token exchange failed. Check the client credentials and Redirect URI.", { status: 502 });
  const tokens = await response.json();
  if (!tokens.refresh_token) return new Response("Spotify did not return a refresh token. Reauthorize the app.", { status: 502 });
  await store.put("refresh-token", tokens.refresh_token);
  return new Response("Spotify connected. You can close this page.", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
