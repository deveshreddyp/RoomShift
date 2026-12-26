'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { parse } = require('../language')
const { rooms } = require('../campus')

const report = 'A101 closed 10:00 to 12:00.'
function held(text, prompt) {
  const result = parse(text, rooms)
  assert.equal(result.ready, false, text)
  assert.match(result.error, prompt, text)
}

// Synthetic regressions for the intake policy, separate from the frozen
// holdout. Only a confirmed new report may be passed on to the planner.
test('a withdrawn report asks about the named room and a fresh report can proceed', () => {
  const discarded = parse(report + ' Please disregard.', rooms)
  assert.equal(discarded.ready, false)
  assert.equal(discarded.intent, 'uncertain')
  assert.match(discarded.error, /Is A101 still closed\?.*withdrawn/)
  const confirmed = parse(report, rooms)
  assert.equal(confirmed.ready, true)
  assert.deepEqual([confirmed.room, confirmed.start, confirmed.end], ['A101', 600, 720])
})

test('withdrawals before or after the strongest classifier clause veto the whole notice', () => {
  for (const text of [
    'DISREGARD: B-201 closed from 9am to noon.',
    'A101 unavailable 10:00–12:00. Ignore previous notice.',
    'C301 closed 08:00–10:00. Closure withdrawn.',
    'A101 closed 10am to noon. Sent in error.',
    'C301 closed 8am to 10am. Scratch that.',
    'B201 closed for maintenance 10:30–11:30. False alarm.',
  ]) {
    held(text, /withdrawn/)
  }
})

test('a conflicting update in a separate clause cannot trigger replanning', () => {
  for (const update of [
    'But it’s fine now.',
    'Update: issue sorted.',
    'Repairs are done.',
    'Room usable again.',
    'Power is back.',
    'Use as normal.',
    'All clear.',
    'The outage ended.',
  ]) {
    held(report + ' ' + update, /Is A101 still closed\?/)
  }
})

test('the agent asks for exact endpoints instead of guessing a duration or AM/PM', () => {
  for (const interval of [
    'between 10 and 11 am',
    'from 7:00 to 8:00 pm',
    'from 7 am to 8:00',
    'around 9am to noon',
    '10:00 to ~11:30',
    '10:00–12:00 and 14:00–15:00',
  ]) {
    held('A101 closed ' + interval, /When is A101 closed\?.*exact times/)
  }
})

test('local day and timezone stay explicit when a notice conflicts with the timetable', () => {
  for (const suffix of ['PST', 'UTC', 'tomorrow', 'on 27 Dec']) {
    held('A101 closed 10:00–12:00 ' + suffix, /displayed day.*IST/)
  }
})

test('clear intervals and ongoing outages survive the contradiction checks', () => {
  for (const [text, start, end] of [
    ['A101 closed 10:00–12:00 IST today.', 600, 720],
    ['A101 closed 7 pm to 8 pm.', 1140, 1200],
    ['A101 closed 19:00 to 20:00.', 1140, 1200],
    ['A101 closed 7:00 to 8:00 am.', 420, 480],
    ['A101 closed 11:30 to noon.', 690, 720],
    ['A101 closed for repairs 10:00–12:00.', 600, 720],
    ['Room A101 is unusable 10:00 to 12:00.', 600, 720],
  ]) {
    const result = parse(text, rooms)
    assert.deepEqual([result.ready, result.start, result.end], [true, start, end], text)
  }
})
