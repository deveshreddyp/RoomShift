// Standalone offline comparison. Run "node test/benchmark.cjs" or add
// "--example" for a small, human-readable timetable and two closure reports.
// No real people, campus records, or language model outputs are used here.
'use strict'
const assert = require('node:assert/strict')
const { solve, verify } = require('../planner.js')

const SEED = 20261226
const TRIALS = 300
const overlaps = (x, y) => x.start < y.end && y.start < x.end
const closed = (outages, id, s) => outages.some((o) => o.room === id && overlaps(s, o))

function generator(seed) {
  // Fixed 32-bit linear congruential generator. No trial is retried or removed.
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const int = (upper) => Math.floor(random() * upper)
  return function scenario() {
    const rooms = Array.from({ length: 6 + int(5) }, (_, i) => {
      const building = 'ABC'[i % 3]
      const features = ['projector', 'stepfree', 'computers'].filter(
        (_, j) => random() < [0.85, 0.7, 0.4][j],
      )
      return { id: building + (101 + i), building, capacity: [24, 30, 36, 48, 60][int(5)], features }
    })
    // Sample one to four distinct closed rooms, each with a class at 09:00.
    // Subsequent sessions and fixed bookings are sampled on the same grid.
    const pool = [...rooms]
    const outages = Array.from({ length: 1 + int(4) }, () => ({
      room: pool.splice(int(pool.length), 1)[0].id,
      start: 540,
      end: 600 + 60 * int(4),
    }))
    const sessions = []
    for (const room of rooms) {
      for (let start = 540; start < 780; ) {
        const required = start === 540 && outages.some((o) => o.room === room.id)
        if (!required && random() >= 0.55) {
          start += 60
          continue
        }
        const end = Math.min(780, start + (random() < 0.25 ? 120 : 60))
        const id = 'S' + (sessions.length + 1)
        sessions.push({
          id,
          room: room.id,
          start,
          end,
          title: 'Course ' + id,
          size: Math.ceil(room.capacity * (0.45 + 0.55 * random())),
          needs: room.features.filter(
            (_, i) => random() < (room.features[i] === 'projector' ? 0.8 : 0.5),
          ),
        })
        start = end
      }
    }
    return { rooms, sessions, outages }
  }
}

// Schedule in chronological order. Break ties by fewest static options, then
// larger class. Pick the nearest feasible room (same building first, then
// smallest spare capacity, then catalog order). Never undo an earlier choice.
function greedy({ rooms, sessions, outages }) {
  const assignments = {}
  const busy = new Map(rooms.map((r) => [r.id, []]))
  const disrupted = []
  for (const s of sessions) {
    if (closed(outages, s.room, s)) disrupted.push(s)
    else {
      assignments[s.id] = s.room
      busy.get(s.room).push(s)
    }
  }
  const occupied = (id, s) => busy.get(id).some((t) => overlaps(s, t))
  const jobs = disrupted.map((s) => {
    const building = rooms.find((r) => r.id === s.room).building
    const choices = rooms
      .filter(
        (r) =>
          r.capacity >= s.size &&
          s.needs.every((f) => r.features.includes(f)) &&
          !closed(outages, r.id, s) &&
          !occupied(r.id, s),
      )
      .sort(
        (a, b) =>
          Number(a.building !== building) - Number(b.building !== building) || a.capacity - b.capacity,
      )
    return { s, choices }
  })
  jobs.sort(
    (a, b) => a.s.start - b.s.start || a.choices.length - b.choices.length || b.s.size - a.s.size,
  )
  for (const { s, choices } of jobs) {
    const dest = choices.find((room) => !occupied(room.id, s))
    assignments[s.id] = dest?.id ?? null
    if (dest) busy.get(dest.id).push(s)
  }
  return assignments
}

function metrics({ rooms, sessions, outages }, assignments) {
  assert.deepEqual(verify(rooms, sessions, outages, assignments), [])
  const affected = sessions.filter((s) => closed(outages, s.room, s))
  const served = affected.filter((s) => assignments[s.id] !== null)
  return {
    affected: affected.length,
    affectedSeats: affected.reduce((n, s) => n + s.size, 0),
    rescued: served.length,
    held: affected.length - served.length,
    seats: served.reduce((n, s) => n + s.size, 0),
  }
}

function compare(data) {
  const { rooms, sessions, outages } = data
  const baseline = metrics(data, greedy(data))
  const solution = solve(rooms, sessions, outages)
  const planner = metrics(data, solution.assignments)
  for (const field of ['affected', 'rescued', 'held', 'seats'])
    assert.equal(solution.stats[field], planner[field])
  assert.ok(
    planner.seats > baseline.seats ||
      (planner.seats === baseline.seats && planner.rescued >= baseline.rescued),
  )
  return { baseline, planner }
}

function example() {
  const data = {
    name: 'Lab priority example',
    date: '2026-12-26',
    rooms: [
      { id: 'A101', building: 'A', capacity: 48, features: ['projector'] },
      { id: 'A102', building: 'A', capacity: 32, features: ['computers'] },
      { id: 'A103', building: 'A', capacity: 36, features: ['projector', 'computers'] },
      { id: 'B201', building: 'B', capacity: 48, features: ['projector'] },
    ],
    sessions: [
      {
        id: 'c1',
        title: 'Economics',
        group: 'BA 2',
        room: 'A101',
        start: 540,
        end: 660,
        size: 34,
        needs: ['projector'],
      },
      {
        id: 'c2',
        title: 'Python Lab',
        group: 'CS 4',
        room: 'A102',
        start: 600,
        end: 660,
        size: 30,
        needs: ['computers'],
      },
    ],
    outages: [
      { room: 'A101', start: 540, end: 660 },
      { room: 'A102', start: 600, end: 660 },
    ],
  }
  const { baseline, planner } = compare(data)
  assert.equal(baseline.seats, 34)
  assert.equal(planner.seats, 64)
  return data
}

function benchmark() {
  const next = generator(SEED)
  const total = { seed: SEED, trials: TRIALS, baseline: {}, planner: {}, moreSeats: 0, equalSeats: 0 }
  for (let i = 0; i < TRIALS; i++) {
    const result = compare(next())
    for (const method of ['baseline', 'planner']) {
      for (const [key, n] of Object.entries(result[method])) {
        total[method][key] = (total[method][key] ?? 0) + n
      }
    }
    if (result.planner.seats > result.baseline.seats) total.moreSeats++
    else total.equalSeats++
  }
  return total
}
console.log(JSON.stringify(process.argv.includes('--example') ? example() : benchmark(), null, 2))
