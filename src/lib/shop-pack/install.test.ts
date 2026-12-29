import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  failSteps: false,
  id: 0,
}))

/** Just enough of supabase-js for the installer, over in-memory tables. */
function from(table: string) {
  const filters: ((r: Row) => boolean)[] = []
  let inserted: Row[] | null = null
  let deleting = false
  const run = () => {
    const rows = (h.tables[table] ??= [])
    if (inserted) {
      if (table === 'automation_steps' && h.failSteps) {
        return { data: null, error: { message: 'steps failed' } }
      }
      rows.push(...inserted)
      return { data: inserted, error: null }
    }
    const hit = rows.filter((r) => filters.every((f) => f(r)))
    if (deleting) h.tables[table] = rows.filter((r) => !hit.includes(r))
    return { data: hit, error: null }
  }
  const b = {
    select: () => b,
    order: () => b,
    eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
    in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), b),
    insert: (v: Row | Row[]) => {
      inserted = [v].flat().map((r) => ({ id: `id-${++h.id}`, ...r }))
      return b
    },
    delete: () => ((deleting = true), b),
    single: async () => {
      const { data, error } = run()
      return { data: data?.[0] ?? null, error }
    },
    then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
      Promise.resolve().then(run).then(ok, bad),
  }
  return b
}
const db = { from } as unknown as SupabaseClient
vi.mock('@/lib/automations/admin-client', () => ({ supabaseAdmin: () => ({ from }) }))

import { installShopPack, missingFromShopPack } from './install'

const me = { accountId: 'acct-1', userId: 'user-1' }
const none = { tags: 0, automations: 0, templates: 0 }
const all = { tags: 4, automations: 12, templates: 9 }

beforeEach(() => {
  h.tables = {}
  h.failSteps = false
})

describe('installShopPack', () => {
  it('adds everything paused and unsent, with real tag ids', async () => {
    expect(await installShopPack(db, me)).toEqual({ added: all, skipped: none })
    expect(await missingFromShopPack(db, 'acct-1')).toEqual({ automations: [], templates: [] })

    expect(h.tables.automations.every((a) => a.is_active === false && a.account_id === 'acct-1')).toBe(true)
    expect(
      h.tables.message_templates.every((t) => t.status === 'DRAFT' && t.meta_template_id === null),
    ).toBe(true)

    const tagIds = h.tables.tags.map((t) => t.id)
    const used = h.tables.automation_steps.flatMap((s) => {
      const c = s.step_config as Row
      if (s.step_type === 'add_tag' || s.step_type === 'remove_tag') return [c.tag_id]
      return c.subject === 'tag_presence' ? [c.operand] : []
    })
    expect(used).toHaveLength(8)
    for (const id of used) expect(tagIds).toContain(id)
  })

  it('adds nothing the second time', async () => {
    await installShopPack(db, me)
    const before = structuredClone(h.tables)
    expect(await installShopPack(db, me)).toEqual({ added: none, skipped: all })
    expect(h.tables).toEqual(before)
  })

  it("leaves the owner's own versions alone and ignores other accounts", async () => {
    const mine = { id: 'a', account_id: 'acct-1', name: 'Talk to us', is_active: true, description: 'edited' }
    h.tables = {
      automations: [mine, { id: 'b', account_id: 'acct-2', name: 'Order help' }],
      message_templates: [{ id: 'c', account_id: 'acct-1', name: 'cod_confirm', language: 'hi', status: 'APPROVED' }],
      tags: [{ id: 'd', account_id: 'acct-1', name: 'COD confirmed' }],
    }
    expect((await installShopPack(db, me)).added).toEqual({ tags: 3, automations: 11, templates: 8 })
    expect(h.tables.automations[0]).toEqual({ ...mine })
  })

  it('removes an automation whose steps fail, so the next try can add it', async () => {
    h.failSteps = true
    await expect(installShopPack(db, me)).rejects.toThrow('steps failed')
    expect(h.tables.automations).toEqual([])

    h.failSteps = false
    expect((await installShopPack(db, me)).added).toEqual({ ...none, automations: 12 })
  })
})
