export async function onRequestGet({ env, request }) {
  const store = env.SPOTIFY_TOKEN_STORE;
  if (!store || !env.SPOTIFY_CLIENT_ID) return new Response("Configure SPOTIFY_TOKEN_STORE and SPOTIFY_CLIENT_ID first.", { status: 500 });
  const state = crypto.randomUUID();
  await store.put(`oauth-state:${state}`, "valid", { expirationTtl: 600 });
  const redirectUri = `${new URL(request.url).origin}/api/spotify/callback`;
  const authorize = new URL("https://accounts.spotify.com/authorize");
  authorize.search = new URLSearchParams({ client_id: env.SPOTIFY_CLIENT_ID, response_type: "code", redirect_uri: redirectUri, scope: "user-read-currently-playing", state });
  return Response.redirect(authorize, 302);
}
