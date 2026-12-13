# Home Game

An iPhone home-screen app for one host to run a Texas Hold'em cash game. Buy-ins, clay chip colors, starting stacks, rebuys, a chip count (including a photo), and the settle-up all stay on the phone. There are no accounts and no database.

## Run it locally

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173 on your computer, or on the phone if you're on the same network. `npm run build` writes the static site to `dist/`. `npm run preview` serves that build and the photo-count proxy.

## Photo counting

`api.x.ai` does not answer browser calls. Since March 2026 the CORS preflight is rejected, so the phone never talks to xAI directly.

1. The host types an xAI API key in **Settings**. It is saved in `localStorage` on that phone only. It is not in backups and it is not in this repo.
2. A camera button on each player opens the phone camera (`<input type="file" accept="image/*" capture="environment">`). The photo is scaled down on the phone before it is sent.
3. The app POSTs the picture to **`/api/count-chips`** on the same origin, with the key in the `X-Api-Key` header.
4. The Vercel function (`api/count-chips.js`) forwards that body to `https://api.x.ai/v1/chat/completions` as `Authorization: Bearer …`, then returns the reply. The key is not logged or stored. `npm run dev` and `npm run preview` mount the same function.
5. The model is **`grok-4.7`**, which accepts images. The prompt lists this chip set's colors and printed labels and asks for JSON counts. The host reviews the counts and taps **Use these counts**. Nothing is applied on its own.

Photo tips, shown in the app: spread the chips so stacks stay short, shoot from above at a slight angle, and keep every chip in frame on a plain background.

## Money

Every amount is an integer number of cents.

- **Dollars:** printed `1` is $1.00.
- **Cents:** printed `1` is $0.01, `25` is $0.25, `100` is $1.00.
- Starting stacks use as few high chips as possible, hold back up to 2 chips per player for rebuys when that still makes the buy-in exactly, and give everyone the same stack. Cents mode, $20, five players, yellow excluded deals 15 white, 17 red, 8 green, 8 blue, 8 black, 1 pink. Without pink the most that can be dealt is $18.70.
- Settlement: players who paid cash are paid their chip value by the bank. Players on the book settle the fewest payments among themselves. If those two groups don't each end at zero, the difference goes through the bank so the drawer ends even when the count matches the money in play. The worked example (Dad pays Hugo $12.50, Mom pays Hugo $10, the bank pays Alex $47 and Sam $13 and ends even) is locked in `src/lib/settle.test.ts`.

## Install on an iPhone

The site has to be served over HTTPS.

1. Open the site in Safari.
2. Share → **Add to Home Screen**. The name is Home Game and the icon is the clay chip stack.
3. Open it from the icon. It runs standalone, full screen, and the service worker keeps it available offline after the first load. Photo counting still needs a network.

## Deploy on Vercel, from this Origin repo

Origin repos are private. Vercel only deploys those from a **Pro or Enterprise** team, not a Hobby team. There are no environment variables to set: the API key is typed on the phone.

1. Publish this draft repo under the name you want (the placeholder name works, a real name is easier to find).
2. In the [Vercel dashboard](https://vercel.com), **Add New… → Project**.
3. Choose **Continue with Origin**. Connect the Origin team that owns this repo, then pick the repository.
4. Framework preset **Vite**. Build command `npm run build`, output directory `dist`. Don't add an API key here.
5. **Deploy.** Vercel builds the static site and the `api/count-chips` function. The production URL is HTTPS.
6. On the iPhone, open that URL in Safari and add it to the Home Screen (above).
7. In the app, Standings → the gear → paste an xAI key from [console.x.ai](https://console.x.ai). Photo counting uses it from then on.

Later pushes to `main` deploy to production. Other branches and pull requests get preview URLs.

You can also connect Vercel from the repository's **Apps** tab on Origin; that sets up the same project.

## Backup

Standings, the roster, and chip sets live only on the phone. Settings → **Export backup** downloads a JSON file. **Import backup** replaces them. The API key is left out of the file.
