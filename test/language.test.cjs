'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { parse } = require('../language.js')

const rooms = ['A101', 'B201', 'C302'].map((id) => ({ id }))
const read = (text) => parse(text, rooms)

// Hand-authored synthetic integration checks. These complete reports are not
// in the training corpus. This checks behavior, not real-world accuracy.
const closures = [
  ['A101 has a burst pipe. Close it from 10:00 to 12:00.', 'A101', 600, 720],
  ['Projector down in B201 from 10:00 to 11:00. Room unavailable.', 'B201', 600, 660],
  ['A101 is closed from 10 am to noon for repairs', 'A101', 600, 720],
  ['Water leak in A101, unavailable 10:00–12:00', 'A101', 600, 720],
  ['B-201 closed 08:10—09:50', 'B201', 490, 590],
  ['Room a 101 will be closed between 11:35 am and 2:30 pm.', 'A101', 695, 870],
  ['Power outage in C302 from noon until 1:05 p.m.', 'C302', 720, 785],
  ['C302 has a water leak 10:00-11:00', 'C302', 600, 660],
  ['Please close A101 12 a.m. to 1 a.m.', 'A101', 0, 60],
  ['b201 is unavailable for painting 12:05PM through 1:15PM', 'B201', 725, 795],
  ['C302: room closed 12 noon-13:30', 'C302', 720, 810],
  ['A101 closed for inspection 9am-10am. A101 only.', 'A101', 540, 600],
]
for (const [description, room, start, end] of closures) {
  test('accepts ' + description, () => {
    const parsed = read(description)
    assert.deepEqual(
      { ...parsed, score: undefined },
      {
        intent: 'close',
        room,
        start,
        end,
        ready: true,
        error: '',
        score: undefined,
      },
    )
    assert.ok(parsed.score >= 0 && parsed.score <= 1)
  })
}

const rejected = {
  open: [
    'Power restored in C302',
    'A101 reopened 10:00–12:00',
    'B201 is open again',
    'Cancel the A101 closure 10:00–11:00',
    'A101 closed 10 am to noon but now available',
    'The leak was fixed in A101, 10am to noon',
  ],
  uncertain: [
    'Maybe B201 will be closed 10:00-11:00',
    'A101 is not closed 10:00-11:00',
    'Do not close C302 between 10 am and noon.',
    'Can you close B201 10am-1pm?',
    'Is A101 closed 10 am to noon',
    "A101 isn't closed from 10:00 to 11:00",
    'A101 10:00-11:00 room closed?',
    'Room A101 closed if repairs happen 09:00-12:30',
    'A101 projector is unavailable 10am to noon',
    'B201 closed 09:00 to 16:00 tomorrow',
    'C302 closed 08:30-10:15 and 14:00-15:00',
    'A101 unavailable 10:00-13:00 or 14:00',
    'A101 & B201 closed 10:00–11:00',
    'X999 closed 10:00–11:00',
    'Close A101 and X999 from 10am to noon',
    'Room closed 10:00 to 11:00',
    'A101 closed today',
    'C302 closed from 8:00',
    'A101 closed 10 to 11',
    'B201 closed 8-10pm',
    'A101 closed 23:59-01:00',
    'A101 closed at 11:10 and 11:20',
    'A101 closed 10:60-11:30',
    'B201 closed 08:00-25:00',
    'C302 closed 15pm to 17pm',
    'B201 closed 09:00–09:00',
    'A101 closed 9am to 10am on 14 Dec',
    'A101 closed 10:00-11:00 UTC',
    '',
    null,
    'x'.repeat(501),
  ],
  other: [
    'The weather is nice',
    'Faculty meeting B201 13:00 to 14:00',
    'Please close the window in A101 from 12pm to 1pm',
    'B201 projector down from 10am until noon',
    'Book A101 09:30–10:30',
  ],
}
for (const [intent, reports] of Object.entries(rejected)) {
  for (const report of reports) {
    test(intent + ' ' + String(report).slice(0, 68), () => {
      const actual = read(report)
      assert.equal(actual.ready, false)
      assert.equal(actual.intent, intent)
      assert.ok(actual.error)
      assert.ok(actual.score >= 0 && actual.score <= 1)
    })
  }
}

test('does not infer missing or conflicting fields', () => {
  assert.equal(read('A101 and B201 closed 08:30-13:00').room, null)
  assert.equal(read('A101 closed after 9am').end, null)
  assert.equal(read('X999 closed 9am-10am').room, null)
  assert.equal(read('A101 closed today').start, null)
  assert.equal(read('B201 closed 8-10pm').start, null)
})

// Separate, synthetic holdout drafted after the model and policy were frozen.
// Check the decision that matters to the planner, including unseen combinations.
test('held-out English reports route to planning or abstention', () => {
  const cases = [
    ['Maintenance alert: A-101 now unavailable 07:45 to 09:05.', true],
    ['Closed for rewiring: C302, 1:15 pm until 3:45 pm.', true],
    ['B201 will be unavailable 11:30 am – noon.', true],
    ['Flooding at A101 14:50–15:40. Room closed.', true],
    ['B201, room shut for painting 08:00-09:15', true],
    ['C302 is temporarily unavailable between 7:45am and 9:20am', true],
    ['Close room B201 from 16:10 till 18:25.', true],
    ['Leak identified, room A101 is blocked 7:30 am to 11:20 am.', true],
    ['Would B201 be closed at 10am through 11am?', false],
    ['C302 unavailable 1:30pm-3:45pm unless repairs finish first', false],
    ['A101 closed from 18:00 until 9am', false],
    ['B201 unavailable from 09:00 to 10:30, now cleared for classes.', false],
    ['Please update the booking for C302 between noon and 1:30 pm', false],
    ['C302 closed for renovation from 8 am to 10 am next week', false],
    ['Closure of B201 was canceled at noon.', false],
    ['A101 and C302 are unavailable from 7:55 am through 10 am', false],
    ['Are repairs complete in A101 from 11:30am-1:30pm', false],
    ['C302 2:00 pm to 3:15 pm. No outage reported.', false],
    ['B201 unavailable 8am until further notice', false],
    ['A101 is closed either 9:30am–10:15am or 1:10pm–2:05pm', false],
  ]
  const misses = cases.filter(([text, ready]) => read(text).ready !== ready)
  assert.deepEqual(misses, [])
})
