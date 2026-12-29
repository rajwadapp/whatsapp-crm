import type { TemplatePayload } from '@/lib/whatsapp/template-validators'

const STOP_FOOTER = 'Reply STOP to opt out'

const utility = (name: string, body_text: string, samples: string[]): TemplatePayload => ({
  name,
  category: 'Utility',
  language: 'en',
  body_text,
  sample_values: { body: samples },
})

const marketing = (name: string, body_text: string, samples: string[]): TemplatePayload => ({
  ...utility(name, body_text, samples),
  category: 'Marketing',
  footer_text: STOP_FOOTER,
})

/**
 * Message templates for the shop pack. The store fills these in by name and
 * by the order of {{1}}, {{2}}…: change neither. Meta rejects a body that
 * starts or ends with a variable.
 */
export const SHOP_TEMPLATES: TemplatePayload[] = [
  utility(
    'order_confirmed',
    'Hi {{1}}, thank you for your order. Your order number is {{2}}.\n\nWe will message you here when it is dispatched.',
    ['Priya', '1024'],
  ),
  utility(
    'order_shipped',
    'Hi {{1}}, your order {{2}} is on its way.\n\nTrack it here: {{3}}\n\nReply to this message if you need any help.',
    ['Priya', '1024', 'https://example.com/track/1024'],
  ),
  utility(
    'order_delivered',
    'Hi {{1}}, your order {{2}} has been delivered.\n\nIf anything is wrong with it, reply here with a photo and we will help you.',
    ['Priya', '1024'],
  ),
  {
    ...utility(
      'cod_confirm',
      // The store sends the amount with its currency sign, so none here.
      'Hi {{1}}, we have your cash on delivery order {{2}}.\n\nAmount to pay on delivery: {{3}}\n\nPlease confirm so that we can dispatch it.',
      ['Priya', '1024', '₹1,199'],
    ),
    buttons: [
      { type: 'QUICK_REPLY', text: 'Confirm order' },
      { type: 'QUICK_REPLY', text: 'Cancel order' },
    ],
  },
  marketing(
    'cart_reminder',
    'Hi {{1}}, you left something in your cart.\n\nYou can pick up where you stopped: {{2}}\n\nIf you have a question about a piece, just reply here.',
    ['Priya', 'https://example.com/cart'],
  ),
  marketing(
    'review_request',
    'Hi {{1}}, we hope you are enjoying your {{2}}.\n\nHow did you like it? Reply here and tell us. A photo is welcome too.',
    ['Priya', 'pearl drop earrings'],
  ),
  {
    ...marketing(
      'new_collection',
      'Hi {{1}}, new pieces have just come in at our shop.\n\nWould you like to see them?',
      ['Priya'],
    ),
    buttons: [{ type: 'QUICK_REPLY', text: 'Show me' }],
  },
  marketing(
    'festive_offer',
    'Hi {{1}}, we have a festive offer for you.\n\nUse the code {{2}} when you order. Reply here if you would like help choosing a piece.',
    ['Priya', 'FESTIVE'],
  ),
  marketing(
    'back_in_stock',
    'Hi {{1}}, good news. The {{2}} is back in stock.\n\nYou can see it here: {{3}}\n\nReply to this message if you have a question.',
    ['Priya', 'pearl drop earrings', 'https://example.com/products/103'],
  ),
]
