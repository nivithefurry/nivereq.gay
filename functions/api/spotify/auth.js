function response(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function safeEqual(left, right) {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (a[index] || 0) ^ (b[index] || 0);
  }
  return difference === 0;
}

function loginForm(status = 200) {
  const errorMessage = status === 403 ? '<p role="alert" style="color:#a32645">Nieprawidłowy sekret albo żądanie z innej domeny. Spróbuj ponownie.</p>' : "";
  return response(`<!doctype html>
<html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spotify — ponowna autoryzacja</title>
<style>body{margin:0;padding:24px;background:#f4f7f5;color:#172b27;font:16px system-ui,sans-serif}.box{max-width:440px;margin:12vh auto;padding:28px;border:1px solid #dce5e1;border-radius:20px;background:#fff}h1{font-size:1.4rem}p{color:#51605b;line-height:1.5}label{display:block;margin:20px 0 8px;font-weight:600}input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #aebdb6;border-radius:10px;font:inherit}button{margin-top:14px;padding:12px 18px;border:0;border-radius:999px;background:#273b37;color:#fff;font:inherit;font-weight:650;cursor:pointer}</style>
<main class="box"><h1>Autoryzacja Spotify</h1><p>To prywatny ekran konfiguracji widżetu. Podaj sekret konfiguracji, aby rozpocząć lub odnowić autoryzację.</p>${errorMessage}<form method="post" action="/api/spotify/auth"><label for="setup-secret">Sekret konfiguracji</label><input id="setup-secret" name="setupSecret" type="password" autocomplete="current-password" required><button type="submit">Kontynuuj do Spotify</button></form></main></html>`, status);
}

async function getAuthPage({ env }) {
  if (!env.SPOTIFY_TOKEN_STORE || !env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET || !env.SPOTIFY_OAUTH_SETUP_SECRET || env.SPOTIFY_OAUTH_SETUP_SECRET.length < 32) {
    return response("<p>Spotify OAuth configuration is incomplete.</p>", 503);
  }
  return loginForm();
}

async function startSpotifyAuthorization({ env, request }) {
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  let sameOrigin = origin === "null" && fetchSite === "same-origin";
  if (origin && origin !== "null") {
    try {
      sameOrigin = new URL(origin).origin === new URL(request.url).origin;
    } catch {
      sameOrigin = false;
    }
  }
  if (!sameOrigin) {
    return response("<p>Cross-origin request rejected.</p>", 403);
  }

  const expected = env.SPOTIFY_OAUTH_SETUP_SECRET;
  if (!env.SPOTIFY_TOKEN_STORE || !env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET || !expected || expected.length < 32) {
    return response("<p>Spotify OAuth configuration is incomplete.</p>", 503);
  }

  const form = await request.formData().catch(() => null);
  const supplied = form?.get("setupSecret");
  if (typeof supplied !== "string" || supplied.length > 512 || !safeEqual(supplied, expected)) {
    return loginForm(403);
  }

  const state = crypto.randomUUID();
  await env.SPOTIFY_TOKEN_STORE.put(`oauth-state:${state}`, "authorized", { expirationTtl: 600 });
  const redirectUri = `${new URL(request.url).origin}/api/spotify/callback`;
  const authorize = new URL("https://accounts.spotify.com/authorize");
  authorize.search = new URLSearchParams({
    client_id: env.SPOTIFY_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri,
    scope: "user-read-currently-playing",
    state,
  });
  return Response.redirect(authorize, 302);
}

export async function onRequestGet(context) {
  try {
    return await getAuthPage(context);
  } catch (error) {
    console.error("Spotify auth page failed:", error instanceof Error ? error.message : "Unknown error");
    return response("<p>Nie udało się otworzyć konfiguracji Spotify. Sprawdź logi funkcji Pages.</p>", 500);
  }
}

export async function onRequestPost(context) {
  try {
    return await startSpotifyAuthorization(context);
  } catch (error) {
    console.error("Spotify authorization start failed:", error instanceof Error ? error.message : "Unknown error");
    return response("<p>Nie udało się rozpocząć autoryzacji Spotify. Sprawdź logi funkcji Pages.</p>", 500);
  }
}
