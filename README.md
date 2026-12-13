# Home Game

An iPhone home-screen app for one host to run a Texas Hold'em cash game. Buy-ins, clay chip colors, starting stacks, rebuys, a chip count (by chips, by dollars, or by weight), and the settle-up all stay on the phone. There are no accounts and no database.

The site is hosted on GitHub Pages at [https://regenerous.github.io/poker-home-game/](https://regenerous.github.io/poker-home-game/).

## Run it locally

```bash
npm install
npm test
npm run dev
```

The dev server is at http://localhost:5173/poker-home-game/ because the app is built for that path. `npm run build` writes the static site to `dist/`. `npm run preview` serves that build the same way.

## Money

Every amount is an integer number of cents.

- **Dollars:** printed `1` is $1.00.
- **Cents:** printed `1` is $0.01, `25` is $0.25, `100` is $1.00.
- Starting stacks use as few high chips as possible, hold back up to 2 chips per player for rebuys when that still makes the buy-in exactly, and give everyone the same stack. Cents mode, $20, five players, yellow excluded deals 15 white, 17 red, 8 green, 8 blue, 8 black, 1 pink. Without pink the most that can be dealt is $18.70.
- Settlement: players who paid cash are paid their chip value by the bank. Players on the book settle the fewest payments among themselves. If those two groups don't each end at zero, the difference goes through the bank so the drawer ends even when the count matches the money in play. The worked example (Dad pays Hugo $12.50, Mom pays Hugo $10, the bank pays Alex $47 and Sam $13 and ends even) is locked in `src/lib/settle.test.ts`.

## Install on an iPhone

1. Open https://regenerous.github.io/poker-home-game/ in Safari.
2. Share → **Add to Home Screen**. The name is Home Game and the icon is the clay chip stack.
3. Open it from the icon. It runs standalone, and the service worker keeps it available offline after the first load.

## GitHub Pages

Pushes to `main` run `.github/workflows/pages.yml`, which tests, builds, and deploys with the official `actions/deploy-pages` action. The Vite base is `/poker-home-game/`, so the manifest, service worker, icons, and apple-touch-icon are served under that path.

If Pages is not already on: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Backup

Standings, the roster, and chip sets live only on the phone. Settings → **Export backup** downloads a JSON file. **Import backup** replaces them. Older backups that still mention a photo key are accepted, and those fields are ignored.
