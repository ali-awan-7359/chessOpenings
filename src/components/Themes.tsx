import { useStore } from '../lib/store'
import { THEMES, pickTheme, themeById } from '../lib/themes'
import { Icon } from './Icon'

export function Themes() {
  const now = themeById(useStore().settings.theme).id
  return (
    <div className="themes" role="group" aria-label="Site colours">
      {THEMES.map((t) => <button key={t.id} data-theme={t.id} aria-pressed={now === t.id} onClick={() => pickTheme(t.id)}><i /><span>{t.name}</span></button>)}
    </div>
  )
}
export const ThemeButton = ({ className }: { className: string }) => <button className={className} popoverTarget="themes"><Icon name="palette" /><span>Theme</span></button>
export const ThemePanel = () => <div id="themes" popover="auto" role="dialog" aria-label="Theme"><h2>Theme</h2><Themes /></div>
