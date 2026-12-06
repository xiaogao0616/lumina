import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './load-ts.mjs'

const { extractJson, specToResult, readAiSettings, userPrompt } = loadTs('ai-automaton.ts')
const { simulateAutomaton } = loadTs('automata-simulator.ts')

const endsInAb = {
  type: 'dfa', title: 'Ends in ab', alphabet: ['a', 'b'],
  states: [{ name: 'q0', start: true }, { name: 'q1' }, { name: 'q2', accept: true }],
  transitions: [
    { from: 'q0', to: 'q1', symbols: ['a'] }, { from: 'q0', to: 'q0', symbols: ['b'] },
    { from: 'q1', to: 'q1', symbols: ['a'] }, { from: 'q1', to: 'q2', symbols: ['b'] },
    { from: 'q2', to: 'q1', symbols: ['a'] }, { from: 'q2', to: 'q0', symbols: ['b'] },
  ],
}

test('extracts JSON from fenced or chatty replies', () => {
  assert.deepEqual(extractJson('Sure!\n```json\n{"type":"dfa"}\n```'), { type: 'dfa' })
  assert.deepEqual(extractJson('Here: {"a": {"b": 1}} done'), { a: { b: 1 } })
  assert.throws(() => extractJson('no json here'))
})

test('a DFA spec becomes a working graph laid out from the start state', () => {
  const result = specToResult(endsInAb, 'auto')
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'dfa')
  assert.deepEqual(result.graph.symbols, ['a', 'b'])
  assert.equal(result.graph.states[0].position.x < result.graph.states[2].position.x, true)
  const states = result.graph.states.map(s => ({ id: s.id, label: s.label, start: s.kind === 'start', accepting: s.kind === 'accept' }))
  const run = input => simulateAutomaton(states, result.graph.transitions, input).status
  assert.equal(run('abab'), 'accepted')
  assert.equal(run('aba'), 'rejected')
})

test('edges between the same states merge; start can also accept', () => {
  const result = specToResult({ type: 'nfa', states: [{ name: 'p', start: true, accept: true }],
    transitions: [{ from: 'p', to: 'p', symbols: ['a'] }, { from: 'p', to: 'p', symbols: ['eps', 'b'] }] }, 'auto')
  assert.equal(result.ok, true)
  assert.equal(result.graph.transitions.length, 1)
  assert.deepEqual(result.graph.transitions[0].symbols, ['a', 'ε', 'b'])
  assert.equal(result.graph.states[0].accepting, true)
})

test('rejects what the editor cannot load', () => {
  assert.equal(specToResult({ ...endsInAb, states: endsInAb.states.map(s => ({ ...s, start: false })) }, 'auto').ok, false)
  assert.equal(specToResult({ ...endsInAb, transitions: [...endsInAb.transitions, { from: 'q0', to: 'q2', symbols: ['a'] }] }, 'auto').ok, false)
  assert.equal(specToResult({ ...endsInAb, transitions: [{ from: 'q0', to: 'zz', symbols: ['a'] }] }, 'auto').ok, false)
  assert.equal(specToResult({ ...endsInAb, transitions: [{ from: 'q0', to: 'q1', symbols: ['ab'] }] }, 'auto').ok, false)
  assert.equal(specToResult({ ...endsInAb, transitions: [{ from: 'q0', to: 'q1', symbols: ['ε'] }] }, 'auto').ok, false)
  assert.deepEqual(specToResult({ error: '看不清图片' }, 'auto'), { ok: false, message: '看不清图片' })
})

test('PDA rules are normalized to the canonical form', () => {
  const result = specToResult({ type: 'pda', states: [{ name: 's', start: true }, { name: 'f', accept: true }],
    transitions: [{ from: 's', to: 's', symbols: ['a, e -> A'] }, { from: 's', to: 'f', symbols: ['ε,ε→ε'] }] }, 'pda')
  assert.equal(result.ok, true)
  assert.deepEqual(result.graph.transitions[0].symbols, ['a,ε→A'])
  assert.deepEqual(result.graph.symbols, ['a'])
  assert.equal(specToResult({ type: 'pda', states: [{ name: 's', start: true }], transitions: [{ from: 's', to: 's', symbols: ['nonsense'] }] }, 'pda').ok, false)
})

test('a CFG spec is checked by the grammar parser', () => {
  assert.deepEqual(specToResult({ type: 'cfg', title: 'aⁿbⁿ', grammar: 'S → aSb | ε' }, 'auto'), { ok: true, mode: 'cfg', grammar: 'S → aSb | ε', title: 'aⁿbⁿ', explanation: '', examples: { accept: [], reject: [] } })
  assert.equal(specToResult({ type: 'cfg', grammar: 'oops' }, 'auto').ok, false)
})

