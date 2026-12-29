import type { SupabaseClient } from '@supabase/supabase-js'
import { insertSteps } from '@/lib/automations/steps-tree'
import { templatePayloadColumns } from '@/lib/whatsapp/template-route-helpers'
import { SHOP_TAGS, buildShopAutomations, type ShopTagIds } from './automations'
import { SHOP_TEMPLATES } from './templates'

const TAG_KEYS = Object.keys(SHOP_TAGS) as (keyof typeof SHOP_TAGS)[]
const TAG_NAMES = TAG_KEYS.map((k) => SHOP_TAGS[k].name)
const AUTOMATION_NAMES = buildShopAutomations({
  optOut: '',
  optIn: '',
  awaySent: '',
  codConfirmed: '',
}).map((a) => a.name)
const TEMPLATE_NAMES = SHOP_TEMPLATES.map((t) => t.name)

const UNIQUE_VIOLATION = '23505'

export interface ShopPackCounts {
  tags: number
  automations: number
  templates: number
}

/** Rows of `table` in this account whose name is in the pack, oldest first. */
async function existing(
  db: SupabaseClient,
  table: 'tags' | 'automations' | 'message_templates',
  accountId: string,
  names: string[],
): Promise<Map<string, string>> {
  const { data, error } = await db
    .from(table)
    .select('id, name')
    .eq('account_id', accountId)
    .in('name', names)
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  const byName = new Map<string, string>()
  for (const row of (data ?? []) as { id: string; name: string }[]) {
    if (!byName.has(row.name)) byName.set(row.name, row.id)
  }
  return byName
}

/** Names of the pack's automations and templates this account doesn't have. */
export async function missingFromShopPack(
  db: SupabaseClient,
  accountId: string,
): Promise<{ automations: string[]; templates: string[] }> {
  const [automations, templates] = await Promise.all([
    existing(db, 'automations', accountId, AUTOMATION_NAMES),
    existing(db, 'message_templates', accountId, TEMPLATE_NAMES),
  ])
  return {
    automations: AUTOMATION_NAMES.filter((n) => !automations.has(n)),
    templates: TEMPLATE_NAMES.filter((n) => !templates.has(n)),
  }
}

/**
 * Add whatever the account is missing. Rows are matched by name and existing
 * ones are never touched, so running it again adds nothing and keeps the
 * owner's edits. Automations go in paused, templates as unsent drafts.
 *
 * `db` is the service-role client: the caller must have checked the role.
 */
export async function installShopPack(
  db: SupabaseClient,
  { accountId, userId }: { accountId: string; userId: string },
): Promise<{ added: ShopPackCounts; skipped: ShopPackCounts }> {
  const owner = { account_id: accountId, user_id: userId }
  const added: ShopPackCounts = { tags: 0, automations: 0, templates: 0 }

  const tags = await existing(db, 'tags', accountId, TAG_NAMES)
  const tagIds = {} as ShopTagIds
  for (const key of TAG_KEYS) {
    const { name, color } = SHOP_TAGS[key]
    let id = tags.get(name)
    if (!id) {
      const { data, error } = await db
        .from('tags')
        .insert({ ...owner, name, color })
        .select('id')
        .single()
      if (error || !data?.id) throw new Error(error?.message ?? `tag "${name}" was not created`)
      id = data.id as string
      added.tags++
    }
    tagIds[key] = id
  }

  const missing = await missingFromShopPack(db, accountId)

  for (const template of SHOP_TEMPLATES) {
    if (!missing.templates.includes(template.name)) continue
    const { error } = await db.from('message_templates').insert({
      ...owner,
      name: template.name,
      category: template.category,
      language: template.language,
      ...templatePayloadColumns(template),
      status: 'DRAFT',
      meta_template_id: null,
    })
    // Someone else added it since we looked: that counts as already there.
    if (error?.code === UNIQUE_VIOLATION) continue
    if (error) throw new Error(error.message)
    added.templates++
  }

  // Last one first: the list shows the newest on top, so it reads in order.
  for (const { steps, ...automation } of buildShopAutomations(tagIds).reverse()) {
    if (!missing.automations.includes(automation.name)) continue
    const { data, error } = await db
      .from('automations')
      .insert({ ...owner, ...automation, is_active: false })
      .select('id')
      .single()
    if (error || !data?.id) {
      throw new Error(error?.message ?? `automation "${automation.name}" was not created`)
    }
    const stepsError = await insertSteps(data.id as string, steps)
    if (stepsError) {
      // Left behind, the empty row would count as installed on the next try.
      const { error: cleanupError } = await db
        .from('automations')
        .delete()
        .eq('id', data.id)
        .eq('account_id', accountId)
      if (cleanupError) console.error('[shop-pack] cleanup failed:', data.id, cleanupError)
      throw new Error(stepsError)
    }
    added.automations++
  }

  return {
    added,
    skipped: {
      tags: TAG_KEYS.length - added.tags,
      automations: AUTOMATION_NAMES.length - added.automations,
      templates: SHOP_TEMPLATES.length - added.templates,
    },
  }
}
