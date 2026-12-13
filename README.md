# Home Game

An iPhone home-screen app for one host to run a Texas Hold'em cash game. Buy-ins, clay chip colors, starting stacks, rebuys, a chip count (including a photo), and the settle-up all stay on the phone. There are no accounts and no database.

The site is hosted on GitHub Pages at [https://regenerous.github.io/poker-home-game/](https://regenerous.github.io/poker-home-game/).

## Run it locally

```bash
npm install
npm test
npm run dev
```

The dev server is at http://localhost:5173/poker-home-game/ because the app is built for that path. `npm run build` writes the static site to `dist/`. `npm run preview` serves that build the same way.

## Photo counting

`api.x.ai` does not answer browser calls. The phone sends the picture to a Cloudflare Worker, which forwards it.

1. The host types an xAI API key in **Settings**. It is saved in `localStorage` on that phone only. It is not in backups and it is not in this repo.
2. **Photo proxy URL** is filled in from the build (`VITE_PHOTO_PROXY_URL`). The current default is `https://poker-home-game-proxy.regenerous.workers.dev/count-chips`. Replace it only to point at a different worker. Clear the field to go back to the built-in address.
3. A camera button on each player opens the phone camera (`<input type="file" accept="image/*" capture="environment">`). The photo is scaled down on the phone before it is sent.
4. The app POSTs a chat-completions JSON body to that URL, with the key in the `X-Api-Key` header.
5. The worker (`worker/`) allows only `https://regenerous.github.io` and localhost. It forwards the body to `https://api.x.ai/v1/chat/completions` as `Authorization: Bearer …` and returns the upstream status and body unchanged. The key is not logged or stored. No Cloudflare secret is required.
6. The model is **grok-4.7**. The host reviews the counts and taps **Use these counts**. Nothing is applied on its own.

If the proxy URL is missing, Settings and the camera sheet say so and do not send the photo.

Deploy or update the worker from this repo:

```bash
cd worker
npx wrangler deploy
```

The worker name in `wrangler.toml` is `poker-home-game-proxy`.

## Money

Every amount is an integer number of cents.

- **Dollars:** printed `1` is $1.00.
- **Cents:** printed `1` is $0.01, `25` is $0.25, `100` is $1.00.
- Starting stacks use as few high chips as possible, hold back up to 2 chips per player for rebuys when that still makes the buy-in exactly, and give everyone the same stack. Cents mode, $20, five players, yellow excluded deals 15 white, 17 red, 8 green, 8 blue, 8 black, 1 pink. Without pink the most that can be dealt is $18.70.
- Settlement: players who paid cash are paid their chip value by the bank. Players on the book settle the fewest payments among themselves. If those two groups don't each end at zero, the difference goes through the bank so the drawer ends even when the count matches the money in play. The worked example (Dad pays Hugo $12.50, Mom pays Hugo $10, the bank pays Alex $47 and Sam $13 and ends even) is locked in `src/lib/settle.test.ts`.

## Install on an iPhone

1. Open https://regenerous.github.io/poker-home-game/ in Safari.
2. Share → **Add to Home Screen**. The name is Home Game and the icon is the clay chip stack.
3. Open it from the icon. It runs standalone, and the service worker keeps it available offline after the first load. Photo counting still needs a network.

## GitHub Pages

Pushes to `main` run `.github/workflows/pages.yml`, which tests, builds, and deploys with the official `actions/deploy-pages` action. The Vite base is `/poker-home-game/`, so the manifest, service worker, icons, and apple-touch-icon are served under that path.

If Pages is not already on: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Backup

Standings, the roster, and chip sets live only on the phone. Settings → **Export backup** downloads a JSON file. **Import backup** replaces them. The API key and the proxy URL are left out of the file.