test('settings fall back to defaults and prompts mention the target', () => {
  assert.equal(readAiSettings(null).provider, 'gemini')
  assert.equal(readAiSettings('{"provider":"anthropic"}').model, 'claude-sonnet-5-5')
  assert.equal(readAiSettings('{"provider":"openai","apiKey":" k "}').apiKey, 'k')
  assert.equal(readAiSettings('{bad').apiKey, '')
  assert.match(userPrompt('pda', 'aⁿbⁿ', false), /PDA/)
  assert.match(userPrompt('auto', '', true), /photo/)
})

test('a Turing machine reply: rules in several spellings, blank as _, input alphabet kept apart from markers', () => {
  const result = specToResult({
    type: 'tm', title: 'aⁿbⁿ',
    alphabet: ['a', 'b'],
    states: [{ name: 'q0', start: true }, { name: 'q1' }, { name: 'q2' }, { name: 'q3' }, { name: 'qa', accept: true }],
    transitions: [
      { from: 'q0', to: 'q1', symbols: ['a -> x, R'] }, { from: 'q0', to: 'q3', symbols: ['y→R'] }, { from: 'q0', to: 'qa', symbols: ['_→_,R'] },
      { from: 'q1', to: 'q1', symbols: ['a→a,R', 'y/y,R'] }, { from: 'q1', to: 'q2', symbols: ['b,y,l'] },
      { from: 'q2', to: 'q2', symbols: ['a→L', 'y→L'] }, { from: 'q2', to: 'q0', symbols: ['x→R'] },
      { from: 'q3', to: 'q3', symbols: ['y→R'] }, { from: 'q3', to: 'qa', symbols: ['B→R'] },
    ],
  }, 'tm')
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'tm')
  assert.deepEqual(result.graph.symbols, ['a', 'b'])
  assert.deepEqual(result.graph.transitions.find(edge => edge.source === 's1' && edge.target === 's2').symbols, ['b→y,L'])
  assert.deepEqual(result.graph.transitions.find(edge => edge.target === 's4' && edge.source === 's0').symbols, ['⊔→⊔,R'])
  const { runTmGraph } = loadTs('turing.ts')
  for (const word of ['', 'ab', 'aabb']) assert.equal(runTmGraph(result.graph, word).status, 'accepted', word)
  for (const word of ['a', 'abb', 'ba']) assert.equal(runTmGraph(result.graph, word).status, 'rejected', word)
})

test('a Turing machine reply with two rules for one read symbol is refused', () => {
  const result = specToResult({ type: 'tm', alphabet: ['a'], states: [{ name: 'p', start: true }, { name: 'q', accept: true }],
    transitions: [{ from: 'p', to: 'q', symbols: ['a→a,R'] }, { from: 'p', to: 'p', symbols: ['a→b,L'] }] }, 'auto')
  assert.equal(result.ok, false)
  assert.match(result.message, /two rules/)
  assert.equal(specToResult({ type: 'tm', states: [{ name: 'p', start: true }], transitions: [{ from: 'p', to: 'p', symbols: ['a→b,S'] }] }, 'tm').ok, false)
})

test('a busy AI service is retried, and other errors are not', async () => {
  const { withRetry, failureHint } = loadTs('ai-automaton.ts')
  const answers = [503, 503, 200]
  let calls = 0
  const response = await withRetry(async () => ({ status: answers[calls++] }), undefined, [0, 0, 0])
  assert.equal(response.status, 200)
  assert.equal(calls, 3)
  calls = 0
  const bad = await withRetry(async () => { calls++; return { status: 401 } }, undefined, [0, 0, 0])
  assert.equal(bad.status, 401)
  assert.equal(calls, 1)
  assert.match(failureHint(503), /not your key/)
  assert.equal(failureHint(400), '')
  assert.match(failureHint(400, 'API key not valid. Please pass a valid API key.'), /API key/)
  assert.match(failureHint(404), /model name/)
})

test('small JSON slips from a model are repaired, and strings are left alone', () => {
  const { extractJson, repairPrompt } = loadTs('ai-automaton.ts')
  assert.deepEqual(extractJson('{"a":[1,2,],"b":"x , ]"}'), { a: [1, 2], b: 'x , ]' })
  assert.deepEqual(extractJson('{"a":[{"x":1}\n{"y":2}],"s":"  "}'), { a: [{ x: 1 }, { y: 2 }], s: '  ' })
  assert.deepEqual(extractJson('{"rules":["0 → x, R" "1 → 1, L"]} // done'), { rules: ['0 → x, R', '1 → 1, L'] })
  assert.deepEqual(extractJson('```json\n{"a":1 // note\n,"b":"q\nr"}\n```'), { a: 1, b: 'q\nr' })
  assert.throws(() => extractJson('{"a": [1, 2'))
  assert.match(repairPrompt('Build it', '{bad', 'Unexpected token'), /could not be used: Unexpected token/)
})

