import type { Bot } from '../lib/bots'

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
/** A chess piece with eyes. */
export const Avatar = ({ bot, size = 44 }: { bot: Bot; size?: number }) => (
  <span className={`avatar ${ROLE[bot.piece]}-face`} style={{ background: bot.color, width: size, height: size, fontSize: size }} aria-hidden="true">
    <span className="cg-wrap" dangerouslySetInnerHTML={{ __html: `<piece class="white ${ROLE[bot.piece]}"></piece>` }} /><i /><i />
  </span>
)
