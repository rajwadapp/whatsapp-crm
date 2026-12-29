import { describe, expect, it } from 'vitest'

import { isOptOutMessage, normalizeOptOutText } from './opt-out'

describe('isOptOutMessage', () => {
  it.each(['STOP', ' stop. ', 'Stop!', 'unsubscribe', 'STOP  offers', 'stop \u{1F6D1}'])(
    'accepts %j',
    (text) => expect(isOptOutMessage(text)).toBe(true),
  )

  it.each(['can I stop by your shop?', "don't stop", 'stopped', '', '  ', null, undefined])(
    'rejects %j',
    (text) => expect(isOptOutMessage(text)).toBe(false),
  )
})

describe('normalizeOptOutText', () => {
  it('drops punctuation and extra spaces but keeps the case', () => {
    expect(normalizeOptOutText(' STOP.  Offers! ')).toBe('STOP Offers')
  })
})