test('a generated machine over the state limit is rejected with a message the model can act on', () => {
  const { AI_MAX_STATES, systemPrompt } = loadTs('ai-automaton.ts')
  assert.match(systemPrompt(), new RegExp(`at most ${AI_MAX_STATES} states`))
  const states = (n) => Array.from({ length: n }, (_, i) => ({ name: `q${i}`, start: i === 0, accept: i === n - 1 }))
  const spec = (n) => ({ type: 'tm', title: 'Big', alphabet: ['0'], states: states(n), transitions: [{ from: 'q0', to: `q${n - 1}`, symbols: ['0→0,R'] }] })
  assert.equal(specToResult(spec(AI_MAX_STATES), 'tm').ok, true)
  const tooBig = specToResult(spec(AI_MAX_STATES + 1), 'tm')
  assert.equal(tooBig.ok, false)
  assert.match(tooBig.message, new RegExp(`${AI_MAX_STATES + 1} states; the limit is ${AI_MAX_STATES}`))
})

test('checkExamples catches a generated TM that misses a rule', () => {
  const { specToResult: toResult, checkExamples: check } = loadTs('ai-automaton.ts')
  // aⁿbᵐ with n < m: cross off an a and a b per round. The broken version forgets q0 reading Y
  // (all a's used up), so every string with an a is rejected.
  const rules = [
    { from: 'q0', to: 'q1', symbols: ['a→X,R'] }, { from: 'q0', to: 'q3', symbols: ['b→Y,R'] },
    { from: 'q1', to: 'q1', symbols: ['a→a,R', 'Y→Y,R'] }, { from: 'q1', to: 'q2', symbols: ['b→Y,L'] },
    { from: 'q2', to: 'q2', symbols: ['a→a,L', 'Y→Y,L'] }, { from: 'q2', to: 'q0', symbols: ['X→X,R'] },
    { from: 'q3', to: 'q3', symbols: ['Y→Y,R'] }, { from: 'q3', to: 'q4', symbols: ['b→b,R', '_→_,R'] },
    { from: 'q4', to: 'q4', symbols: ['b→b,R'] }, { from: 'q4', to: 'acc', symbols: ['_→_,R'] },
  ]
  const spec = fixed => ({
    type: 'tm', title: 'a^n b^m (n < m)', alphabet: ['a', 'b'],
    states: ['q0', 'q1', 'q2', 'q3', 'q4'].map(name => ({ name, start: name === 'q0' })).concat([{ name: 'acc', accept: true }]),
    // The fix: once the a's are used up, q0 skips the Y's and needs one more b.
    transitions: fixed ? [...rules, { from: 'q0', to: 'q0', symbols: ['Y→Y,R'] }] : rules,
    examples: { accept: ['b', 'abb', 'aaabbbb'], reject: ['', 'a', 'ab', 'aabb', 'ba'] },
  })
  const broken = toResult(spec(false), 'tm')
  assert.ok(broken.ok)
  const mistakes = check(broken)
  assert.ok(mistakes.some(line => line.startsWith('"aaabbbb" should be accepted')), mistakes.join('\n'))
  assert.ok(mistakes.some(line => line.startsWith('"abb" should be accepted')))
  const fixed = toResult(spec(true), 'tm')
  assert.ok(fixed.ok)
  assert.deepEqual(check(fixed), [])
})

test('checkExamples works for DFAs and grammars, and skips strings outside the alphabet', () => {
  const { specToResult: toResult, checkExamples: check } = loadTs('ai-automaton.ts')
  const dfa = toResult({ type: 'dfa', alphabet: ['a', 'b'], states: [{ name: 'q0', start: true }, { name: 'q1', accept: true }],
    transitions: [{ from: 'q0', to: 'q1', symbols: ['a'] }, { from: 'q1', to: 'q1', symbols: ['a', 'b'] }],
    examples: { accept: ['a', 'ab', 'c'], reject: ['ε', 'b', 'aa'] } }, 'dfa')
  assert.deepEqual(check(dfa), ['"aa" should be rejected, but your answer accepts it'])
  const cfg = toResult({ type: 'cfg', grammar: 'S → aSb | ε', examples: { accept: ['', 'ab', 'aab'], reject: ['ba'] } }, 'cfg')
  assert.deepEqual(check(cfg), ['"aab" should be accepted, but your answer rejects it'])
})
