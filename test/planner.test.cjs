'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { solve, verify } = require('../planner.js')
const room = (id, capacity = 50, features = []) => ({ id, building: id[0], capacity, features })
const block = (room, start = 480, end = 1080) => ({ room, start, end })
const session = (id, room, size, start = 540, end = 600, needs = []) => ({
  id,
  room,
  size,
  start,
  end,
  needs,
})

test('moves a flexible class across buildings to save the only lab for a later class', () => {
  const rooms = [room('A1'), room('A2', 40, ['computers']), room('A3', 40, ['computers']), room('B1')]
  const sessions = [session('lecture', 'A1', 35), session('lab', 'A2', 40, 550, 620, ['computers'])]
  const outages = [block('A1'), block('A2')]
  const original = JSON.stringify([rooms, sessions, outages])
  const p = solve(rooms, sessions, outages)
  assert.deepEqual(p.assignments, { lecture: 'B1', lab: 'A3' })
  assert.equal(p.verified, true)
  assert.equal(p.stats.seats, 75)
  assert.equal(p.stats.rescued, 2)
  assert.equal(p.stats.buildingChanges, 1)
  assert.ok(p.stats.explored > 0)
  assert.deepEqual(verify(rooms, sessions, outages, p.assignments), [])
  assert.deepEqual(
    p.alternatives.lecture.filter((a) => !a.reasons.length).map((a) => a.room),
    ['A3', 'B1'],
  )
  assert.equal(original, JSON.stringify([rooms, sessions, outages]))
})

test('half-open boundaries permit consecutive sessions, fixed bookings and overlapping closures', () => {
  const rooms = [room('A'), room('B')]
  const sessions = [
    session('early', 'B', 9, 500, 540),
    session('one', 'A', 21),
    session('two', 'A', 23, 600, 620),
    session('three', 'A', 44, 620, 630),
  ]
  const p = solve(rooms, sessions, [block('A', 540, 615), block('A', 580, 620), block('B', 620, 640)])
  assert.deepEqual(p.assignments, { early: 'B', one: 'B', two: 'B', three: 'A' })
  assert.equal(p.stats.affected, 2)
  assert.equal(p.stats.seats, 44)
  assert.deepEqual(Object.keys(p.alternatives), ['one', 'two'])
})

test('all blocked alternatives produce an explicit hold and reasons', () => {
  const rooms = [
    room('A1', 50, ['stepfree']),
    room('A2', 39, ['stepfree']),
    room('A3'),
    room('A4', 50, ['stepfree']),
  ]
  const sessions = [session('talk', 'A1', 40, 540, 600, ['stepfree']), session('fixed', 'A4', 6)]
  const p = solve(rooms, sessions, [block('A1')])
  assert.deepEqual(p.assignments, { talk: null, fixed: 'A4' })
  assert.equal(p.stats.held, 1)
  assert.equal(p.stats.seats, 0)
  assert.equal(p.stats.rescued, 0)
  assert.deepEqual(
    p.alternatives.talk.map((a) => a.reasons.length),
    [1, 1, 1, 1],
  )
  assert.match(p.alternatives.talk[2].reasons[0], /step-free/)
  assert.match(p.alternatives.talk[3].reasons[0], /fixed/)
})

test('seats first, then sessions, then building proximity, then waste', () => {
  const spaces = [room('A1'), room('A2'), room('A3')]
  const classes = [
    session('long', 'A1', 45, 540, 660),
    session('x', 'A2', 25),
    session('y', 'A2', 20, 600, 660),
  ]
  const closures = [block('A1'), block('A2')]
  assert.deepEqual(solve(spaces, classes, closures).assignments, { long: null, x: 'A3', y: 'A3' })
  classes[0].size++
  assert.deepEqual(solve(spaces, classes, closures).assignments, { long: 'A3', x: null, y: null })
  classes[0].size = 20
  const choices = [room('A1'), room('A2', 45), room('B1', 20), room('A3', 25)]
  assert.equal(solve(choices, [classes[0]], [block('A1')]).assignments.long, 'A3')
})

test('no outage preserves the original timetable and treats prototype-like identifiers as data', () => {
  const p = solve([room('A1')], [session('__proto__', 'A1', 9)], [])
  assert.equal(p.assignments.__proto__, 'A1')
  assert.equal(p.stats.affected, 0)
  assert.equal(p.stats.held, 0)
  assert.equal(p.stats.explored, 0)
})

test('the verifier independently rejects every kind of unsafe proposal', () => {
  const spaces = [
    room('A1', 50, ['stepfree']),
    room('A2', 50, ['stepfree']),
    room('B1', 20),
    room('B2', 50, ['stepfree']),
  ]
  const classes = [session('a', 'A1', 30, 550, 600, ['stepfree']), session('b', 'A2', 35)]
  const check = (proposal) => verify(spaces, classes, [block('A1')], proposal).join(' ')
  assert.match(check({ a: 'A2', b: 'A2' }), /conflict/)
  assert.match(check({ a: 'A1', b: 'A2' }), /closure/)
  assert.match(check({ a: 'B1', b: 'A2' }), /Insufficient seats.*Missing equipment/)
  assert.match(check({ a: 'B2', b: null }), /original/)
  assert.match(check({ a: 'B2', b: 'B1' }), /original/)
  assert.match(check({ a: 'B2' }), /Missing assignment/)
  assert.match(check({ a: 'bad', b: 'A2' }), /Unknown destination/)
  assert.match(check({ a: 'B2', b: 'A2', c: null }), /Unknown session/)
  assert.equal(check({ a: 'B2', b: 'A2' }), '')
})

