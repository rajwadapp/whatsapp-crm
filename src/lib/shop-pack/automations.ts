import type { AutomationTriggerType } from '@/types'
import type { BuilderStepInput } from '@/lib/automations/steps-tree'
import { OPT_IN_TAG_NAME, OPT_OUT_TAG_NAME } from '@/lib/contacts/opt-out'

/** Tags the pack needs, keyed by how the automations below refer to them. */
export const SHOP_TAGS = {
  optOut: { name: OPT_OUT_TAG_NAME, color: '#ef4444' },
  optIn: { name: OPT_IN_TAG_NAME, color: '#22c55e' },
  awaySent: { name: 'Away reply sent', color: '#64748b' },
  codConfirmed: { name: 'COD confirmed', color: '#3b82f6' },
} as const

export type ShopTagIds = Record<keyof typeof SHOP_TAGS, string>

export interface ShopAutomation {
  name: string
  description: string
  trigger_type: AutomationTriggerType
  trigger_config: Record<string, unknown>
  steps: BuilderStepInput[]
}

const send = (text: string): BuilderStepInput => ({ step_type: 'send_message', step_config: { text } })
const addTag = (tag_id: string): BuilderStepInput => ({ step_type: 'add_tag', step_config: { tag_id } })
const removeTag = (tag_id: string): BuilderStepInput => ({ step_type: 'remove_tag', step_config: { tag_id } })
const assignSomeone: BuilderStepInput = {
  step_type: 'assign_conversation',
  step_config: { mode: 'round_robin' },
}
const words = (...keywords: string[]) => ({ keywords, match_type: 'word' })
const exact = (...keywords: string[]) => ({ keywords, match_type: 'exact' })

/**
 * Run `steps` only when the message mentions none of `phrases`. Every
 * matching automation answers a message and keywords can't exclude, so this
 * is what keeps "delivery cost?" from getting two replies. The engine tests
 * for a substring: never pass a phrase hiding in a common word ("cod" is in
 * "code").
 */
function unlessMentions(phrases: string[], steps: BuilderStepInput[]): BuilderStepInput[] {
  return phrases.reduceRight<BuilderStepInput[]>(
    (inner, value) => [
      {
        step_type: 'condition',
        step_config: { subject: 'message_content', value },
        branches: { yes: [], no: inner },
      },
    ],
    steps,
  )
}

