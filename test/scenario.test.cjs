const test = require('node:test')
const assert = require('node:assert/strict')
const { solve, verify } = require('../planner')
const { parse } = require('../language')
const { calendar, notices } = require('../exports')
const data = require('../campus')
const { rooms, sessions } = data
const closures = [
  'A101 has a burst pipe. Close it from 10:00 to 12:00.',
  'Projector down in B201 from 10:00 to 11:00. Room unavailable.',
  'C301 is closed from 10:00 to 11:00.',
].map((text) => parse(text, rooms))
test('two successive incidents, one hold, then recovery and updates', () => {
  assert.ok(closures.every((c) => c.ready))
  const before = JSON.stringify(data)
  const run = (n) => solve(rooms, sessions, closures.slice(0, n))
  const a = run(1)
  assert.equal(a.assignments.c2, 'B201')
  assert.equal(a.assignments.c3, 'A102')
  assert.ok(
    a.alternatives.c2.find((r) => r.room === 'A102').reasons.includes('Missing step-free access'),
  )
  const b = run(2)
  assert.equal(b.stats.seats, 76)
  assert.equal(b.assignments.c2, 'C301')
  assert.equal(b.assignments.c3, 'A102')
  assert.deepEqual(verify(rooms, sessions, closures.slice(0, 2), b.assignments), [])
  const c = run(3)
  assert.equal(c.stats.held, 1)
  assert.equal(c.assignments.c2, null)
  assert.throws(() => calendar(data, c))
  assert.throws(() => notices(data, c))
  assert.deepEqual(run(2), b)
  assert.equal(calendar(data, b).split('BEGIN:VEVENT').length, 3)
  assert.match(notices(data, b), /C301/)
  assert.equal(JSON.stringify(data), before)
})
