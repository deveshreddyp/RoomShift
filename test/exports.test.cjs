'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { calendar, notices } = require('../exports.js')
const { solve } = require('../planner.js')

function example() {
  const rooms = ['A1', 'A2', 'B1'].map((id) => ({ id, capacity: 30, features: [], building: id[0] }))
  const sessions = [
    {
      id: 'one',
      title: 'AI',
      room: 'A1',
      start: 540,
      end: 600,
      size: 30,
      needs: [],
      teacher: 'Dr Rao',
      group: 'IT-1',
    },
    { id: 'two', title: 'Morning lab', room: 'A1', start: 300, end: 330, size: 20, needs: [] },
    { id: 'three', title: 'Unchanged', room: 'B1', start: 660, end: 700, size: 10, needs: [] },
  ]
  const plan = solve(rooms, sessions, [{ room: 'A1', start: 300, end: 600 }])
  return { data: { name: 'North Campus', date: '2026-12-26', rooms, sessions }, plan }
}
const unfold = (text) => text.replace(/\r\n /g, '')
const ids = (text) => unfold(text).match(/^UID:.*$/gm)

test('exports changed classes only and converts India time to UTC across midnight', () => {
  const { data, plan } = example()
  const raw = calendar(data, plan)
  assert.equal(raw.endsWith('END:VCALENDAR\r\n'), true)
  assert.doesNotMatch(raw.replace(/\r\n/g, ''), /[\n\r]/)
  assert.equal(ids(raw).length, 2)
  assert.doesNotMatch(raw, /Unchanged|MAILTO|ATTENDEE|METHOD:/)
  assert.match(raw, /DTSTART:20261225T233000Z\r\nDTEND:20261226T000000Z/)
  assert.match(raw, /DTSTART:20261226T033000Z\r\nDTEND:20261226T043000Z/)
  assert.match(raw, /LOCATION:A2/)
  assert.match(raw, /SEQUENCE:1\r\n/)
  const note = notices(data, plan)
  for (const part of ['North Campus', '2026-12-26', 'A1', 'A2', '09:00–10:00 IST', 'IT-1', 'Dr Rao'])
    assert.ok(note.includes(part))
  assert.ok(note.indexOf('Morning lab') < note.indexOf('AI'))
  assert.doesNotMatch(note, /undefined|null|Unchanged/)
})

test('stable UIDs across room changes and revisions', () => {
  const { data, plan } = example()
  const original = ids(calendar(data, plan))
  assert.notEqual(original[0], original[1])
  plan.assignments.one = 'B1'
  const revised = calendar(data, plan, 42)
  assert.deepEqual(ids(revised), original)
  assert.match(revised, /SEQUENCE:42/)
  assert.match(revised, /LOCATION:B1/)
})

test('escapes punctuation, prevents injected lines and folds by UTF-8 octets', () => {
  const { data, plan } = example()
  data.sessions[0].title = 'AI, ML; maths\\lab\nATTENDEE:fake ' + 'ಕನ್ನಡ 🧑🏽‍💻'.repeat(12)
  const raw = calendar(data, plan)
  for (const line of raw.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  assert.doesNotMatch(raw, /\r\nATTENDEE:|\uFFFD/)
  assert.ok(
    unfold(raw).includes('SUMMARY:AI\\, ML\\; maths\\\\lab ATTENDEE:fake ' + 'ಕನ್ನಡ 🧑🏽‍💻'.repeat(12)),
  )
})

test('rejects unsafe plans, invalid dates and invalid revisions', () => {
  const { data, plan } = example()
  for (const fn of [calendar, notices]) {
    assert.throws(() => fn(data, { ...plan, verified: false }))
    assert.throws(() => fn(data, { ...plan, stats: { held: 1 } }))
    assert.throws(() => fn(data, { ...plan, assignments: {} }))
    assert.throws(() => fn(data, { ...plan, assignments: { ...plan.assignments, one: null } }))
    assert.throws(() => fn({ ...data, date: '2026-02-29' }, plan))
    assert.throws(() => fn(data, solve(data.rooms, data.sessions, [])))
  }
  assert.throws(() => calendar(data, plan, -1))
  assert.throws(() => calendar(data, plan, 1.1))
})
