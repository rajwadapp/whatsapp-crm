import { describe, expect, it } from 'vitest'
import type { Automation } from '@/types'
import type { BuilderStepInput } from '@/lib/automations/steps-tree'
import { triggerMatches } from '@/lib/automations/engine'
import {
  validateStepsForActivation,
  validateTriggerForActivation,
} from '@/lib/automations/validate'
import { extractVariableIndices, validateTemplatePayload } from '@/lib/whatsapp/template-validators'
import { buildShopAutomations } from './automations'
import { SHOP_TEMPLATES } from './templates'

const AUTOMATIONS = buildShopAutomations({
  optOut: 'tag-out',
  optIn: 'tag-in',
  awaySent: 'tag-away',
  codConfirmed: 'tag-cod',
})
const byName = (name: string) => AUTOMATIONS.find((a) => a.name === name)!

const fillIn = (steps: BuilderStepInput[]): BuilderStepInput[] =>
  JSON.parse(JSON.stringify(steps).replace(/\[your [^\]]+\]/g, 'filled in'))

/** Whether running `steps` on `text` reaches a send, as the engine would. */
function sends(steps: BuilderStepInput[], text: string): boolean {
  return steps.some((s) => {
    if (s.step_type !== 'condition') return s.step_type.startsWith('send_')
    if (s.step_config.subject !== 'message_content') throw new Error('unexpected condition')
    const taken = text.toLowerCase().includes(String(s.step_config.value).toLowerCase())
    return sends((taken ? s.branches?.yes : s.branches?.no) ?? [], text)
  })
}

/** Keyword automations that answer `text`. */
const replies = (text: string) =>
  AUTOMATIONS.filter(
    (a) =>
      a.trigger_type === 'keyword_match' &&
      triggerMatches(a as unknown as Automation, { message_text: text }) &&
      sends(a.steps, text),
  ).map((a) => a.name)

describe('shop pack automations', () => {
  it('has twelve, each with its own name', () => {
    expect(new Set(AUTOMATIONS.map((a) => a.name)).size).toBe(12)
  })

  it.each(AUTOMATIONS.map((a) => [a.name, a] as const))('%s can be turned on once filled in', (_, a) => {
    expect(validateTriggerForActivation(a.trigger_type, a.trigger_config)).toEqual([])
    expect(validateStepsForActivation(fillIn(a.steps) as never)).toEqual([])
  })

  it('only the two with a blank to fill in are refused as they are', () => {
    const refused = AUTOMATIONS.filter((a) => validateStepsForActivation(a.steps as never).length > 0)
    expect(refused.map((a) => a.name)).toEqual(['Delivery and COD', 'Shop closed reply'])
  })
})

describe('which automations answer a message', () => {
  it.each<[string, string[]]>([
    ['STOP', ['STOP: no more offers']],
    ['unsubscribe', ['STOP: no more offers']],
    ['can I stop by the shop?', []],
    ['Offers', ['Join the offers list']],
    ['START', ['Join the offers list']],
    ['Hi', []],
    ['price?', ['Price by code']],
    ['price of code 103', ['Price by code']],
    ['ye kitne ka hai', ['Price by code']],
    ['do you have cod', ['Delivery and COD']],
    ['is cash on delivery available', ['Delivery and COD']],
    ['delivery cost?', ['Delivery and COD']],
    ['delivery charges kitna', ['Delivery and COD']],
    ['Shipping rate to Pune', ['Delivery and COD']],
    ['which size for me', ['Size help for bangles']],
    ['exchange for bigger size', ['Order help']],
    ['wrong size, want to return', ['Order help']],
    ['is this real gold?', ['Is it real gold?']],
    ['will it tarnish', ['Is it real gold?']],
    ['where is my order', ['Order help']],
    ['delivery of my order?', ['Order help']],
    ['track delivery', ['Order help']],
    ['cancel my order', ['Order help']],
    ['it came broken', ['Order help']],
    ['please call me', ['Talk to us']],
    ['refund for cod order', ['Order help']],
    ['delivery came damaged', ['Order help']],
    ['return cod order', ['Order help']],
    ['my order is the wrong size', ['Order help']],
    ['call me about my order', ['Order help']],
    ['cancel order and refund', ['COD cancelled']],
    // Known double: guarding this too would bury the text the owner has to
    // edit even deeper, and the button tap itself doesn't mention COD.
    ['confirm order, cod', ['Delivery and COD', 'COD confirmed']],
    // Two questions in one message get both answers.
    ['is it real gold? price?', ['Price by code', 'Is it real gold?']],
    // Buttons: a tap arrives as its title.
    ['Price by code', ['Price by code']],
    ['Delivery and COD', ['Delivery and COD']],
    ['Talk to us', ['Talk to us']],
    ['Confirm order', ['COD confirmed']],
    ['Cancel order', ['COD cancelled']],
    ['Show me', []],
  ])('%s', (text, expected) => {
    expect(replies(text)).toEqual(expected)
  })

  it('every welcome button is answered by exactly one automation', () => {
    const { buttons } = byName('First message welcome').steps[0].step_config as {
      buttons: { title: string }[]
    }
    for (const { title } of buttons) expect(replies(title), title).toEqual([title])
  })
})

describe('shop pack templates', () => {
  it('keeps the names and number of values the store sends', () => {
    expect(
      SHOP_TEMPLATES.map((t) => [t.category, t.name, extractVariableIndices(t.body_text).length]),
    ).toEqual([
      ['Utility', 'order_confirmed', 2],
      ['Utility', 'order_shipped', 3],
      ['Utility', 'order_delivered', 2],
      ['Utility', 'cod_confirm', 3],
      ['Marketing', 'cart_reminder', 2],
      ['Marketing', 'review_request', 2],
      ['Marketing', 'new_collection', 1],
      ['Marketing', 'festive_offer', 2],
      ['Marketing', 'back_in_stock', 3],
    ])
  })

  it.each(SHOP_TEMPLATES.map((t) => [t.name, t] as const))('%s is accepted', (_, t) => {
    expect(() => validateTemplatePayload(t)).not.toThrow()
    expect(t.language).toBe('en')
    // Meta: no variable at either end, punctuation doesn't count.
    expect(t.body_text).not.toMatch(/^[\s\p{P}]*\{\{\d+\}\}/u)
    expect(t.body_text).not.toMatch(/\{\{\d+\}\}[\s\p{P}]*$/u)
    expect(t.footer_text).toBe(t.category === 'Marketing' ? 'Reply STOP to opt out' : undefined)
  })
})
