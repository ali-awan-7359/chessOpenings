# Chess openings trainer

Live at https://chessopens.vercel.app

Learn and drill 3,865 named opening lines in the browser. No account, no server: progress is saved in your browser.

    npm install
    npm run dev

## What is in it

- **Openings**: every opening in the Lichess book. Search by name, ECO code or moves.
- **Practice**: arrows show a new line once, then you play it from memory. Clean lines come back after 1, 3, 7, 16, 35 and 80 days. Lines with slips come back tomorrow.
- **Explorer**: play any moves, see the opening's name and the book replies, and save your own lines to practise. Reads PGN.
- **Name it**: a three-lives quiz.
- **Progress**: streak, totals per opening, board colours, backup and restore.

Keys: `H` hint, `Enter` next, arrow keys and `F` (flip) in the explorer, `1` to `4` in the quiz.

## Search engines

The build writes a real HTML page for every opening and larger variation, with its own title, description, canonical address and structured data, plus `sitemap.xml` and `robots.txt`. If the site moves to another domain, change `SITE` in `src/lib/head.ts` and `origin` in `scripts/seo.mjs`.

## Development

    npm test         # logic tests
    npm run build    # type check and build to dist/
    npm run e2e      # drives the built app in Chromium (set CHROMIUM to its path if needed)
    npm run seo      # checks the built pages the way a crawler sees them
    npm run data     # rebuild src/data/openings.json from data/*.tsv

Opening data: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
Board and pieces: [chessground](https://github.com/lichess-org/chessground) (GPL-3.0-or-later), so this project is GPL-3.0-or-later too.
