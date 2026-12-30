import type { Side } from './book'

export interface Guide { side: Side; idea: string; white: string; black: string }

/** Hand-written notes for the openings people meet most. Keys match the family names in the book. */
export const guides: Record<string, Guide> = {
  'Italian Game': { side: 'white', idea: 'White points the bishop at f7, the weakest square in Black’s camp, and castles quickly.', white: 'Build a centre with c3 and d4, or play d3 and manoeuvre slowly.', black: 'Develop with …Bc5 or …Nf6 and look for the freeing …d5.' },
  'Ruy Lopez': { side: 'white', idea: 'White pressures the knight that defends e5 and plays for a lasting space advantage.', white: 'Castle, then c3 and d4. The bishop often drops back to b3 or c2.', black: 'Chase the bishop with …a6 and …b5, then hold e5 or strike with …d5.' },
  'Sicilian Defense': { side: 'black', idea: 'Black trades a wing pawn for a centre pawn and gets an unbalanced fight from move one.', white: 'Open the position with d4 and attack on the kingside.', black: 'Use the half-open c-file and push on the queenside.' },
  'French Defense': { side: 'black', idea: 'Black sets up a solid chain on e6 and d5 and hits White’s centre from the side.', white: 'Take space with e5 and play on the kingside.', black: 'Break with …c5, later …f6, and solve the light-squared bishop.' },
  'Caro-Kann Defense': { side: 'black', idea: 'Black supports …d5 with the c-pawn, so the light-squared bishop can still get out.', white: 'Use the extra space and quicker development.', black: 'Develop the bishop before …e6, stay solid, and aim for …c5.' },
  "Queen's Gambit Declined": { side: 'black', idea: 'Black holds the d5 point and accepts a slightly passive bishop for a very sound position.', white: 'Press with Bg5, or trade on d5 and start a minority attack with b4–b5.', black: 'Finish development, then free the game with …c5 or …e5.' },
  "Queen's Gambit Accepted": { side: 'black', idea: 'Black takes on c4 and uses the time White spends winning it back.', white: 'Recover the pawn with e3 or e4 and enjoy the bigger centre.', black: 'Do not cling to the pawn. Strike the centre with …c5 or …e5.' },
  'Slav Defense': { side: 'black', idea: 'Black defends d5 with the c-pawn and keeps the diagonal open for the c8 bishop.', white: 'Develop with Nf3 and Nc3, and use e3 or a4 around the c4 pawn.', black: 'Bring the bishop to f5 or g4, then play …e6.' },
  'London System': { side: 'white', idea: 'White uses one dependable setup against almost anything: Bf4, e3, c3 and Nf3.', white: 'Put a knight on e5 and support it. Attack h7 with Bd3.', black: 'Hit b2 and d4 with …c5 and …Qb6, or challenge the bishop with …Bd6.' },
  "King's Indian Defense": { side: 'black', idea: 'Black lets White have the centre, then attacks it with pawns.', white: 'Expand on the queenside with c5.', black: 'Play …e5, then …f5 and storm the kingside.' },
  'Nimzo-Indian Defense': { side: 'black', idea: 'Black pins the c3 knight to fight for e4 with pieces instead of pawns.', white: 'Use the bishop pair and get e4 in.', black: 'Double White’s c-pawns, then blockade them.' },
  'Grünfeld Defense': { side: 'black', idea: 'Black invites a big white centre and makes it a target.', white: 'Keep the centre pawns moving and well supported.', black: 'Aim everything at d4: the g7 bishop, …c5 and …Nc6.' },
  'English Opening': { side: 'white', idea: 'White controls d5 from the flank and keeps the pawn structure flexible.', white: 'Fianchetto with g3 and Bg2, and expand with b4.', black: 'Take the centre with …e5, or mirror with …c5.' },
  'Scotch Game': { side: 'white', idea: 'White opens the centre on move three and skips a lot of Ruy Lopez theory.', white: 'Use the freer pieces and space after the trade on d4.', black: 'Hit the d4 knight with …Bc5 or the e4 pawn with …Nf6.' },
  "King's Gambit": { side: 'white', idea: 'White offers the f-pawn to pull Black away from the centre and open the f-file.', white: 'Take the centre with d4, castle, and attack f7.', black: 'Accept and return the pawn at the right moment, or strike back with …d5.' },
  'Vienna Game': { side: 'white', idea: 'White develops the queen’s knight first and keeps f4 in reserve.', white: 'Go for f4, or a calmer setup with g3 or Bc4.', black: 'Develop with …Nf6 and meet f4 with …d5.' },
  'Scandinavian Defense': { side: 'black', idea: 'Black challenges e4 at once and steers the game into familiar structures.', white: 'Gain time on the queen with Nc3 and build with d4.', black: 'Put the queen on a5 or d6, play …c6, and develop the light bishop early.' },
  'Dutch Defense': { side: 'black', idea: 'Black grabs e4 with the f-pawn and plays for a kingside attack.', white: 'Fianchetto with g3 and prepare the e4 break.', black: 'Choose Stonewall, Classical or Leningrad and use the e4 square.' },
  "Petrov's Defense": { side: 'black', idea: 'Black counterattacks e4 instead of defending e5.', white: 'Use the small lead in development in an open position.', black: 'Play …d6 before taking on e4, then develop evenly.' },
  'Four Knights Game': { side: 'white', idea: 'Both sides develop the natural way. It is an excellent first opening to learn.', white: 'Choose Bb5 for pressure or d4 to open the game.', black: 'Keep the symmetry safely, or try …Nd4 against Bb5.' },
  'Catalan Opening': { side: 'white', idea: 'White joins the Queen’s Gambit with a g2 bishop that presses along the long diagonal.', white: 'Win back c4 and squeeze the queenside.', black: 'Take on c4 and free the position with …c5 or …b5.' },
  'Pirc Defense': { side: 'black', idea: 'Black develops first and challenges the centre later.', white: 'Build with d4 and Nc3, then choose f4 or Be3 and Qd2.', black: 'Fianchetto, castle, and hit back with …e5 or …c5.' },
  'Alekhine Defense': { side: 'black', idea: 'Black tempts White’s pawns forward so they can be attacked.', white: 'Take space, but keep the pawns defended.', black: 'Undermine with …d6 and pressure d4.' },
  'Benoni Defense': { side: 'black', idea: 'Black accepts less space for an active g7 bishop and a queenside majority.', white: 'Push in the centre with e4 and e5.', black: 'Play …b5 and use the half-open e-file.' },
}
