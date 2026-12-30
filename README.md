# Chess openings trainer

Live at https://chessopens.vercel.app

Learn and drill 3,865 named opening lines in the browser. No account, no server: progress is saved in your browser.

    npm install
    npm run dev

## What is in it

- **Openings**: every opening in the Lichess book. Search by name, ECO code or moves.
- **Play**: twelve bots, a friend by link, or two people on one device. The bots run from Pip, who plays almost at random, to full Stockfish (`src/lib/bots.ts`). Start from any opening, with or without a clock.
- **Game review**: Stockfish grades every move, draws the winning chances, gives both sides an accuracy score and lets you retry your mistakes. Works on games played here and on any pasted PGN. It runs in your browser.
- **Practice**: arrows show a new line once, then you play it from memory. Clean lines come back after 1, 3, 7, 16, 35 and 80 days. Lines with slips come back tomorrow.
- **Go deeper**: longer main lines and traps with explanations for the popular openings (`src/lib/deep.ts`).
- **Explorer**: ask Stockfish about a position, play any moves, see the opening's name and the book replies, and save your own lines to practise. Reads PGN.
- **Quiz**: a three-lives quiz.
- **Progress**: streak, totals per opening, board colours, backup and restore.

Keys: `H` hint, `Enter` next, arrow keys step through moves, `F` flips the board in games and the explorer, `1` to `4` in the quiz.

## Games with friends

The two browsers talk directly over WebRTC. [PeerJS](https://peerjs.com)'s free public service introduces them, and relays the moves if a direct link is not possible. Nothing is stored on a server, both players need the page open, and each player's browser can see the other's internet address.

## Search engines

The build writes a real HTML page for every opening and larger variation, with its own title, description, canonical address and structured data, plus `sitemap.xml` and `robots.txt`. If the site moves to another domain, change `SITE` in `src/lib/head.ts` and `origin` in `scripts/seo.mjs`.

## Development

    npm test         # logic tests
    npm run build    # type check and build to dist/
    npm run e2e      # drives the built app in Chromium, three groups at once (set CHROMIUM to its path if needed)
    npm run seo      # checks the built pages the way a crawler sees them
    npm run deep     # checks the hand-written lines with Stockfish
    npm run data     # rebuild src/data/openings.json from data/*.tsv

Opening data: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
Engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 lite (GPL-3.0), in `public/engine`.
Board and pieces: [chessground](https://github.com/lichess-org/chessground) (GPL-3.0-or-later), so this project is GPL-3.0-or-later too.
