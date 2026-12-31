import { useSyncExternalStore } from 'react'
import type { Side } from './book'
import { emptyPuzzles, parsePuzzles, type PuzzleState } from './puzzle'

export interface Card { box: number; due: number; reps: number; slips: number; last: number }
export interface CustomLine { name: string; moves: string; side: Side }
export interface Settings { theme: string; board: string; sound: boolean; skip: boolean }
export interface State {
  cards: Record<string, Card>
  custom: CustomLine[]
  days: Record<string, number>
  best: { openings: number; variations: number }
  settings: Settings
  puzzles: PuzzleState
}

const KEY = 'openings-trainer'
const DAY = 86_400_000
/** Days until the next review, by box. Box 5 and up counts as mastered. */
export const INTERVALS = [0, 1, 3, 7, 16, 35, 80]
export const MASTERED = 5

export const empty = (): State => ({
  cards: {}, custom: [], days: {}, best: { openings: 0, variations: 0 },
  settings: { theme: 'charcoal', board: 'vinyl', sound: true, skip: false },
  puzzles: emptyPuzzles(),
})

export const cardKey = (id: string, side: Side) => `${side}:${id}`
export const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0)
/** Calendar-day arithmetic, so clock changes do not shift a date. */
export const addDays = (t: number, n: number) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime() }

export const isDue = (c: Card | undefined, now: number) => !!c && c.due <= now

/** A clean run moves a due card up one box. Early repeats never inflate it. Slips drop it two boxes. */
export function review(card: Card | undefined, slips: number, now: number): Card {
  const reps = (card?.reps ?? 0) + 1
  const total = (card?.slips ?? 0) + slips
  if (slips > 0) {
    const box = Math.max(1, (card?.box ?? 0) - 2)
    return { box, due: addDays(now, 1), reps, slips: total, last: now }
  }
  if (card && !isDue(card, now)) return { ...card, reps, last: now }
  const box = Math.min((card?.box ?? 0) + 1, INTERVALS.length - 1)
  return { box, due: addDays(now, INTERVALS[box]), reps, slips: total, last: now }
}

export function streak(days: Record<string, number>, now: number): number {
  let n = 0
  let i = days[dayKey(now)] ? 0 : 1
  while (days[dayKey(addDays(now, -i))]) { n++; i++ }
  return n
}

export function dueLabel(due: number, now: number): string {
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY)
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Accept saved or imported data only where it has the right shape. */
export function parseState(text: string): State | null {
  let data: unknown
  try { data = JSON.parse(text) } catch { return null }
  if (!isObject(data) || !isObject(data.cards)) return null
  const base = empty()
  for (const [k, c] of Object.entries(data.cards))
    if (/^(white|black):/.test(k) && isObject(c) && ['box', 'due', 'reps', 'slips', 'last'].every((f) => Number.isFinite(c[f])))
      base.cards[k] = { ...(c as unknown as Card), box: Math.max(0, Math.min(INTERVALS.length - 1, Math.round(c.box as number))) }
  if (Array.isArray(data.custom))
    base.custom = data.custom.filter((l) => isObject(l) && typeof l.name === 'string' && typeof l.moves === 'string' && l.moves && (l.side === 'white' || l.side === 'black')) as CustomLine[]
  if (isObject(data.days)) for (const [k, n] of Object.entries(data.days)) if (typeof n === 'number') base.days[k] = n
  if (isObject(data.best)) for (const k of ['openings', 'variations'] as const) if (typeof data.best[k] === 'number') base.best[k] = data.best[k]
  if (isObject(data.settings)) {
    const s = data.settings
    if (typeof s.theme === 'string') base.settings.theme = s.theme
    if (typeof s.board === 'string') base.settings.board = s.board
    if (typeof s.sound === 'boolean') base.settings.sound = s.sound
    if (typeof s.skip === 'boolean') base.settings.skip = s.skip
  }
  base.puzzles = parsePuzzles(data.puzzles)
  return base
}

const read = () => { try { return parseState(localStorage.getItem(KEY) ?? '') ?? empty() } catch { return empty() } }
let state: State = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const getState = () => state
export function update(fn: (s: State) => State) {
  state = fn(state)
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode: keep going in memory */ }
  emit()
}
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => { if (e.key === KEY) { state = read(); emit() } })

export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getState, getState)

export const setSetting = (patch: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }))

export function recordRun(id: string, side: Side, slips: number, now = Date.now()): Card {
  const key = cardKey(id, side)
  const card = review(state.cards[key], slips, now)
  const day = dayKey(now)
  update((s) => ({ ...s, cards: { ...s.cards, [key]: card }, days: { ...s.days, [day]: (s.days[day] ?? 0) + 1 } }))
  return card
}