/** The automations, in the order the shop owner should read them. */
export function buildShopAutomations(tag: ShopTagIds): ShopAutomation[] {
  return [
    {
      name: 'STOP: no more offers',
      description: 'Takes the customer off your offers when they reply STOP. Turn this on first.',
      trigger_type: 'keyword_match',
      trigger_config: exact('stop', 'unsubscribe', 'stop offers', 'stop messages', 'stop all', 'stop promotions'),
      steps: [
        addTag(tag.optOut),
        removeTag(tag.optIn),
        send(
          "Done, we won't send you any more offers. You can still message us here about your orders any time.\n\nIf you change your mind, reply OFFERS.",
        ),
      ],
    },
    {
      name: 'Join the offers list',
      description: 'Adds the customer to your offers when they reply OFFERS or START.',
      trigger_type: 'keyword_match',
      trigger_config: exact('offers', 'start'),
      steps: [
        removeTag(tag.optOut),
        addTag(tag.optIn),
        send(
          "Thank you, you're on our list. We'll message you here when new pieces and offers come in.\n\nReply STOP any time and we'll stop.",
        ),
      ],
    },
    {
      name: 'First message welcome',
      description: 'Greets a new customer and offers three quick choices.',
      trigger_type: 'first_inbound_message',
      trigger_config: {},
      steps: [
        {
          step_type: 'send_buttons',
          step_config: {
            kind: 'buttons',
            body: 'Hello, and thank you for messaging us. How can we help you today?\n\nTap a button below, or just type your question.',
            buttons: [
              { id: 'shop_price', title: 'Price by code' },
              { id: 'shop_delivery', title: 'Delivery and COD' },
              { id: 'shop_talk', title: 'Talk to us' },
            ],
          },
        },
      ],
    },
    {
      name: 'Price by code',
      description: 'Asks for the code from the reel. Leaves delivery cost questions to "Delivery and COD".',
      trigger_type: 'keyword_match',
      trigger_config: words('price', 'rate', 'cost', 'kitna', 'kitne'),
      steps: unlessMentions(
        ['delivery', 'shipping'],
        [
          send(
            'Please send us the code shown on the reel, for example 103. If you have already sent it, there is no need to send it again.\n\nOne of us will confirm the price and whether the piece is in stock.',
          ),
        ],
      ),
    },
    {
      name: 'Delivery and COD',
      description:
        'Shares your dispatch time and asks for the pincode. Leaves messages about an order already placed to "Order help".',
      trigger_type: 'keyword_match',
      trigger_config: words('delivery', 'shipping', 'cod', 'cash on delivery', 'pincode'),
      steps: unlessMentions(
        ['my order', 'track', 'return', 'refund', 'damaged'],
        [
          send(
            'We dispatch orders within [your dispatch time].\n\nPlease send us your 6 digit pincode, and the code of the piece you like. One of us will confirm the price, the delivery charge and whether cash on delivery is available for your area.',
          ),
        ],
      ),
    },
    {
      name: 'Size help for bangles',
      description: 'Explains 2.4, 2.6 and 2.8 and how to measure. Leaves orders, returns and exchanges to "Order help".',
      trigger_type: 'keyword_match',
      trigger_config: words('size', 'wrist'),
      steps: unlessMentions(
        ['my order', 'exchange', 'return'],
        [
          send(
            'To find your bangle size, take a bangle that fits you well and measure straight across the inside, from edge to edge at the widest point.\n\nAbout 5.7 cm is size 2.4\nAbout 6 cm is size 2.6\nAbout 6.4 cm is size 2.8\n\nIf you are between two sizes, the bigger one is easier to slip on. Send us your measurement and we will help you choose.',
          ),
        ],
      ),
    },
    {
      name: 'Is it real gold?',
      description: 'Says honestly that the pieces are imitation jewellery, with care tips.',
      trigger_type: 'keyword_match',
      trigger_config: words('real gold', 'original gold', 'gold plated', 'asli', 'material', 'tarnish'),
      steps: [
        send(
          'Our pieces are imitation jewellery. They are not real gold.\n\nTo keep the finish looking good for longer:\n- Put jewellery on last, after perfume and cream\n- Keep it away from water and sweat\n- Wipe it with a soft dry cloth after wearing\n- Store it in a closed pouch or box\n\nIf you would like to know about one piece, send us its code.',
        ),
      ],
    },
    {
      name: 'Order help',
      description: 'Asks for the order number and gives the chat to your team. Leaves "cancel order" to "COD cancelled".',
      trigger_type: 'keyword_match',
      trigger_config: words(
        'my order',
        'order status',
        'track',
        'tracking',
        'return',
        'exchange',
        'refund',
        'damaged',
        'broken',
      ),
      steps: unlessMentions(['cancel order'], [
        send(
          'We will help you with your order. Please send us your order number.\n\nIf something is wrong with the piece, a photo helps too. One of us will check and reply here.',
        ),
        assignSomeone,
      ]),
    },
    {
      name: 'Talk to us',
      description: 'Tells the customer a person will reply and gives the chat to your team. Leaves "my order" to "Order help".',
      trigger_type: 'keyword_match',
      trigger_config: words('talk to us', 'call me', 'human'),
      steps: unlessMentions(['my order'], [
        send(
          'Of course. One of us will read your message and reply here.\n\nTell us what you need in the meantime, and we can answer faster.',
        ),
        assignSomeone,
      ]),
    },
    {
      name: 'Shop closed reply',
      description: 'Replies between 8 pm and 10 am India time, without repeating it on every message.',
      trigger_type: 'new_message_received',
      trigger_config: {},
      steps: [
        {
          step_type: 'condition',
          step_config: { subject: 'time_of_day', operand: '20:00-10:00', timezone: 'Asia/Kolkata' },
          branches: {
            yes: [
              {
                step_type: 'condition',
                step_config: { subject: 'tag_presence', operand: tag.awaySent },
                branches: {
                  yes: [],
                  no: [
                    addTag(tag.awaySent),
                    send(
                      'Thank you for your message. Our shop is closed right now and opens at [your opening time].\n\nWe have your message and will reply when we open.',
                    ),
                    // Ten hours is the length of the open day, so the tag is
                    // always gone before the next evening starts.
                    { step_type: 'wait', step_config: { amount: 10, unit: 'hours' } },
                    removeTag(tag.awaySent),
                  ],
                },
              },
            ],
            no: [],
          },
        },
      ],
    },
    {
      name: 'COD confirmed',
      description: 'Tags the customer when they tap "Confirm order" on the cash on delivery message.',
      trigger_type: 'keyword_match',
      trigger_config: words('confirm order'),
      steps: [
        addTag(tag.codConfirmed),
        send(
          'Thank you, your cash on delivery order is confirmed. We will message you here when it is dispatched.',
        ),
      ],
    },
    {
      name: 'COD cancelled',
      description: 'Gives the chat to your team when the customer taps "Cancel order".',
      trigger_type: 'keyword_match',
      trigger_config: words('cancel order'),
      steps: [
        send(
          'We have your request to cancel. One of us will check your order and confirm here.\n\nIf you tapped this by mistake, just tell us.',
        ),
        assignSomeone,
      ],
    },
  ]
}
