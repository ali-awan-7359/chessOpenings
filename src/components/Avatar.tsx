import type { Bot } from '../lib/bots'

export type Hair = 'short' | 'side' | 'long' | 'bob' | 'bun' | 'curly' | 'afro' | 'bald' | 'spiky' | 'pony' | 'braids' | 'mohawk' | 'hijab' | 'cap' | 'beanie' | 'silver'
export type Extra = 'glasses' | 'round' | 'shades' | 'beard' | 'stubble' | 'moustache' | 'headphones' | 'earrings' | 'freckles' | 'bow' | 'crown' | 'scarf' | 'monocle' | 'tie' | 'hoodie' | 'collar' | 'wrinkles'
export interface Face { skin: string; hair: string; style: Hair; top: string; bg: string; mouth?: 'smile' | 'grin' | 'flat' | 'smirk' | 'open'; brow?: 'soft' | 'up' | 'stern'; extras?: Extra[]; tint?: string }

const BACK: Partial<Record<Hair, string>> = {
  long: 'M28 46C23 15 77 15 72 46L77 84C64 90 36 90 23 84Z',
  bob: 'M27 45C23 15 77 15 73 45L76 67C68 73 32 73 24 67Z',
  hijab: 'M25 50C21 13 79 13 75 50C80 78 68 92 50 92S20 78 25 50Z',
  pony: 'M62 24C86 20 90 44 82 72C78 62 76 50 66 40Z',
  bun: 'M39 16a11 10 0 1 1 22 0a11 10 0 1 1-22 0Z',
  braids: 'M29 44C22 52 22 76 27 90C33 90 36 78 34 56ZM71 44C78 52 78 76 73 90C67 90 64 78 66 56Z',
}
const FRONT: Partial<Record<Hair, string>> = {
  short: 'M30 46C26 25 40 19 52 20C67 20 74 31 70 46C68 38 64 33 53 33C42 34 34 36 30 46Z',
  side: 'M30 47C25 25 40 17 55 19C70 20 75 33 70 47C70 39 66 34 60 30C53 37 38 36 30 47Z',
  long: 'M30 48C26 25 40 20 50 20S74 25 70 48C68 37 60 30 50 29C40 30 32 37 30 48Z',
  bob: 'M30 45C28 25 42 21 50 21S72 25 70 45C62 37 38 37 30 45Z',
  bun: 'M30 46C27 25 41 20 50 20S73 25 70 46C67 35 59 31 50 31S33 35 30 46Z',
  pony: 'M30 46C27 25 41 20 50 20S73 25 70 46C66 34 60 31 46 32C38 33 33 37 30 46Z',
  braids: 'M30 46C27 25 41 20 50 20S73 25 70 46C67 36 59 31 50 26C41 31 33 36 30 46Z',
  spiky: 'M30 46L27 30L34 32L34 20L42 26L48 14L54 25L63 17L64 28L73 28L70 46C66 36 60 34 50 34S34 36 30 46Z',
  mohawk: 'M42 34C38 16 44 6 52 6C62 8 62 20 58 34C54 31 46 31 42 34Z',
  hijab: 'M30 47C29 24 71 24 70 47C66 34 60 31 50 31S34 34 30 47Z',
  cap: 'M29 40C27 18 73 18 71 40C60 35 40 35 29 40ZM29 40C40 34 60 34 71 38L88 42C84 47 64 41 29 43Z',
  beanie: 'M29 40C26 13 74 13 71 40ZM27 36H73V44H27Z',
  silver: 'M29 50C24 30 36 20 48 22C40 27 34 34 33 50ZM71 50C76 30 64 20 52 22C60 27 66 34 67 50Z',
}
const CURLS = [[31, 40, 8], [33, 29, 9], [42, 22, 10], [53, 20, 10], [64, 25, 9], [69, 36, 8]]
const has = (f: Face, e: Extra) => !!f.extras?.includes(e)

