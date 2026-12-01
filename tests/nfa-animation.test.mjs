import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './load-ts.mjs'

const { nfaSetFrames } = loadTs('nfa-animation.ts')

const st = (id, accepting = false) => ({ id, accepting })
const ed = (id, source, target, ...symbols) => ({ id, source, target, symbols })
const ids = frame => frame.states.map(member => member.id).sort()

// Sipser's "third symbol from the end is 1"-style NFA, smaller: strings over {0,1} ending in 01.
const ends01 = {
  states: [st('A'), st('B'), st('C', true)],
  edges: [ed('loop', 'A', 'A', '0', '1'), ed('ab', 'A', 'B', '0'), ed('bc', 'B', 'C', '1')],
}

test('each frame is the whole set of current states', () => {
  const run = nfaSetFrames(ends01.states, ends01.edges, 'A', '001')
  assert.deepEqual(run.frames.map(ids), [['A'], ['A', 'B'], ['A', 'B'], ['A', 'C']])
  assert.equal(run.accepted, true)
  assert.deepEqual(run.path, { stateIds: ['A', 'A', 'B', 'C'], edgeIds: ['loop', 'ab', 'bc'] })
})

test('a branch with no arrow for the character is reported dead', () => {
  const run = nfaSetFrames(ends01.states, ends01.edges, 'A', '00')
  // Reading the second 0, B has no 0-arrow: that copy dies (A makes a fresh B, so B stays in the set).
  assert.deepEqual(run.frames[2].dead, [])
  const run2 = nfaSetFrames(ends01.states, ends01.edges, 'A', '011')
  assert.deepEqual(run2.frames[3].dead, ['C'])
  assert.equal(run2.accepted, false)
  assert.equal(run2.path, null)
})

test('ε-closure members are marked eps, and the path walks through ε-arrows', () => {
  const states = [st('S'), st('P'), st('Q', true)]
  const edges = [ed('se', 'S', 'P', 'ε'), ed('pq', 'P', 'Q', 'a'), ed('qs', 'Q', 'S', 'ε')]
  const run = nfaSetFrames(states, edges, 'S', 'a')
  assert.deepEqual(run.frames[0].states, [{ id: 'S', via: 'start' }, { id: 'P', via: 'eps' }])
  assert.deepEqual(run.frames[1].states, [{ id: 'Q', via: 'read' }, { id: 'S', via: 'eps' }, { id: 'P', via: 'eps' }])
  assert.deepEqual(run.path, { stateIds: ['S', 'P', 'Q'], edgeIds: ['se', 'pq'] })
})

test('an empty set stops the run early, and ε-cycles terminate', () => {
  const states = [st('X'), st('Y')]
  const edges = [ed('xy', 'X', 'Y', 'ε'), ed('yx', 'Y', 'X', 'ε')]
  const run = nfaSetFrames(states, edges, 'X', 'aaa')
  assert.equal(run.frames.length, 2)
  assert.deepEqual(run.frames[1].states, [])
  assert.deepEqual(run.frames[1].dead.sort(), ['X', 'Y'])
  assert.equal(run.accepted, false)
})

test('the empty string is decided by the start set', () => {
  const run = nfaSetFrames([st('A', true)], [], 'A', '')
  assert.equal(run.frames.length, 1)
  assert.equal(run.accepted, true)
  assert.deepEqual(run.path, { stateIds: ['A'], edgeIds: [] })
})
