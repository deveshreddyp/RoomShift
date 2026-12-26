/* Fictional Saturday morning, all times in minutes after midnight IST. */
;(function () {
  const rooms = [
    ['A101', 64, 'stepfree projector'],
    ['A102', 48, 'projector'],
    ['B201', 50, 'stepfree projector'],
    ['B202', 34, 'stepfree projector computers'],
    ['C301', 56, 'stepfree projector'],
    ['C302', 32, 'projector computers'],
  ].map(([id, capacity, features]) => ({ id, capacity, building: id[0], features: features.split(' ') }))
  const sessions = [
    ['A101', 9, 'Calculus', 40, 'projector', 'ME 2'],
    ['A101', 10, 'Data Systems', 44, 'stepfree projector', 'CS 4'],
    ['A101', 11, 'Product Design', 32, 'projector', 'DS 2'],
    ['A101', 13, 'Robotics', 52, 'stepfree projector', 'EC 6'],
    ['A102', 9, 'Economics', 38, 'projector', 'BA 2'],
    ['A102', 12, 'Studio Crit', 24, 'projector', 'DS 4', 2],
    ['B201', 9, 'Algorithms', 40, 'stepfree projector', 'CS 4'],
    ['B201', 11, 'Linear Algebra', 46, 'stepfree projector', 'MA 2'],
    ['B201', 12, 'Urban Studies', 35, 'projector', 'AR 4'],
    ['B202', 10, 'Python Lab', 28, 'computers', 'CS 2', 2],
    ['B202', 13, 'AI Lab', 30, 'computers stepfree', 'DS 6'],
    ['C301', 9, 'Ethics', 46, 'projector', 'HS 2'],
    ['C301', 12, 'Materials', 48, 'projector', 'ME 2'],
    ['C302', 9, 'CAD Lab', 30, 'computers', 'AR 6'],
    ['C302', 11, 'Prototyping', 30, 'computers', 'DS 4'],
    ['C302', 13, 'Graphics', 24, 'computers', 'CS 6'],
  ].map(([room, h, title, size, need, group, duration = 1], i) => ({
    id: 'c' + (i + 1),
    title,
    room,
    size,
    needs: need.split(' '),
    group,
    start: h * 60,
    end: (h + duration) * 60,
  }))
  const sample = { name: 'North Campus', date: '2026-12-26', rooms, sessions }
  if (typeof module === 'object' && module.exports) module.exports = sample
  else globalThis.campusSample = sample
})()

// Explicit stress case from node test/benchmark.cjs --example
if (typeof window !== 'undefined')
  window.labExample = {
    name: 'Lab priority example',
    date: '2026-12-26',
    rooms: [
      {
        id: 'A101',
        building: 'A',
        capacity: 48,
        features: ['projector'],
      },
      {
        id: 'A102',
        building: 'A',
        capacity: 32,
        features: ['computers'],
      },
      {
        id: 'A103',
        building: 'A',
        capacity: 36,
        features: ['projector', 'computers'],
      },
      {
        id: 'B201',
        building: 'B',
        capacity: 48,
        features: ['projector'],
      },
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
      {
        room: 'A101',
        start: 540,
        end: 660,
      },
      {
        room: 'A102',
        start: 600,
        end: 660,
      },
    ],
  }
