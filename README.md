<div align="center">

<a href="https://chessopens.vercel.app"><img src="public/og.png" alt="Chess openings trainer" width="720"></a>

# Chess openings trainer

Learn openings, drill them until they stick, then try them on a bot or a friend.<br>
Free, with no account and no ads.

**[Play it at chessopens.vercel.app](https://chessopens.vercel.app)**

[Openings](https://chessopens.vercel.app) · [Play](https://chessopens.vercel.app/play) · [Game review](https://chessopens.vercel.app/review) · [Quiz](https://chessopens.vercel.app/name-the-opening)

</div>

![Game review on a computer: a mistake marked on the board, with accuracy scores and move grades](docs/review.png)

<p align="center">
  <img src="docs/phone-bots.png" alt="Choosing a bot on a phone" width="32%">
  <img src="docs/phone-game.png" alt="Playing Bruno on a phone" width="32%">
  <img src="docs/phone-review.png" alt="Game review on a phone" width="32%">
</p>

## Features

### Learn openings

- **3,865 named lines** from the Lichess opening book. Search by name, ECO code or moves.
- **Practice that adapts.** Arrows show you a new line once, then you play it from memory. Lines you get right come back after 1, 3, 7, 16, 35 and 80 days. Lines you slip on come back tomorrow.
- **Longer main lines and traps**, with explanations, for the popular openings.
- **Explorer.** Play any moves, see the opening's name and the book replies, ask Stockfish, and save your own lines to practise.
- **Quiz.** Name the opening from the board. You have three lives.

### Play

Play one of twelve bots, send a friend a link, or share one device. Start from move one or from any opening, with or without a clock.

| Just for fun | |
|---|---|
| **Pip** | Learned the rules this morning. |
| **Dot** | Loves pawns and forgets the rest. |
| **Bruno** | Takes anything he can reach. |
| **Echo** | Copies your moves. Set a trap for that. |
| **Queenie** | Brings her queen out early and never takes her home. |

| Learning | |
|---|---|
| **Benji** | Knows the basics, still leaves pieces hanging. |
| **Rosa** | Every game is a gambit. |
| **Otis** | Sensible moves, with the odd slip. |

| Serious | |
|---|---|
| **Ingrid** | A steady club player, set to about 1900. |
| **Viktor** | Punishes loose moves, set to about 2200. |
| **Selene** | Very hard to beat, set to about 2600. |
| **Stockfish** | No limits. |

The numbers are Stockfish's own strength settings, not chess.com or Lichess ratings.

### Review your games

Stockfish grades every move from Brilliant to Blunder, graphs the winning chances and gives both players an accuracy score. Jump to a mistake and try to find the better move yourself. It works on games you play here and on any PGN you paste in.

### Themes

Five looks for the whole site: Charcoal (the default), Club green, Midnight, Rosewood and Daylight. Four board colours to go with them.

### Keyboard shortcuts

| Key | Where | What it does |
|---|---|---|
| `←` `→` | Any board with moves | Step back and forward |
| `↑` `↓` | Explorer, review | Go to the start or end |
| `F` | Games, explorer, review | Flip the board |
| `H` | Practice | Hint |
| `Enter` | Practice, quiz | Next |
| `1` to `4` | Quiz | Pick an answer |

## Run it yourself

You need Node.js 22 (22.12 or newer), 24 or 26.

```sh
git clone https://github.com/ali-awan-7359/chessOpenings.git
cd chessOpenings
npm install
npm run dev
```

There is nothing else to set up: no database, API keys or environment variables.

## How it works

It is a static site built with React, TypeScript and Vite. There is no backend of its own.

- **Your data** stays in your browser's storage. You can back it up and restore it from the Progress page.
- **Stockfish** runs on your own device, in a Web Worker. Weaker bots pick from its less accurate moves, and some have a habit of their own, such as grabbing pieces.
- **Friend games** connect the two browsers directly over WebRTC. [PeerJS](https://peerjs.com)'s free public service introduces them, and relays the moves if a direct link is not possible. Both players need to keep the page open, and each player's browser can see the other's internet address.
- **Search engines** get a real HTML page for every opening and larger variation, written at build time.

| Path | What is there |
|---|---|
| `src/views` | One file per screen |
| `src/components` | Board, score sheet and other shared parts |
| `src/lib` | The logic: practice, bots, engine, review, online games |
| `src/lib/deep.ts` | The hand-written longer lines and traps |
| `data` | The Lichess opening tables |
| `scripts` | Build steps and checks |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Check types and build the site into `dist` |
| `npm run preview` | Serve the built site |
| `npm test` | Run the logic tests |
| `npm run e2e` | Test the built site in Chromium |
| `npm run seo` | Check the built pages as a search engine sees them |
| `npm run deep` | Check the hand-written lines with Stockfish |
| `npm run data` | Rebuild the opening book from `data` |

Run `npm run build` before `e2e` and `seo`. If Chromium is not at `/usr/bin/chromium`, set `CHROMIUM` to its path.

To host it on another domain, change `SITE` in `src/lib/head.ts` and `origin` in `scripts/seo.mjs`, and remove the redirects in `vercel.json`.

## Credits and license

Made by [Muhammad Ali Awan](https://ali-awan.vercel.app). It is built on:

- [Lichess chess-openings](https://github.com/lichess-org/chess-openings): opening names and moves (CC0)
- [Stockfish.js](https://github.com/nmrugg/stockfish.js): the chess engine (GPL-3.0)
- [chessground](https://github.com/lichess-org/chessground): the board and pieces (GPL-3.0-or-later)
- [chess.js](https://github.com/jhlywa/chess.js): the rules of chess (BSD-2-Clause)

This project is licensed under [GPL-3.0-or-later](LICENSE).