function Person({ f }: { f: Face }) {
  const ink = '#2a1c18'
  const shade = 'rgb(0 0 0 / .13)'
  const brow = { soft: ['M38 41Q42 39 46 41', 'M54 41Q58 39 62 41'], up: ['M38 39Q42 35.500 46 38.500', 'M54 38.500Q58 35.500 62 39'], stern: ['M37.500 39L46 42', 'M62.500 39L54 42'] }[f.brow ?? 'soft']
  return <>
    {f.style === 'afro' && <circle cx="50" cy="37" r="30" fill={f.hair} />}
    {BACK[f.style] && <path d={BACK[f.style]} fill={f.hair} />}
    <path d="M12 101C13 82 32 77 50 77S87 82 88 101Z" fill={f.top} />
    <path d="M42 60H58V77C58 84 42 84 42 77Z" fill={f.skin} /><path d="M42 66C46 71 54 71 58 66V71C54 75 46 75 42 71Z" fill={shade} />
    {has(f, 'hoodie') && <path d="M34 79C38 74 42 76 42 78C44 85 56 85 58 78C58 76 62 74 66 79C64 93 36 93 34 79Z" fill={f.top} stroke={shade} strokeWidth="2" />}
    {f.style === 'hijab' && <path d="M30 54C34 74 66 74 70 54L79 82C64 97 36 97 21 82Z" fill={f.hair} />}
    {has(f, 'collar') && <path d="M42 76L50 86L58 76L64 80L55 93L50 86L45 93L36 80Z" fill="#fff" />}
    {has(f, 'tie') && <path d="M47.500 85H52.500L54 101H46Z" fill={f.tint ?? '#b3362c'} />}
    {has(f, 'scarf') && <path d="M36 74C42 82 58 82 64 74L66 82C58 90 42 90 34 82ZM56 84L64 86L62 101H54Z" fill={f.tint ?? '#c94a3a'} />}
    {f.style !== 'hijab' && <><circle cx="31" cy="50" r="4.500" fill={f.skin} /><circle cx="69" cy="50" r="4.500" fill={f.skin} /></>}
    <path d="M31 44C31 26 69 26 69 44C69 60 62 70 50 70S31 60 31 44Z" fill={f.skin} />
    {has(f, 'beard') && <path d="M31 48C32 66 40 75 50 75S68 66 69 48C66 56 62 57 58 56C54 54 46 54 42 56C38 57 34 56 31 48Z" fill={f.hair} />}
    {has(f, 'stubble') && <path d="M32 53C34 65 41 70 50 70S66 65 68 53C64 59 60 58 50 57S36 59 32 53Z" fill={f.hair} opacity=".28" />}
    {has(f, 'freckles') && <g fill="#a8562e" opacity=".55">{[[38, 55], [41, 57], [36, 57.500], [62, 55], [59, 57], [64, 57.500]].map(([x, y]) => <circle key={x} cx={x} cy={y} r=".9" />)}</g>}
    {has(f, 'wrinkles') && <path d="M42 34Q50 32.500 58 34M36 53L33.500 54.500M64 53L66.500 54.500" stroke={shade} strokeWidth="1.300" fill="none" strokeLinecap="round" />}
    {!has(f, 'shades') && [42, 58].map((x) => <g key={x}><ellipse cx={x} cy="47.500" rx="3.900" ry="4.300" fill="#fff" /><circle cx={x + .4} cy="47.900" r="2.500" fill={ink} /><circle cx={x + 1.300} cy="46.900" r=".8" fill="#fff" /></g>)}
    {brow.map((d) => <path key={d} d={d} stroke={f.style === 'bald' || f.style === 'hijab' || f.style === 'cap' || f.style === 'beanie' ? '#3a2a22' : f.hair} strokeWidth="2.200" fill="none" strokeLinecap="round" />)}
    <path d="M50 49.500Q47.500 55 50.500 55.500" stroke="rgb(0 0 0 / .3)" strokeWidth="1.600" fill="none" strokeLinecap="round" />
    {has(f, 'moustache') && <path d="M50 57.500C46 55.500 41 58 38 61C43 62 47 61.500 50 60C53 61.500 57 62 62 61C59 58 54 55.500 50 57.500Z" fill={f.hair} />}
    {{
      smile: <path d="M43 61Q50 67 57 61" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round" />,
      grin: <path d="M42 60H58C57 67 43 67 42 60Z" fill="#fff" stroke={ink} strokeWidth="1.500" strokeLinejoin="round" />,
      flat: <path d="M44 62.500H56" stroke={ink} strokeWidth="2" strokeLinecap="round" />,
      smirk: <path d="M44 63Q52 64 57 60" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round" />,
      open: <ellipse cx="50" cy="63" rx="4" ry="3.600" fill="#7a2420" />,
    }[f.mouth ?? 'smile']}
    {['curly', 'side', 'long', 'braids', 'bun', 'pony'].includes(f.style) && <path d="M30 47C26 18 74 18 70 47C67 33 60 30 50 30S33 33 30 47Z" fill={f.hair} />}
    {f.style === 'curly' && CURLS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={f.hair} />)}
    {f.style === 'afro' && <path d="M29 50C27 14 73 14 71 50C68 38 61 35 50 35S32 38 29 50Z" fill={f.hair} />}
    {FRONT[f.style] && <path d={FRONT[f.style]} fill={f.hair} />}
    {f.style === 'beanie' && <><path d="M27 36H73V44H27Z" fill={shade} /><circle cx="50" cy="14" r="5" fill="#fff" opacity=".85" /></>}
    {has(f, 'glasses') && <g fill="rgb(255 255 255 / .18)" stroke="#222" strokeWidth="1.800"><rect x="35.500" y="43" width="13" height="10" rx="2.500" /><rect x="51.500" y="43" width="13" height="10" rx="2.500" /><path d="M48.500 47H51.500" /></g>}
    {has(f, 'round') && <g fill="rgb(255 255 255 / .18)" stroke={f.tint ?? '#8a5a1c'} strokeWidth="1.800"><circle cx="42" cy="48" r="6.600" /><circle cx="58" cy="48" r="6.600" /><path d="M48.500 47.500H51.500" /></g>}
    {has(f, 'monocle') && <g fill="rgb(255 255 255 / .2)" stroke="#d2a43a" strokeWidth="1.800"><circle cx="58" cy="48" r="6.800" /><path d="M64 51Q68 62 64 74" fill="none" strokeWidth="1" /></g>}
    {has(f, 'shades') && <path d="M34 43H66L65 50C64 54 54 55 52 47H48C46 55 36 54 35 50Z" fill="#15171c" />}
    {has(f, 'headphones') && <><path d="M29 46C26 12 74 12 71 46" stroke={f.tint ?? '#2b2f3a'} strokeWidth="4" fill="none" /><rect x="24" y="42" width="8" height="15" rx="4" fill={f.tint ?? '#2b2f3a'} /><rect x="68" y="42" width="8" height="15" rx="4" fill={f.tint ?? '#2b2f3a'} /></>}
    {has(f, 'earrings') && <g fill={f.tint ?? '#e7bd4f'}><circle cx="31" cy="57" r="2.200" /><circle cx="69" cy="57" r="2.200" /></g>}
    {has(f, 'bow') && <path d="M58 22L70 14V30ZM58 22L46 14V30Z" fill={f.tint ?? '#e2557f'} />}
    {has(f, 'crown') && <path d="M34 25L32 7L42 15L50 4L58 15L68 7L66 25Z" fill="#f0c043" stroke="#b9861a" strokeWidth="1.500" strokeLinejoin="round" />}
  </>
}
const Fish = () => <>
  <path d="M72 50L95 31C91 44 91 56 95 69Z" fill="#7fa9bd" /><path d="M42 28C48 13 62 13 68 21L62 34Z" fill="#7fa9bd" />
  <path d="M6 52C16 29 52 22 76 50C52 78 16 75 6 52Z" fill="#a9cddd" /><path d="M9 57C24 76 54 75 76 50C54 62 28 64 9 57Z" fill="#e6f1f6" />
  <path d="M36 34C42 44 42 60 36 70" stroke="#7fa9bd" strokeWidth="2.500" fill="none" /><path d="M46 52C54 48 60 54 58 62C52 63 47 59 46 52Z" fill="#7fa9bd" />
  <circle cx="23" cy="47" r="6" fill="#fff" /><circle cx="22" cy="47" r="3.300" fill="#16232b" /><circle cx="23.300" cy="45.700" r="1.100" fill="#fff" /><path d="M8 55Q14 59 20 57" stroke="#4c7387" strokeWidth="2" fill="none" strokeLinecap="round" />
</>
/** The bot's portrait. Drawn here, so it stays sharp at any size. */
export const Portrait = ({ face, size }: { face: Face | 'fish'; size: number }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width={size} height={size}><rect width="100" height="100" fill={face === 'fish' ? '#23485a' : face.bg} />{face === 'fish' ? <Fish /> : <Person f={face} />}</svg>
)
export const Avatar = ({ bot, size = 44 }: { bot: Bot; size?: number }) => <span className="avatar" style={{ width: size, height: size }} aria-hidden="true"><Portrait face={bot.face} size={size} /></span>
