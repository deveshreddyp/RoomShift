'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const greedy = require('../comparison')
const { solve, verify } = require('../planner')
const rooms = [
  { id: 'A1', capacity: 50, building: 'A', features: [] },
  { id: 'A2', capacity: 50, building: 'A', features: ['computers'] },
  { id: 'A3', capacity: 50, building: 'A', features: ['computers'] },
  { id: 'B1', capacity: 50, building: 'B', features: [] },
]
const sessions = [
  { id: '__proto__', room: 'A1', start: 540, end: 660, size: 34, needs: [] },
  { id: 'lab', room: 'A2', start: 600, end: 660, size: 30, needs: ['computers'] },
]
const outages = ['A1','A2'].map(room => ({room, start: 540, end: 660}))
test('the chronological baseline is independent and never changes the joint plan', () => {
  const result = solve(rooms, sessions, outages)
  const copy = structuredClone(result)
  const baseline = greedy({rooms, sessions, outages})
  assert.deepEqual(verify(rooms, sessions, outages, baseline), [])
  assert.equal(baseline.__proto__, 'A3')
  assert.equal(baseline.lab, null)
  assert.equal(result.assignments.__proto__, 'B1')
  assert.equal(result.assignments.lab, 'A3')
  assert.deepEqual(result, copy)
})
test('removing one closure keeps the lab in its original room and eliminates the gap', () => {
  const active = outages.slice(0,1)
  const baseline = greedy({rooms, sessions, outages: active})
  const result = solve(rooms, sessions, active)
  assert.deepEqual(verify(rooms, sessions, active, baseline), [])
  assert.equal(baseline.lab, 'A2')
  assert.deepEqual({...baseline}, result.assignments)
})
