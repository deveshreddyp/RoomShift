/* RoomShift's fixed-time, one-day scheduling core. No network or storage. */
;(function () {
  'use strict'

  const overlaps = (a, b) => a.start < b.end && b.start < a.end
  const validLabel = (v) => typeof v === 'string' && v.trim().length > 0
  const labels = (v) => Array.isArray(v) && v.every(validLabel)
  const validCount = (v) => Number.isInteger(v) && v > 0 && v <= 1000000
  const validTime = (v) =>
    Number.isInteger(v.start) &&
    Number.isInteger(v.end) &&
    v.start >= 0 &&
    v.start < v.end &&
    v.end <= 1440

  function validate(rooms, sessions, outages) {
    if (![rooms, sessions, outages].every(Array.isArray))
      throw new TypeError('Expected room, session and outage lists.')
    if (rooms.length > 100 || sessions.length > 600 || outages.length > 600)
      throw new RangeError('Use at most 100 rooms, 600 sessions and 600 closures per day.')
    const catalog = new Map()
    for (const room of rooms) {
      if (
        !room ||
        !validLabel(room.id) ||
        catalog.has(room.id) ||
        !validCount(room.capacity) ||
        !labels(room.features) ||
        !validLabel(room.building)
      )
        throw new TypeError('Invalid or duplicate room. Check its capacity, building and features.')
      catalog.set(room.id, room)
    }
    for (const closure of outages) {
      if (!closure || !catalog.has(closure.room) || !validTime(closure))
        throw new TypeError('Unknown room or invalid time in a closure.')
    }
    const seen = new Map()
    for (const session of sessions) {
      if (
        !session ||
        !validLabel(session.id) ||
        seen.has(session.id) ||
        !validTime(session) ||
        !validCount(session.size) ||
        !labels(session.needs) ||
        [session.group, session.teacher].some((x) => x != null && !validLabel(x))
      )
        throw new TypeError('Invalid or duplicate session. Check times, groups, seats and needs.')
      const source = catalog.get(session.room)
      if (
        !source ||
        source.capacity < session.size ||
        session.needs.some((f) => !source.features.includes(f))
      )
        throw new TypeError('Invalid original room for ' + session.id + '.')
      for (const other of seen.values()) {
        if (
          overlaps(session, other) &&
          (session.room === other.room ||
            (session.group && session.group === other.group) ||
            (session.teacher && session.teacher === other.teacher))
        )
          throw new TypeError(
            'Original timetable conflict between ' + session.id + ' and ' + other.id + '.',
          )
      }
      seen.set(session.id, session)
    }
    return catalog
  }

  // Reconstruct the proposed timetable from the inputs only. Never trust the
  // search's candidate lists, occupancy state or objective totals.
  function verify(rooms, sessions, outages, assignments) {
    let catalog
    try {
      catalog = validate(rooms, sessions, outages)
    } catch (error) {
      return [error.message]
    }
    if (!assignments || typeof assignments !== 'object' || Array.isArray(assignments))
      return ['Assignments must be a session-to-room map.']
    const errors = []
    const ids = new Set(sessions.map((s) => s.id))
    for (const id of Object.keys(assignments)) {
      if (!ids.has(id)) errors.push('Unknown session ' + id + '.')
    }
    const placed = []
    for (const s of sessions) {
      if (!Object.prototype.hasOwnProperty.call(assignments, s.id)) {
        errors.push('Missing assignment for ' + s.id + '.')
        continue
      }
      const dest = assignments[s.id]
      const displaced = outages.some((o) => o.room === s.room && overlaps(s, o))
      if (!displaced && dest !== s.room) errors.push(s.id + ' must stay in its original room.')
      if (dest === null) continue
      const room = catalog.get(dest)
      if (!room) {
        errors.push('Unknown destination for ' + s.id + '.')
        continue
      }
      if (room.capacity < s.size) errors.push('Insufficient seats for ' + s.id + '.')
      if (!s.needs.every((f) => room.features.includes(f)))
        errors.push('Missing equipment or access for ' + s.id + '.')
      if (outages.some((o) => o.room === dest && overlaps(s, o)))
        errors.push(s.id + ' overlaps a closure.')
      for (const other of placed) {
        if (dest === assignments[other.id] && overlaps(s, other))
          errors.push('Room conflict between ' + other.id + ' and ' + s.id + '.')
      }
      placed.push(s)
    }
    return errors
  }

  // Each score represents [seats served, sessions served, -transfers, -unused seats].
  function better(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i]
    }
    return false
  }

  function solve(rooms, sessions, outages) {
    const catalog = validate(rooms, sessions, outages)
    const fixed = new Map(rooms.map((r) => [r.id, []]))
    const closures = new Map(rooms.map((r) => [r.id, []]))
    for (const o of outages) closures.get(o.room).push(o)
    const impacted = []
    for (const s of sessions) {
      if (closures.get(s.room).some((o) => overlaps(s, o))) impacted.push(s)
      else fixed.get(s.room).push(s)
    }
    const alternatives = Object.fromEntries(
      impacted.map((s) => [
        s.id,
        rooms.map((room) => {
          const reasons = []
          if (closures.get(room.id).some((o) => overlaps(s, o))) reasons.push('Closed')
          if (room.capacity < s.size)
            reasons.push(
              s.size - room.capacity + (s.size - room.capacity === 1 ? ' seat short' : ' seats short'),
            )
          for (const f of s.needs) {
            if (!room.features.includes(f))
              reasons.push('Missing ' + (f === 'stepfree' ? 'step-free access' : f))
          }
          const conflict = fixed.get(room.id).find((x) => overlaps(s, x))
          if (conflict) reasons.push('Booked for ' + (conflict.title || conflict.id))
          return { room: room.id, reasons }
        }),
      ]),
    )
    const rows = impacted
      .map((s) => ({
        session: s,
        choices: rooms
          .map((room, j) => ({
            j,
            room: room.id,
            transfer: Number(room.building !== catalog.get(s.room).building),
            spare: room.capacity - s.size,
          }))
          .filter(({ j }) => !alternatives[s.id][j].reasons.length)
          .sort((a, b) => a.transfer - b.transfer || a.spare - b.spare || a.j - b.j),
      }))
      .sort((a, b) => a.session.start - b.session.start || a.choices.length - b.choices.length)

    // Process in start order. The only effect of an earlier choice on the
    // remaining problem is when its room becomes usable again. Once released,
    // all earlier end times are equivalent. Cache exact best suffixes.
    // Rooms with identical cost and eligibility for every displaced course
    // are interchangeable whenever both are free. Try one representative.
    const groups = new Map()
    const groupOf = rooms.map((r, j) => {
      const eligible = impacted.map((s) => !alternatives[s.id][j].reasons.length)
      const signature = JSON.stringify([r.building, r.capacity, eligible])
      if (!groups.has(signature)) groups.set(signature, groups.size)
      return groups.get(signature)
    })
    const freeAt = rooms.map(() => 0)
    const memo = rows.map(() => new Map())
    const terminal = { score: [0, 0, 0, 0] }
    let explored = 0,
      visits = 0
    function visit(i) {
      if (++visits > 500000)
        throw new RangeError('Search limit reached. Plan a smaller set of closures.')
      if (i === rows.length) return terminal
      const { session: s, choices } = rows[i]
      const state = freeAt.map((t) => (t <= s.start ? 0 : t)).join(',')
      const known = memo[i].get(state)
      if (known) return known
      if (++explored > 80000)
        throw new RangeError('Search limit reached. Plan a smaller set of closures.')
      let best
      const tried = new Set()
      for (const { j, room, transfer, spare } of choices) {
        const previous = freeAt[j]
        if (previous > s.start || tried.has(groupOf[j])) continue
        tried.add(groupOf[j])
        freeAt[j] = s.end
        const next = visit(i + 1)
        freeAt[j] = previous
        const [seats, count, moves, space] = next.score
        const score = [seats + s.size, count + 1, moves - transfer, space - spare]
        if (!best || better(score, best.score)) best = { room, score, next }
      }
      // Holding even a feasible session can preserve more seats later.
      const held = visit(i + 1)
      if (!best || better(held.score, best.score)) best = { room: null, score: held.score, next: held }
      memo[i].set(state, best)
      return best
    }
    const result = visit(0)
    const assignments = Object.fromEntries(sessions.map((s) => [s.id, s.room]))
    let cursor = result
    for (const { session } of rows) {
      assignments[session.id] = cursor.room
      cursor = cursor.next
    }
    const errors = verify(rooms, sessions, outages, assignments)
    if (errors.length) throw new Error('Plan verification failed. ' + errors.join(' '))
    const [seats, rescued, moves] = result.score
    return {
      assignments,
      alternatives,
      verified: true,
      stats: {
        explored,
        affected: rows.length,
        rescued,
        seats,
        held: rows.length - rescued,
        buildingChanges: Math.abs(moves),
      },
    }
  }

  const api = Object.freeze({ solve, verify })
  if (typeof module === 'object' && module.exports) module.exports = api
  else globalThis.RoomPlanner = api
})()