test('rejects invalid inputs before planning or verifying', () => {
  const x = session('a', 'A1', 30)
  const y = session('b', 'B1', 10)
  const spaces = [room('A1'), room('B1')]
  const badInputs = [
    [spaces, [x, x], []],
    [[room('A1'), room('A1')], [x], []],
    [spaces, [x], [block('X')]],
    [spaces, [x], [block('A1', 600, 540)]],
    [spaces, [{ ...x, size: NaN }], []],
    [spaces, [{ ...x, size: 0 }], []],
    [spaces, [{ ...x, room: 'no' }], []],
    [spaces, [{ ...x, start: 540.5 }], []],
    [spaces, [{ ...x, end: 1500 }], []],
    [spaces, [{ ...x, needs: ['stepfree'] }], []],
    [spaces, [x, { ...y, room: 'A1' }], []],
    [
      spaces,
      [
        { ...x, group: 'G' },
        { ...y, group: 'G' },
      ],
      [],
    ],
    [
      spaces,
      [
        { ...x, teacher: 'P' },
        { ...y, teacher: 'P' },
      ],
      [],
    ],
  ]
  for (const input of badInputs) {
    assert.throws(() => solve(...input), TypeError)
    assert.ok(verify(...input, {}).length)
  }
  assert.throws(
    () =>
      solve(
        Array.from({ length: 101 }, (_, i) => room('A' + i)),
        [],
        [],
      ),
    RangeError,
  )
})

// Independent oracle. Enumerate each affected class's room or hold options
// without using production eligibility, occupancy or comparison functions.
function exhaustive(rooms, classes, closures) {
  const clash = (a, b) => Math.min(a.end, b.end) > Math.max(a.start, b.start)
  const closed = (s, id) => closures.some((o) => o.room === id && clash(s, o))
  const byId = (id) => rooms.find((r) => r.id === id)
  const better = (a, b) => {
    const first = a.findIndex((v, k) => v !== b[k])
    return first !== -1 && a[first] > b[first]
  }
  function score(assignment) {
    const totals = [0, 0, 0, 0]
    for (const s of classes) {
      if (!closed(s, s.room) || assignment[s.id] === null) continue
      const dest = byId(assignment[s.id])
      totals[0] += s.size
      totals[1]++
      totals[2] -= Number(dest.building !== byId(s.room).building)
      totals[3] -= dest.capacity - s.size
    }
    return totals
  }
  let optimum = [-1, -1, -Infinity, -Infinity]
  const partial = {}
  function enumerate(i) {
    if (i === classes.length) {
      const candidate = score(partial)
      if (better(candidate, optimum)) optimum = candidate
      return
    }
    const current = classes[i]
    const options = closed(current, current.room) ? [null, ...rooms] : [byId(current.room)]
    for (const dest of options) {
      if (
        dest &&
        (closed(current, dest.id) ||
          current.size > dest.capacity ||
          current.needs.some((f) => !dest.features.includes(f)) ||
          classes.slice(0, i).some((s) => partial[s.id] === dest.id && clash(current, s)))
      )
        continue
      partial[current.id] = dest ? dest.id : null
      enumerate(i + 1)
    }
  }
  enumerate(0)
  return { optimum, score }
}

test('matches exhaustive search on 200 seeded small timetables', () => {
  let seed = 7311
  const roll = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
  for (let t = 0; t < 200; t++) {
    const rooms = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((id) =>
      room(id, 10 + roll(50), roll(2) ? ['projector'] : []),
    )
    const classes = rooms.slice(0, 5).map((r, i) => {
      const start = 480 + roll(5) * 30
      return session(
        's' + i,
        r.id,
        1 + roll(r.capacity),
        start,
        start + 30 + roll(3) * 30,
        roll(2) ? r.features : [],
      )
    })
    const closures = rooms
      .filter(() => roll(3) !== 0)
      .map((r) => block(r.id, 480 + roll(3) * 30, 570 + roll(4) * 30))
    const expected = exhaustive(rooms, classes, closures)
    const plan = solve(rooms, classes, closures)
    assert.deepEqual(expected.score(plan.assignments), expected.optimum, 'Case ' + t)
    assert.deepEqual(verify(rooms, classes, closures, plan.assignments), [])
  }
})

test('search skips symmetric choices and declines excessive work without returning a partial plan', () => {
  const rooms = Array.from({ length: 23 }, (_, i) => room('A' + i))
  const classes = rooms.slice(0, 10).map((r, i) => session('s' + i, r.id, 22, 540, 600 + i))
  const closures = classes.map((s) => block(s.room))
  const plan = solve(rooms, classes, closures)
  assert.equal(plan.stats.rescued, 10)
  assert.equal(plan.stats.seats, 220)
  const distinct = rooms.map((r, i) => ({ ...r, capacity: 50 + i }))
  assert.throws(() => solve(distinct, classes, closures), /Search limit reached/)
})
