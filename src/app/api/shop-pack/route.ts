import { NextResponse } from 'next/server'
import { getCurrentAccount, requireRole, toErrorResponse, type AccountContext } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { installShopPack, missingFromShopPack } from '@/lib/shop-pack/install'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

/** Which pack automations and templates the account doesn't have yet. */
export async function GET() {
  let ctx: AccountContext
  try {
    ctx = await getCurrentAccount()
  } catch (err) {
    return toErrorResponse(err)
  }
  try {
    return NextResponse.json({ missing: await missingFromShopPack(supabaseAdmin(), ctx.accountId) })
  } catch (err) {
    console.error('[shop-pack] lookup failed:', err)
    return NextResponse.json({ error: t('shopPack.checkFailed') }, { status: 500 })
  }
}

/**
 * Add the missing parts of the pack. Admin, because tags and message
 * templates are admin-only under RLS and the service-role client bypasses it.
 */
export async function POST() {
  let ctx: AccountContext
  try {
    ctx = await requireRole('admin')
  } catch (err) {
    return toErrorResponse(err)
  }
  try {
    return NextResponse.json(await installShopPack(supabaseAdmin(), ctx))
  } catch (err) {
    console.error('[shop-pack] install failed:', err)
    return NextResponse.json({ error: t('shopPack.installFailed') }, { status: 500 })
  }
}
