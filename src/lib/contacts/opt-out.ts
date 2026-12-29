/** Tag that marks a contact who asked for no more offers. */
export const OPT_OUT_TAG_NAME = 'STOP: no offers'
/** Tag that marks a contact who agreed to receive offers. */
export const OPT_IN_TAG_NAME = 'Offers OK'

const OPT_OUT_PHRASES = new Set([
  'stop',
  'unsubscribe',
  'stop offers',
  'stop messages',
  'stop all',
  'stop promotions',
])

/**
 * An opt-out message without its punctuation ("STOP." -> "STOP"), so an
 * `exact` keyword automation matches it. Case is kept for keywords that
 * are case sensitive.
 */
export function normalizeOptOutText(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Whether the whole message is an opt-out ("STOP", " stop. "). A sentence
 * that merely contains the word ("can I stop by?") is not one.
 */
export function isOptOutMessage(text: string | null | undefined): boolean {
  return OPT_OUT_PHRASES.has(normalizeOptOutText(text ?? '').toLowerCase())
}
