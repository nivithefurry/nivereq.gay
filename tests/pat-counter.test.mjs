import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const apiSource = await readFile(new URL("../functions/api/pat.js", import.meta.url), "utf8");
const { onRequestGet, onRequestPost } = await import(`data:text/javascript;base64,${Buffer.from(apiSource).toString("base64")}`);

function makeKV(initialCount = "0") {
  const values = new Map([["count", initialCount]]);
  return {
    async get(key) { return values.get(key) ?? null; },
    async put(key, value) { values.set(key, value); },
    values,
  };
}

function makeApiRequest({ origin = "https://site.example", body = { amount: 1 } } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (origin !== null) headers.Origin = origin;
  return new Request("https://site.example/api/pat", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

class FakeElement {
  constructor() {
    this.textContent = "";
    this.disabled = false;
    this.listeners = {};
    this.classes = new Set();
    this.classList = {
      add: (name) => this.classes.add(name),
      remove: (name) => this.classes.delete(name),
    };
  }

  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }

  get offsetWidth() {
    return 1;
  }
}

async function settleMicrotasks() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

test("GET returns the current KV total; successful pats increment it", async () => {
  const env = { PAT_COUNTER: makeKV("41") };
  const initial = await onRequestGet({ env });
  assert.deepEqual(await initial.json(), { success: true, count: 41 });

  const response = await onRequestPost({ env, request: makeApiRequest({ body: { amount: 3 } }) });
  assert.deepEqual(await response.json(), { success: true, accepted: true, count: 44 });
  assert.equal(await env.PAT_COUNTER.get("count"), "44");
});

test("pats have no application rate limit", async () => {
  const env = { PAT_COUNTER: makeKV("0") };
  let response;
  for (let index = 0; index < 150; index += 1) {
    response = await onRequestPost({ env, request: makeApiRequest() });
    assert.equal(response.status, 200);
  }
  assert.deepEqual(await response.json(), { success: true, accepted: true, count: 150 });
});

test("cross-origin and missing-Origin requests are rejected without changing KV", async () => {
  const env = { PAT_COUNTER: makeKV("8") };
  const crossOrigin = await onRequestPost({ env, request: makeApiRequest({ origin: "https://attacker.example" }) });
  assert.equal(crossOrigin.status, 403);
  const missingOrigin = await onRequestPost({ env, request: makeApiRequest({ origin: null }) });
  assert.equal(missingOrigin.status, 403);
  assert.equal(await env.PAT_COUNTER.get("count"), "8");
});

test("invalid input and storage errors do not change the count", async () => {
  const kv = makeKV("12");
  const env = { PAT_COUNTER: kv };
  const invalid = await onRequestPost({ env, request: makeApiRequest({ body: { amount: 11 } }) });
  assert.equal(invalid.status, 400);
  assert.equal(await kv.get("count"), "12");

  const brokenEnv = { PAT_COUNTER: { get: async () => "12", put: async () => { throw new Error("KV unavailable"); } } };
  const failed = await onRequestPost({ env: brokenEnv, request: makeApiRequest() });
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).success, false);
});

