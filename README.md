# nivereq's website

A bilingual personal website for nivereq, a creator, streamer, developer, photographer, and furry from Krakow. It includes a profile, fursona information and artwork gallery, plus live Spotify, Discord, and pat-counter widgets.

## Technology

- Static HTML and CSS (shared design tokens and light/dark themes in `public/css/main.css`)
- Lexend for display type, self-hosted as a Latin/Polish subset (`public/assets/fonts/lexend-latin.woff2`, built from `Lexend.ttf`)
- Vanilla JavaScript with shared Polish and English JSON dictionaries
- Cloudflare Pages Functions for Spotify playback status and the pat counter
- Lanyard API for the home-page Discord avatar
- Cloudflare Pages for hosting

The static website has no build step; its deployable files are in `public/`, and `functions/` contains Pages Functions. The separate local art manager uses Node.js, documented below.

The home-page avatar is refreshed from the Discord profile through Lanyard. The Discord account must join the [Lanyard server](https://discord.gg/lanyard) for its API to expose the profile; until then, the local `public/assets/img/avatar.gif` remains as the fallback.

## Local development

Open `public/index.html` with Live Server. The included `.vscode/settings.json` sets `public/` as Live Server's root, so the site is served from `http://127.0.0.1:5500/` with the HTML, styles, scripts, and translations all under the same web root.

The home page and fursona page each use one HTML file. Their translations are in `public/i18n/pl.json` and `public/i18n/en.json`; `?lang=pl` and `?lang=en` select a language. The live widgets use Cloudflare Pages Functions and need a Pages-compatible local runtime to work locally.

## Project layout

```text
functions/api/       Cloudflare Pages API functions
public/              Static site output
public/data/         Artwork gallery data
public/fursona/      Fursona page
public/i18n/         Polish and English translations
public/js/           Site scripts and widgets
art-manager/         Private Node.js utility for managing gallery artwork
```

The gallery manager uses SQLite outside `public/`. See [art-manager/README.md](art-manager/README.md) for setup, repeatable import, local management, backups, and the explicit export step that updates `public/data/arts.json`.

## Configuration

The Pages Functions read these Cloudflare environment bindings:

- `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` as encrypted Pages secrets
- `SPOTIFY_OAUTH_SETUP_SECRET` as a long random secret (at least 32 characters) used to protect Spotify account linking and reauthorization
- `SPOTIFY_TOKEN_STORE` as a Cloudflare KV namespace binding. OAuth stores the refresh token here; tokens are never sent to the browser.
- `PAT_COUNTER` as the KV namespace for the pat counter

Set secrets and bindings in the Cloudflare Pages project settings. Do not commit credentials.

### Spotify Developer setup

1. Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and copy its Client ID and Client Secret into the Cloudflare Pages environment (production and preview as appropriate). `.env.example` lists the variable names; never put real credentials there.
2. Create a KV namespace and bind it to the Pages project using the exact binding name `SPOTIFY_TOKEN_STORE`.
3. Add this exact Redirect URI to the Spotify app, separately for each deployment hostname: `https://YOUR_SITE_HOST/api/spotify/callback` (for example, production and a local Pages dev hostname each require their own URI). The URI must exactly match the hostname used to authorize.
4. Generate a private setup secret (for example with `openssl rand -hex 32`) and add it as the encrypted Pages secret `SPOTIFY_OAUTH_SETUP_SECRET`. Do not commit or share it.
5. Deploy, then open `https://YOUR_SITE_HOST/api/spotify/auth`. Enter the setup secret, sign into the Spotify account whose playback should appear, and approve `user-read-currently-playing`. Only a request with the secret can create a valid OAuth state; the callback accepts only these authorized, short-lived states before it can store or replace the refresh token.
6. Spotify status is fetched through `/api/spotify`; responses are cached in KV for 20 seconds. The browser animates progress between polls. Keep `SPOTIFY_OAUTH_SETUP_SECRET` private; use the same protected flow to reauthorize after Spotify refresh token expiry.

For local development, use a Pages-compatible runtime with the same KV binding and configure the callback URI for that local runtime hostname in the Spotify dashboard. The redirect URI used at authorization must be exactly the same one sent during token exchange.

Patting has no application rate limit. The Pages Function requires an `Origin` matching the site's origin and rejects missing or cross-origin requests. The global count is stored in KV under the `count` key.

KV is eventually consistent and does not support atomic increment operations. If multiple pats update the same key concurrently, one update can overwrite another. KV also limits writes to the same key to one per second, so a burst may be rejected by the storage service. This setup uses only the existing Pages Function and KV binding; it does not require a separate Worker, Durable Object, or secret.

Run the pat counter checks with `node tests/pat-counter.test.mjs` (Node.js 22.13+).

## Deployment

Connect the repository to Cloudflare Pages and set the build output directory to `public` (with the repository root as the project root). Pages deploys files from that output directory; `art-manager/` is outside it and is not part of the published site. Do not set the repository root as the output directory. No build command is required. The production site is [nivereq.cafe](https://nivereq.cafe).

## Public profiles and contact

- YouTube: [nivithefurry](https://youtube.com/@nivithefurry)
- Twitch: [nivithefurry](https://twitch.tv/nivithefurry)
- Instagram: [nivithefurry](https://instagram.com/nivithefurry)
- TikTok: [nivithefurry](https://tiktok.com/@nivithefurry)
- Email: [nivereq@aethers.pl](mailto:nivereq@aethers.pl)

## Rights

Copyright © 2025–2026 @nivereq. All rights reserved. Artwork in the gallery is credited to its respective artists.
