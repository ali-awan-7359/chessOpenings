import type { Side } from './book'

/** Longer main lines and traps, written by hand and checked with Stockfish (scripts/check-deep.mjs). */
export interface Deep { name: string; moves: string; note: string; trap?: Side; /** Contains a known concession on purpose, such as a gambit, so the checker lets it pass. */ risky?: true }
const e4e5 = 'e4 e5 Nf3 Nc6 '
const naj = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 '
const alek = 'e4 Nf6 e5 Nd5 d4 d6 '
const kid = 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 '
const benoni = 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 '

export const deep: Record<string, Deep[]> = {
  'Italian Game': [
    { name: 'Giuoco Pianissimo', moves: e4e5 + 'Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4 Ba7 h3 h6 Nbd2 Re8', note: 'The slow modern main line. White reroutes the knight by f1 to g3 and prepares d4. Black keeps the bishop on a7 and looks for …Be6 or …d5.' },
    { name: 'Two Knights, 4.Ng5 main line', moves: e4e5 + 'Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6', note: 'Black gives a pawn for fast development and a lead in the centre. White tries to untangle and keep it.' },
    { name: 'Evans Gambit accepted', moves: e4e5 + 'Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O Nge7 cxd4 d5 exd5 Nxd5', note: 'White gives the b-pawn to win time for c3 and d4. Black returns to the centre with …d5 before the attack grows.' },
    { name: 'Fried Liver Attack', risky: true, moves: e4e5 + 'Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3', note: 'White sacrifices on f7 and drags the king into the centre. Black can hold with exact play, but it is very hard over the board. 5…Na5 avoids it.' },
    { name: 'Blackburne Shilling trap', trap: 'black', moves: e4e5 + 'Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#', note: 'White grabs the free pawn on e5 and gets mated. Calmly taking the knight with 4.Nxd4 leaves White better.' },
  ],
  'Ruy Lopez': [
    { name: 'Closed, Chigorin', moves: e4e5 + 'Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2 cxd4 cxd4', note: 'The classic Ruy Lopez battle. White holds the centre and heads for the kingside with Nf1–g3. Black plays on the c-file.' },
    { name: 'Marshall Attack', moves: e4e5 + 'Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 c6 d4 Bd6 Re1 Qh4 g3 Qh3', note: 'Black gives a pawn for lasting pressure on the white king. The light squares around g2 are the target.' },
    { name: 'Berlin endgame', moves: e4e5 + 'Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3', note: 'Queens come off early. White has a healthier pawn majority on the kingside, Black has two bishops and a solid position.' },
    { name: 'Exchange Variation', moves: e4e5 + 'Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1', note: 'White damages the pawns and aims for an endgame with an extra kingside pawn majority. Black relies on the bishop pair.' },
    { name: 'Noah’s Ark trap', trap: 'black', moves: e4e5 + 'Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4', note: 'White recaptures on d4 with the queen and the bishop on b3 is fenced in by pawns. 8.Bd5 or 8.c3 avoids it.' },
  ],
  'Sicilian Defense': [
    { name: 'Najdorf, English Attack', moves: naj + 'a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5', note: 'The kings castle on opposite sides and both players race. White pushes g4–g5, Black answers with …b5–b4.' },
    { name: 'Dragon, Yugoslav Attack', moves: naj + 'g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8 Bb3 Ne5', note: 'White opens the h-file and trades the g7 bishop. Black hits back on the c-file, often giving a rook for the c3 knight.' },
    { name: 'Sveshnikov', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6 Nd5 f5', note: 'Black accepts a hole on d5 for the bishop pair and active pawns. White’s knight on d5 is strong but alone.' },
    { name: 'Taimanov', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Bb4 f3', note: 'Black keeps the pawns flexible and pins the c3 knight. White castles long and prepares g4.' },
    { name: 'Alapin', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5', note: 'White builds a full pawn centre and avoids the sharpest theory. Black chips at e5 straight away.' },
    { name: 'Siberian trap', trap: 'black', moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3 Nd4', note: 'In the Smith-Morra Gambit, the natural h3 loses: the knight on d4 hits the queen while …Qh2 mate is in the air.' },
  ],
  'French Defense': [
    { name: 'Winawer, Poisoned Pawn', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6', note: 'White takes the kingside pawns, Black takes the centre apart. White’s h-pawn becomes the long-term trump.' },
    { name: 'Classical, Steinitz', moves: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc5 Qd2 O-O O-O-O', note: 'White has space and a kingside attack. Black swaps on d4 and pushes the queenside pawns.' },
    { name: 'Tarrasch, closed', moves: 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6 exf6 Nxf6', note: 'Black breaks the chain with …f6 and gets active pieces for a backward e-pawn.' },
    { name: 'Advance', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5', note: 'Everything turns on d4. Black aims three pieces at it, White defends and gains queenside space.' },
    { name: 'Hanging queen trap', trap: 'white', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+', note: 'Black thinks d4 is free, but the bishop check uncovers an attack on the queen. Black should play 7…Bd7 first.' },
  ],
  'Caro-Kann Defense': [
    { name: 'Classical main line', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6', note: 'White gains space with the h-pawn. Black trades the light bishops and has no weaknesses.' },
    { name: 'Advance, Short Variation', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7 Nbd2 h6 Nb3', note: 'White develops calmly and discourages …c5. Black prepares that break and keeps the f5 bishop safe.' },
    { name: 'Panov Attack', moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O O-O Re1', note: 'An isolated queen’s pawn position. White uses open lines to attack, Black blockades d5 and trades pieces.' },
    { name: 'Smothered mate trap', trap: 'white', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#', note: 'The e7 pawn is pinned by the queen, so it cannot take the knight. After 5.Qe2, play 5…Ndf6 or 5…e6.' },
  ],
  "Queen's Gambit Declined": [
    { name: 'Tartakower', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5', note: 'Black frees the c8 bishop with …b6 and accepts possible hanging pawns after …c5.' },
    { name: 'Exchange, Carlsbad structure', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 Nbd7 Qc2 O-O Nge2 Re8', note: 'White chooses between the minority attack with b4–b5 and a central push with f3 and e4.' },
    { name: 'Lasker Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 Bxe7 Qxe7 Rc1 c6 Bd3 Nxc3 Rxc3 dxc4 Bxc4 Nd7 O-O e5', note: 'Black trades two pairs of minor pieces and frees the game with …e5. Very solid.' },
    { name: 'Elephant trap', trap: 'black', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8', note: 'The knight on f6 looks pinned, but Black can take anyway: the bishop check wins the queen back with a piece extra.' },
  ],
  "Queen's Gambit Accepted": [
    { name: 'Classical, early queen trade', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 dxc5 Qxd1 Rxd1 Bxc5 Nbd2', note: 'A quiet, even endgame. White has a tiny lead in development, Black has no weaknesses.' },
    { name: 'Central Variation', moves: 'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O Be6 Bxe6 fxe6 Qb3 Qd7 Qxb7 Rb8 Qa6', note: 'White takes the whole centre at once. Black returns the pawn and gets active pieces.' },
    { name: 'Holding the pawn', trap: 'white', moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3', note: 'Defending c4 with …b5 loses material: the queen on f3 attacks the rook on a8 and nothing covers it well.' },
  ],
  'Slav Defense': [
    { name: 'Dutch Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O Nbd7 Qe2 Bg6 e4', note: 'White gets a big centre, Black gets quick development and the b4 square for good.' },
    { name: 'Exchange', moves: 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 Nc6 Bf4 Bf5 e3 e6 Bd3 Bxd3 Qxd3 Bd6', note: 'A symmetrical position. White’s extra move is the only imbalance, so accuracy matters more than theory.' },
  ],
  'London System': [
    { name: 'Main setup against …d5', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6 Ne5', note: 'The dream London: a knight on e5, bishops aimed at the kingside, and f4 to follow.' },
    { name: 'Against the King’s Indian setup', moves: 'd4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 h3 c5 c3', note: 'h3 gives the bishop a home on h2. White stays solid and looks to a4 or a slow e4.' },
  ],
  "King's Indian Defense": [
    { name: 'Classical, Mar del Plata', moves: kid + 'Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4', note: 'The great pawn race. Black storms with …g5–g4, White breaks through on the c-file. Whoever is faster wins.' },
    { name: 'Classical, Exchange', moves: kid + 'Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 Bg5 Re8 Nd5 Nxd5 cxd5 c6', note: 'White trades queens early. Black is fine after …c6 undermines the d5 pawn.' },
    { name: 'Sämisch', moves: kid + 'f3 O-O Be3 e5 d5 Nh5 Qd2 f5 O-O-O', note: 'f3 cements the centre. White castles long and can attack on either wing.' },
  ],
  'Nimzo-Indian Defense': [
    { name: 'Rubinstein main line', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7', note: 'White has the bishop pair and wants e4. Black prepares …e5 and plays against the c-pawns.' },
    { name: 'Classical, 4.Qc2', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6 Bg5 Bb7 f3 h6 Bh4 d5 e3 Nbd7', note: 'White gets the two bishops with no doubled pawns, but falls a little behind in development.' },
  ],
  'Grünfeld Defense': [
    { name: 'Exchange, classical', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 Nc6 Be3 O-O O-O Bg4 f3 Na5', note: 'White’s centre against Black’s pressure on d4. The knight on a5 chases the c4 bishop.' },
    { name: 'Russian System', moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 dxc4 Qxc4 O-O e4 a6 e5 b5 Qb3 Nfd7', note: 'White uses the queen to force …dxc4. Black gains time on her with …a6 and …b5.' },
  ],
  'English Opening': [
    { name: 'Reversed Dragon', moves: 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O a3 Be6 b4', note: 'A Sicilian Dragon with colours reversed and an extra move. White expands on the queenside.' },
    { name: 'Symmetrical, Rubinstein', moves: 'c4 c5 Nf3 Nf6 Nc3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nc7 O-O e5', note: 'Black clamps d4 with pawns. White works against the bind with d3, Be3 and pressure on c5.' },
  ],
  'Scotch Game': [
    { name: 'Mieses Variation', moves: e4e5 + 'd4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3', note: 'Both queens block their own bishops. White has space, Black has piece pressure on c4 and e5.' },
    { name: 'Classical', moves: e4e5 + 'd4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 Ne5 Be2 Qg6 O-O d6', note: 'Black piles up on d4. White lets the e4 pawn hang for quick development.' },
  ],
  "King's Gambit": [
    { name: 'Modern Defense', risky: true, moves: 'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bc4 Nxd5 O-O Be7 d4 O-O Bxd5 Qxd5 Bxf4', note: 'Black gives the pawn back at once and reaches an even, open game.' },
    { name: 'Kieseritzky Gambit', risky: true, moves: 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6 Bc4 d5 exd5 Bd6 d4', note: 'The oldest main line. White’s knight sits on e5, Black’s pawns hold the kingside. Both kings are loose.' },
    { name: 'Rook in the corner', trap: 'black', moves: 'e4 e5 f4 Bc5 fxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1', note: 'Taking on e5 opens the e1–h4 diagonal. After 2…Bc5, White should play 3.Nf3 first.' },
  ],
  'Vienna Game': [
    { name: 'Vienna Gambit main line', moves: 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5 exf6 Bxf6 O-O', note: '3…d5 is Black’s best answer. White uses the half-open f-file, Black uses the strong knight on e4.' },
    { name: 'Frankenstein–Dracula', moves: 'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5 Qd5 Qe7 Nxc7+ Kd8 Nxa8 b6', note: 'Black gives a whole rook for a lead in development and the trapped knight on a8. Wild and playable.' },
    { name: 'Accepted, 3…exf4', moves: 'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4 dxe5 Qe2', note: 'After 3…exf4 the knight has to go home. White gets the centre and easy play for a pawn, which is why 3…d5 is the main line.' },
  ],
  'Scandinavian Defense': [
    { name: 'Classical, 3…Qa5', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6 Qe2 Bb4', note: 'Black gets a Caro-Kann structure with the bishop already outside. White looks for Nd5 or Ne4 tricks against the queen.' },
    { name: 'Modern, 2…Nf6', moves: 'e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6 c4 Nb6 Nc3 Bg7 h3 O-O Be3', note: 'Black attacks d4 with the g7 bishop. White has more space and should keep the centre protected.' },
  ],
  'Dutch Defense': [
    { name: 'Leningrad', moves: 'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6 Nc3 Qe8 d5', note: 'A King’s Indian with …f5 already played. Black wants …e5, White stops it by gaining space with d5.' },
    { name: 'Stonewall', moves: 'd4 f5 c4 Nf6 g3 e6 Bg2 d5 Nf3 c6 O-O Bd6 b3 Qe7 Ne5 O-O', note: 'Black’s pawn wall grips e4. White tries to trade the dark-squared bishops with Ba3.' },
    { name: 'Hopton Attack mate', trap: 'white', moves: 'd4 f5 Bg5 h6 Bh4 g5 Bg3 f4 e3 h5 Bd3 Rh6 Qxh5+ Rxh5 Bg6#', note: 'Chasing the bishop opens the diagonal to Black’s king. Do not push both kingside pawns here.' },
  ],
  "Petrov's Defense": [
    { name: 'Classical, Jaenisch', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4 Nb4 Be2 O-O Nc3', note: 'White undermines the e4 knight with c4. Black hits the d3 bishop and stays level.' },
    { name: 'Nimzowitsch Attack', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7 Be3 O-O Qd2 Nd7 O-O-O', note: 'White castles long and attacks. Doubled c-pawns are a fair price for quick development.' },
    { name: 'Copycat trap', trap: 'white', moves: 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+', note: 'Copying with 3…Nxe4 loses the queen to a discovered check. Play 3…d6 first, always.' },
  ],
  'Four Knights Game': [
    { name: 'Spanish, symmetrical', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 Bg5 Bxc3 bxc3 Qe7 Re1 Nd8 d4 Ne6', note: 'Black breaks the symmetry by taking on c3, then brings the knight round to e6 to challenge the g5 bishop.' },
    { name: 'Rubinstein Counterattack', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Nd4 Ba4 Bc5 Nxe5 O-O Nd3 Bb6', note: 'Black offers a pawn for quick development and an awkward white knight on d3.' },
    { name: 'Scotch Four Knights', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4 Nxc6 bxc6 Bd3 d5 exd5 cxd5 O-O O-O Bg5 c6', note: 'An open, balanced game. White has a small edge in activity, Black has a solid centre.' },
  ],
  'Catalan Opening': [
    { name: 'Open Catalan', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7 Bd2', note: 'White wins the pawn back and leans on c7 and the long diagonal. Black needs the …c5 break.' },
    { name: 'Closed Catalan', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O Nbd7 Qc2 c6 Nbd2 b6 e4', note: 'Black keeps the pawn on d5. White opens the centre with e4 while Black’s queenside is still asleep.' },
  ],
  'Pirc Defense': [
    { name: 'Austrian Attack', moves: 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6 O-O c5 d5', note: 'White’s three central pawns threaten e5. Black strikes with …c5 before they roll.' },
    { name: '150 Attack', moves: 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5', note: 'White wants Bh6 and a kingside pawn storm. Black delays castling and expands on the queenside.' },
  ],
  'Alekhine Defense': [
    { name: 'Modern main line', moves: alek + 'Nf3 Bg4 Be2 e6 O-O Be7 c4 Nb6 h3 Bh5 Nc3 O-O Be3', note: 'White keeps a comfortable space edge. Black pressures d4 and looks for …d5 or …a5.' },
    { name: 'Exchange, Voronezh', moves: alek + 'c4 Nb6 exd6 cxd6 Nc3 g6 Be3 Bg7 Rc1 O-O b3', note: 'White defends c4 and b2 in advance, so the g7 bishop has nothing to bite on.' },
    { name: 'Four Pawns Attack', moves: alek + 'c4 Nb6 f4 dxe5 fxe5 Nc6 Be3 Bf5 Nc3 e6 Nf3 Be7 d5', note: 'White’s most ambitious plan. The d5 push opens everything before Black has finished developing.' },
  ],
  'Benoni Defense': [
    { name: 'Modern, Classical', moves: benoni + 'Nf3 Bg7 Be2 O-O O-O Re8 Nd2 Nbd7', note: 'White’s knight heads for c4 to hit d6. Black uses the e-file and prepares …a6 and …b5.' },
    { name: 'Taimanov Attack', moves: benoni + 'f4 Bg7 Bb5+ Nfd7 a4 O-O Nf3 Na6 O-O Nc7', note: 'The bishop check forces the knight back and disrupts Black’s setup. The most testing line for White.' },
  ],
  'Philidor Defense': [
    { name: 'Legal’s mate', trap: 'white', moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#', note: 'Black takes the queen and gets mated by three minor pieces. The pin on f3 was never real.' },
  ],
}