test("Spotify API rejects cross-origin requests and returns currently playing track data", async () => {
  const spotifySource = await readFile(new URL("../functions/api/spotify.js", import.meta.url), "utf8");
  const { onRequestGet } = await import(`data:text/javascript;base64,${Buffer.from(spotifySource).toString("base64")}`);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes("accounts.spotify.com")
    ? Response.json({ access_token: "test-access-token" })
    : Response.json({ is_playing: true, progress_ms: 84_000, item: {
      id: "track-id", name: "Test track", artists: [{ name: "Test artist" }], duration_ms: 227_000,
      album: { name: "Test album", images: [{ url: "https://example.com/art.jpg" }] },
      external_urls: { spotify: "https://open.spotify.com/track/track-id" },
    } });
  const env = { SPOTIFY_CLIENT_ID: "test-id", SPOTIFY_CLIENT_SECRET: "test-secret", SPOTIFY_REFRESH_TOKEN: "test-refresh" };
  const request = (headers) => new Request("https://nivereq.cafe/api/spotify", { headers });
  try {
    const crossOrigin = await onRequestGet({
      env,
      request: request({ Origin: "https://attacker.example" }),
    });
    assert.equal(crossOrigin.status, 403);

    const sameOrigin = await onRequestGet({
      env,
      request: request({ Origin: "https://nivereq.cafe" }),
    });
    assert.equal(sameOrigin.status, 200);
    assert.deepEqual(await sameOrigin.json(), {
      isPlaying: true,
      track: {
        id: "track-id", name: "Test track", artist: "Test artist", album: "Test album",
        albumArt: "https://example.com/art.jpg", durationMs: 227_000, progressMs: 84_000,
        url: "https://open.spotify.com/track/track-id",
      },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Spotify keeps the last track visible as paused when playback returns 204", async () => {
  const spotifySource = await readFile(new URL("../functions/api/spotify.js", import.meta.url), "utf8");
  const { onRequestGet: getSpotify } = await import(`data:text/javascript;base64,${Buffer.from(spotifySource).toString("base64")}`);
  const values = new Map([["refresh-token", "test-refresh"], ["last-good", JSON.stringify({
    data: {
      isPlaying: true,
      track: { id: "track-id", name: "Test track", artist: "Test artist", album: "Test album", albumArt: null, durationMs: 200_000, progressMs: 50_000, url: "https://open.spotify.com/" },
    },
    observedAt: 1_000,
  })]]);
  const store = {
    async get(key, type) {
      const value = values.get(key);
      if (value == null || type !== "json") return value ?? null;
      return JSON.parse(value);
    },
    async put(key, value) { values.set(key, value); },
  };
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  globalThis.fetch = async (url) => String(url).includes("accounts.spotify.com")
    ? Response.json({ access_token: "test-access-token" })
    : new Response(null, { status: 204 });
  Date.now = () => 5_000;
  try {
    const response = await getSpotify({
      env: { SPOTIFY_CLIENT_ID: "test-id", SPOTIFY_CLIENT_SECRET: "test-secret", SPOTIFY_TOKEN_STORE: store },
      request: new Request("https://nivereq.cafe/api/spotify"),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      isPlaying: false,
      track: { id: "track-id", name: "Test track", artist: "Test artist", album: "Test album", albumArt: null, durationMs: 200_000, progressMs: 54_000, url: "https://open.spotify.com/" },
    });
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});

test("Spotify OAuth only starts after the private setup secret is submitted", async () => {
  const authSource = await readFile(new URL("../functions/api/spotify/auth.js", import.meta.url), "utf8");
  const { onRequestGet, onRequestPost } = await import(`data:text/javascript;base64,${Buffer.from(authSource).toString("base64")}`);
  const values = new Map();
  const store = {
    async get(key) { return values.get(key) ?? null; },
    async put(key, value, options) { values.set(key, value); assert.equal(options.expirationTtl, 600); },
  };
  const setupSecret = "a".repeat(64);
  const env = {
    SPOTIFY_CLIENT_ID: "test-client",
    SPOTIFY_CLIENT_SECRET: "test-client-secret",
    SPOTIFY_OAUTH_SETUP_SECRET: setupSecret,
    SPOTIFY_TOKEN_STORE: store,
  };
  const base = "https://nivereq.cafe/api/spotify/auth";
  const formRequest = (secret, origin = "https://nivereq.cafe", fetchSite = "same-origin") => new Request(base, {
    method: "POST",
    headers: { Origin: origin, "Sec-Fetch-Site": fetchSite, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ setupSecret: secret }),
  });

  const page = await onRequestGet({ env, request: new Request(base) });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /type="password"/);
  assert.equal(values.size, 0);

  const crossOrigin = await onRequestPost({ env, request: formRequest(setupSecret, "https://attacker.example") });
  assert.equal(crossOrigin.status, 403);
  const wrongSecret = await onRequestPost({ env, request: formRequest("wrong-secret") });
  assert.equal(wrongSecret.status, 403);
  const opaqueCrossOrigin = await onRequestPost({ env, request: formRequest(setupSecret, "null", "cross-site") });
  assert.equal(opaqueCrossOrigin.status, 403);
  assert.equal(values.size, 0);

  const authorized = await onRequestPost({ env, request: formRequest(setupSecret, "null") });
  assert.equal(authorized.status, 302);
  const authorizeUrl = new URL(authorized.headers.get("Location"));
  assert.equal(authorizeUrl.origin, "https://accounts.spotify.com");
  assert.equal(values.get(`oauth-state:${authorizeUrl.searchParams.get("state")}`), "authorized");
});

test("Discord avatar endpoint resolves the current animated avatar and can fall back to default", async () => {
  const avatarSource = await readFile(new URL("../functions/api/discord-avatar.js", import.meta.url), "utf8");
  const { onRequestGet } = await import(`data:text/javascript;base64,${Buffer.from(avatarSource).toString("base64")}`);
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({
      success: true,
      data: { discord_user: { id: "1305678814046588949", avatar: "a_0123456789abcdef" } },
    });
    const animated = await onRequestGet();
    assert.equal(animated.status, 200);
    assert.deepEqual(await animated.json(), {
      success: true,
      url: "https://cdn.discordapp.com/avatars/1305678814046588949/a_0123456789abcdef.gif?size=512",
    });

    globalThis.fetch = async () => Response.json({
      success: true,
      data: { discord_user: { id: "1305678814046588949", avatar: null } },
    });
    const defaultAvatar = await onRequestGet();
    assert.equal(defaultAvatar.status, 200);
    assert.match((await defaultAvatar.json()).url, /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/\d\.png$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("frontend keeps the confirmed count on errors and accepts a later retry", async () => {
  const source = await readFile(new URL("../public/js/Utility/pat.js", import.meta.url), "utf8");
  const avatar = new FakeElement();
  const button = new FakeElement();
  const count = new FakeElement();
  const message = new FakeElement();
  const timeouts = new Map();
  const requests = [];
  let timerId = 0;
  const response = (status, body) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    json: async () => body,
  });
  const fetch = (_url, options = {}) => {
    if (!options.method) return Promise.resolve(response(200, { success: true, count: 40 }));
    return new Promise((resolve, reject) => requests.push({ options, resolve, reject }));
  };
  const window = {
    setTimeout(callback, delay) {
      const id = ++timerId;
      timeouts.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); },
  };
  const document = {
    documentElement: { lang: "en" },
    querySelector: (selector) => selector === ".hero-avatar" ? avatar : button,
    getElementById: (id) => id === "pat-count" ? count : message,
  };
  vm.runInNewContext(source, { document, window, fetch, console: { info() {} }, Date });
  await settleMicrotasks();
  assert.equal(count.textContent, "40");

  avatar.listeners.click();
  avatar.listeners.click();
  const firstTimer = [...timeouts].find(([, timer]) => timer.delay === 450);
  timeouts.delete(firstTimer[0]);
  firstTimer[1].callback();
  await settleMicrotasks();
  assert.equal(JSON.parse(requests[0].options.body).amount, 2);
  requests[0].resolve(response(200, { success: true, accepted: true, count: 42 }));
  await settleMicrotasks();
  assert.equal(count.textContent, "42");

  avatar.listeners.click();
  const secondTimer = [...timeouts].find(([, timer]) => timer.delay === 450);
  timeouts.delete(secondTimer[0]);
  secondTimer[1].callback();
  await settleMicrotasks();
  requests[1].reject(new Error("network offline"));
  await settleMicrotasks();
  assert.equal(count.textContent, "42");
  assert.match(message.textContent, /did not sync/);

  avatar.listeners.click();
  const thirdTimer = [...timeouts].find(([, timer]) => timer.delay === 450);
  timeouts.delete(thirdTimer[0]);
  thirdTimer[1].callback();
  await settleMicrotasks();
  requests[2].resolve(response(200, { success: true, accepted: true, count: 43 }));
  await settleMicrotasks();
  assert.equal(count.textContent, "43");
});
