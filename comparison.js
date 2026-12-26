/* Use the same chronological baseline in the interface and the offline benchmark. */
;(function () {
  'use strict'
  const overlaps = (x, y) => x.start < y.end && y.start < x.end
  const closed = (outages, id, s) => outages.some((o) => o.room === id && overlaps(s, o))

  // Schedule in chronological order. Break ties by fewest static options, then
  // larger class. Pick the nearest feasible room (same building first, then
  // smallest spare capacity, then catalog order). Never undo an earlier choice.
  function greedy({ rooms, sessions, outages }) {
    const assignments = Object.create(null)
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

  if (typeof module === 'object' && module.exports) module.exports = greedy
  else globalThis.roomBaseline = greedy
})()
