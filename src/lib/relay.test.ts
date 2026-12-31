import { expect, test } from 'vitest'
import { packet, seal, secret, unpack, unseal } from './relay'

test('packets survive being split and joined, at every length size', () => {
  const sizes = [0, 5, 127, 128, 16_383, 16_384]
  const all = sizes.map((n) => packet(0x30, new Uint8Array(n).fill(7)))
  const bytes = new Uint8Array(all.flatMap((p) => [...p]))
  let rest = new Uint8Array(0)
  const got: number[] = []
  for (let i = 0; i < bytes.length; i += 1000) {
    const r = unpack(new Uint8Array([...rest, ...bytes.slice(i, i + 1000)]))
    got.push(...r.packets.map((p) => p.body.length)); rest = r.rest
  }
  expect(got).toEqual(sizes)
  expect(rest.length).toBe(0)
})
test('only the same game code opens a message, and only in the direction it was sent', async () => {
  const a = await secret('abcdefghjk'), b = await secret('abcdefghjm')
  const box = await seal(a, 'x/host', { t: 'chat', text: 'secret words' })
  expect(new TextDecoder().decode(box)).not.toContain('secret')
  expect(await unseal(await secret('abcdefghjk'), 'x/host', box)).toEqual({ t: 'chat', text: 'secret words' })
  expect(await unseal(a, 'x/guest', box)).toBeNull()
  expect(await unseal(b, 'x/host', box)).toBeNull()
  expect(a.topic).not.toBe(b.topic)
  expect(a.topic).not.toContain('abcdefghjk')
})
