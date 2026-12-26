// Offline replay of ITC 2007 comp01 with one *simulated* room outage per run.
// node test/udine.cjs /path/to/comp01.ctt /path/to/comp01.ctt.sol
// Inputs from https://github.com/Docheinstein/itc2007-cct/tree/1722616f834e5a5d0faffa25e99ef3a9def922e0
// datasets/comp01.ctt and results/races/comp01.ctt.sol (solver output).
'use strict'
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { solve, verify } = require('../planner.js')

function input(path, digest) {
  if (!path) throw new Error('Usage: node test/udine.cjs comp01.ctt comp01.ctt.sol')
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim()
  assert.equal(createHash('sha256').update(text).digest('hex'), digest, 'Check pinned file ' + path)
  return text
}
const instance = input(
  process.argv[2],
  'c409e28d52390f00590e80f455647883d29b5642bad167bd4c443af2b3ac2449',
)
const solution = input(
  process.argv[3],
  '8260bf276fccd864df04e1282a469d8c5d7decc4aecc98ecdd20a9f2b4f9a9dd',
)
const rows = (section) =>
  section
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
const courses = new Map(
  rows(instance.split('COURSES:')[1].split('ROOMS:')[0]).map(([id, teacher, , , size]) => [
    id,
    { teacher, size: Number(size) },
  ]),
)
// One placeholder building and no assumed equipment or accessibility data.
const rooms = rows(instance.split('ROOMS:')[1].split('CURRICULA:')[0]).map(([id, n]) => ({
  id,
  capacity: Number(n),
  building: 'unknown',
  features: [],
}))
const capacity = new Map(rooms.map((r) => [r.id, r.capacity]))
const days = new Map()
for (const [course, room, day, period] of rows(solution)) {
  if (!days.has(day)) days.set(day, [])
  // Periods are slot indices, not observed clock times. Keep their order.
  const start = (8 + Number(period)) * 60
  days.get(day).push({
    id: [course, day, period].join('-'),
    room,
    start,
    end: start + 60,
    needs: [],
    ...courses.get(course),
  })
}

const counts = {
  days: days.size,
  rooms: rooms.length,
  sourceLectures: 0,
  excludedOverCapacity: 0,
  verifiedScenarios: 0,
  affected: 0,
  affectedSeats: 0,
  moved: 0,
  movedSeats: 0,
  heldNoVacancy: 0,
  heldTooSmall: 0,
}
for (const original of days.values()) {
  counts.sourceLectures += original.length
  // Keep over-capacity lectures out of the score and their rooms unavailable.
  // Dropping the bookings outright would create artificial vacancies.
  const sessions = original.filter((s) => s.size <= capacity.get(s.room))
  const reserved = original
    .filter((s) => s.size > capacity.get(s.room))
    .map(({ room, start, end }) => ({ room, start, end }))
  counts.excludedOverCapacity += reserved.length
  for (const room of new Set(original.map((s) => s.room))) {
    const closures = [...reserved, { room, start: 0, end: 1440 }]
    const { assignments } = solve(rooms, sessions, closures)
    assert.deepEqual(verify(rooms, sessions, closures, assignments), [])

    // Independent feasibility check against the original occupied slots:
    // one room fails, so at most one lecture needs a destination per period.
    for (const s of sessions.filter((s) => s.room === room)) {
      counts.affected++
      counts.affectedSeats += s.size
      const free = rooms.filter(
        (r) => !original.some((o) => o.start === s.start && o.room === r.id),
      )
      const valid = free.filter((r) => r.capacity >= s.size)
      if (valid.length) {
        assert.ok(
          valid.some((r) => r.id === assignments[s.id]),
          'Missed feasible move ' + s.id,
        )
        counts.moved++
        counts.movedSeats += s.size
      } else {
        assert.equal(assignments[s.id], null)
        if (free.length) counts.heldTooSmall++
        else counts.heldNoVacancy++
      }
    }
    counts.verifiedScenarios++
  }
}
assert.equal(counts.affected + counts.excludedOverCapacity, counts.sourceLectures)
assert.equal(counts.verifiedScenarios, 30)
console.log(JSON.stringify(counts, null, 2))
