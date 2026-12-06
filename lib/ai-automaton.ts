import { SOURCE_COLORS, type AutomatonGraph, type AutomatonMode, type AutomatonState, type TabMode } from './automaton-graph'
import { simulateAutomaton } from './automata-simulator'
import { parseGrammar, testMembership } from './cfg'
import { graphToSavedEditor, readSavedEditor } from './editor-storage'
import { layoutPoint } from './nfa-to-dfa'
import { formatPdaRule, parsePdaRule, runPda } from './pda'
import { BLANK, formatTmRule, normalizeTapeSymbol, parseTmRule, runTmGraph } from './turing'

/**
 * Building a DFA/NFA/PDA/TM/CFG from a sentence ("strings over {a,b} ending in ab") or a photo of a
 * hand-drawn diagram. The site has no server, so the browser calls a vision LLM directly with the
 * user's own key; this file holds the provider-independent parts: the prompt, and turning the
 * model's JSON reply into something the editor can load. Nothing the model says is trusted — every
 * result goes through the same validators as an imported save.
 */

export type AiTarget = TabMode | 'auto'

/** What the model is asked to reply with. */
export type AiSpec = {
  type: TabMode
  title?: string
  alphabet?: string[]
  states?: { name: string; start?: boolean; accept?: boolean }[]
  transitions?: { from: string; to: string; symbols: string[] }[]
  grammar?: string
  explanation?: string
  examples?: { accept?: string[]; reject?: string[] }
  error?: string
}

/** Strings the model says its own answer must accept and reject; the app runs them to catch a wrong machine. */
export type AiExamples = { accept: string[]; reject: string[] }

export type AiResult =
  | { ok: true; mode: AutomatonMode; graph: AutomatonGraph; title: string; explanation: string; examples: AiExamples }
  | { ok: true; mode: 'cfg'; grammar: string; title: string; explanation: string; examples: AiExamples }
  | { ok: false; message: string }

const EPSILON = 'ε'

/**
 * The most states a generated machine may have. A sprawling machine (Turing machines especially) is
 * hard to read, slow to lay out and usually wrong, so the prompt asks for at most this many, and a
 * reply over the limit is rejected; the builder then asks the model once to shrink it.
 */
export const AI_MAX_STATES = 30

export function systemPrompt(): string {
  return `You build formal-language machines for an automata editor. Reply with ONE JSON object and nothing else (no prose, no code fences).

Shape:
{
  "type": "dfa" | "nfa" | "pda" | "tm" | "cfg",
  "title": short name, at most 24 characters,
  "alphabet": ["a", "b"],            // input characters, each exactly one character (for a TM: the input alphabet only, not tape-only symbols)
  "states": [{ "name": "q0", "start": true, "accept": false }, ...],
  "transitions": [{ "from": "q0", "to": "q1", "symbols": ["a"] }, ...],
  "grammar": "S → aSb | ε",           // only for type "cfg", one rule per line
  "explanation": one or two sentences on how it works, in the language the user wrote in,
  "examples": { "accept": ["ab", ...], "reject": ["", "ba", ...] },  // 4 to 6 short strings each over the alphabet that the language contains / does not contain; "" is the empty string. Work them out from the language itself, not from your machine. They are run against your answer.
  "error": only if you cannot do it: say why, in the user's language
}

Rules:
- Exactly one state has "start": true. Any number may have "accept": true (the start state may too).
- Every symbol is one character. Use "ε" for the empty string (NFA and PDA only, never in a DFA).
- DFA: deterministic; at most one move per state and character. Missing moves are allowed (they reject).
- PDA: each entry in "symbols" is a rule "a,X→YZ": read a (or ε), pop X (or ε), push YZ (or ε); the first pushed character ends on top. The stack starts empty, so push a bottom marker like $ yourself if needed. Acceptance is by final state after reading all input.
- TM: a single-tape deterministic Turing machine as in Sipser. Each entry in "symbols" is a rule "a→b,R": read a, write b, move L or R (no staying put). "_" is the blank. The tape is infinite to the right only, the input starts at the left end with the head on its first symbol, and moving left from the first cell stays put. Entering an "accept": true state halts and accepts. A missing rule halts and rejects, so leave the reject state out. At most one rule per state and read symbol. Tape-only marker symbols like x or y are fine in rules. Mark visited cells instead of shifting the input when you can.
- CFG: nonterminals are single uppercase letters A–Z, the first rule's left side is the start symbol, terminals are any other single characters, ε is the empty string. Leave states and transitions out.
- Keep machines small and correct: prefer the minimal DFA, use at most ${AI_MAX_STATES} states, and name states q0, q1, ... unless names are given.
- Before answering, trace your machine by hand on every example and fix it if any comes out wrong. For a TM, check what happens once all the input is used up or marked (a missing rule there is the most common mistake).
- When reading a photo: copy the drawing faithfully (its state names, start arrow, double circles for accepting states, every edge label) instead of fixing or redesigning it. An unlabelled arrow into a state marks the start state.`
}

export function userPrompt(target: AiTarget, description: string, fromImage: boolean): string {
  const kind = target === 'auto' ? 'whichever of DFA, NFA, PDA or CFG fits best (a Turing machine only if the user asks for one or nothing simpler can)'
    : target === 'tm' ? 'a Turing machine (type "tm")' : `a ${target.toUpperCase()}`
  const task = fromImage
    ? `Recognize the automaton or grammar in this photo and return it as ${kind}.`
    : `Build ${kind} for this language.`
  const note = description.trim()
  return note ? `${task}\n\n${fromImage ? 'Notes from the user' : 'Language'}: ${note}` : task
}

/** Pull the first JSON object out of a reply, tolerating code fences or a sentence around it. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = fenced ? fenced[1] : text
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('The model answered in words instead of building a machine. Try Generate again, or describe the language more precisely.')
  const json = body.slice(start, end + 1)
  try {
    return JSON.parse(json)
  } catch (first) {
    // Models sometimes slip in the small mistakes people make by hand; fix those before giving up.
    try { return JSON.parse(repairJson(json)) } catch { throw first }
  }
}

/** A follow-up asking the model to fix an answer the app could not use. */
export function repairPrompt(original: string, reply: string, problem: string): string {
  return `${original}\n\nYour previous answer could not be used: ${problem}\nHere it is:\n${reply.slice(0, 12000)}\n\nReply again with the complete corrected JSON object only, no prose and no code fence. Make sure it is valid JSON: commas between items, no trailing commas, no comments.`
}

/**
 * Fixes common hand-written JSON slips outside strings: // comments, trailing commas, and a missing
 * comma between two values. Inside strings it only escapes raw newlines.
 */
export function repairJson(json: string): string {
  let out = ''
  // What the last character outside a string was: a value just ended, or a separator/opener came.
  let last: 'value' | 'open' | 'colon' | 'comma' = 'open'
  for (let at = 0; at < json.length; at++) {
    const char = json[at]
    if (/\s/.test(char)) { out += char; continue }
    if (char === '/' && json[at + 1] === '/') { while (at < json.length && json[at] !== '\n') at++; out += '\n'; continue }
    if (char === '}' || char === ']') {
      if (last === 'comma') out = out.replace(/,(\s*)$/, '$1')
      out += char; last = 'value'; continue
    }
    if (char === ',') { if (last !== 'comma') out += char; last = 'comma'; continue }
    if (char === ':') { out += char; last = 'colon'; continue }
    if (last === 'value') out = out.replace(/(\s*)$/, ',$1')
    if (char === '{' || char === '[') { out += char; last = 'open'; continue }
    if (char === '"') {
      let end = at + 1
      let text = '"'
      for (; end < json.length; end++) {
        const inner = json[end]
        if (inner === '\\') { text += inner + (json[end + 1] ?? ''); end++; continue }
        if (inner === '"') break
        text += inner === '\n' ? '\\n' : inner
      }
      out += text + '"'; at = end; last = 'value'; continue
    }
    // A bare word or number: copy it whole.
    let end = at
    while (end < json.length && /[^\s,:{}\[\]"]/.test(json[end])) end++
    out += json.slice(at, end); at = end - 1; last = 'value'
  }
  return out
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isTabMode = (value: unknown): value is TabMode => value === 'dfa' || value === 'nfa' || value === 'pda' || value === 'tm' || value === 'cfg'

function normalizeSymbol(raw: string): string {
  const value = raw.trim()
  return /^(ε|e|eps|epsilon|λ|lambda)$/i.test(value) || value === '' ? EPSILON : value.normalize('NFC')
}

function normalizePdaRule(raw: string): string | null {
  const compact = raw.replace(/\s+/g, '').replace(/->|⟶|→/, '→')
  const match = compact.match(/^([^,]*),([^→]*)→(.*)$/)
  if (!match) return null
  const part = (value: string) => normalizeSymbol(value)
  const rule = parsePdaRule(`${part(match[1])},${part(match[2])}→${part(match[3])}`)
  return rule ? formatPdaRule(rule) : null
}

/**
 * Accepts the ways a model tends to write a TM rule: "a→b,R", "a->b,R", "a/b,R", "a;b,R", "a,b,R",
 * "a→R" (write what was read), with "_", "B" or "⊔" for the blank and lowercase moves.
 */
function normalizeTmRule(raw: string): string | null {
  const compact = raw.replace(/\s+/g, '').replace(/->|⟶|→/, '→')
  const match = compact.match(/^(.)(?:→|\/|;|,)(?:(.)[,;/]?)?([LRlr])$/u)
  if (!match) return null
  const symbol = (value: string) => value === 'B' ? BLANK : normalizeTapeSymbol(value)
  const read = symbol(match[1])
  const write = match[2] === undefined ? read : symbol(match[2])
  const rule = parseTmRule(formatTmRule({ read, write, move: match[3].toUpperCase() as 'L' | 'R' }))
  return rule ? formatTmRule(rule) : null
}

/** Lay states out left to right by distance from the start state, like the regex and subset constructions. */
function layout(states: AutomatonState[], edges: { source: string; target: string }[]): void {
  const start = states.find(state => state.kind === 'start')
  const layer = new Map<string, number>()
  if (start) {
    layer.set(start.id, 0)
    const queue = [start.id]
    while (queue.length) {
      const id = queue.shift()!
      for (const edge of edges) {
        if (edge.source === id && !layer.has(edge.target)) { layer.set(edge.target, layer.get(id)! + 1); queue.push(edge.target) }
      }
    }
  }
  const deepest = Math.max(0, ...layer.values())
  for (const state of states) if (!layer.has(state.id)) layer.set(state.id, deepest + 1)
  const buckets = new Map<number, string[]>()
  for (const state of states) buckets.set(layer.get(state.id)!, [...(buckets.get(layer.get(state.id)!) ?? []), state.id])
  for (const state of states) {
    const bucket = buckets.get(layer.get(state.id)!)!
    state.position = layoutPoint(layer.get(state.id)!, bucket.indexOf(state.id), bucket.length)
  }
}

/** Turn the model's reply into a loadable graph or grammar, or a message saying what was wrong. */
export function specToResult(raw: unknown, target: AiTarget): AiResult {
  if (!record(raw)) return { ok: false, message: 'The model reply was not a JSON object.' }
  if (typeof raw.error === 'string' && raw.error.trim()) return { ok: false, message: raw.error.trim() }
  const type = isTabMode(raw.type) ? raw.type : target !== 'auto' ? target : null
  if (!type) return { ok: false, message: 'The model did not say whether this is a DFA, NFA, PDA, TM or CFG.' }
  const title = (typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : `AI ${type.toUpperCase()}`).slice(0, 32)
  const explanation = typeof raw.explanation === 'string' ? raw.explanation.trim() : ''

  if (type === 'cfg') {
    const grammar = typeof raw.grammar === 'string' ? raw.grammar.trim() : ''
    const parsed = parseGrammar(grammar)
    if (!parsed.ok) return { ok: false, message: `The grammar did not parse: ${parsed.message}` }
    return { ok: true, mode: 'cfg', grammar, title, explanation, examples: readExamples(raw.examples) }
  }

  const rawStates = Array.isArray(raw.states) ? raw.states : []
  if (!rawStates.length) return { ok: false, message: 'The model returned no states.' }
  if (rawStates.length > AI_MAX_STATES) return { ok: false, message: `The machine has ${rawStates.length} states; the limit is ${AI_MAX_STATES}. Build a smaller one, merging states that do the same job.` }
  const states: AutomatonState[] = []
  const idByName = new Map<string, string>()
  for (const [index, item] of rawStates.entries()) {
    if (!record(item) || typeof item.name !== 'string' || !item.name.trim()) return { ok: false, message: 'Every state needs a name.' }
    const name = item.name.trim()
    if (idByName.has(name)) return { ok: false, message: `State "${name}" appears twice.` }
    const start = item.start === true
    const accept = item.accept === true
    const id = `s${index}`
    idByName.set(name, id)
    states.push({
      id, label: name, kind: start ? 'start' : accept ? 'accept' : 'state',
      ...(start && accept ? { accepting: true } : {}),
      position: { x: 0, y: 0 }, color: SOURCE_COLORS[index % SOURCE_COLORS.length],
    })
  }
  const starts = states.filter(state => state.kind === 'start').length
  if (starts !== 1) return { ok: false, message: starts ? 'The model marked more than one start state.' : 'The model did not mark a start state.' }

  const alphabet = new Set<string>()
  for (const symbol of Array.isArray(raw.alphabet) ? raw.alphabet : []) {
    if (typeof symbol === 'string' && normalizeSymbol(symbol) !== EPSILON) alphabet.add(normalizeSymbol(symbol))
  }
  // Edges between the same pair of states are one edge with several symbols in the editor.
  const merged = new Map<string, { source: string; target: string; symbols: string[] }>()
  // A TM's rules read tape symbols, which include markers the input never contains.
  const readSeen = new Set<string>()
  const tapeReads = new Set<string>()
  for (const item of Array.isArray(raw.transitions) ? raw.transitions : []) {
    if (!record(item) || typeof item.from !== 'string' || typeof item.to !== 'string') return { ok: false, message: 'A transition is missing its from/to state.' }
    const source = idByName.get(item.from.trim())
    const target = idByName.get(item.to.trim())
    if (!source || !target) return { ok: false, message: `A transition uses an unknown state (${item.from} → ${item.to}).` }
    const symbols = Array.isArray(item.symbols) ? item.symbols : typeof item.symbols === 'string' ? String(item.symbols).split(',') : []
    const key = `${source}→${target}`
    const edge = merged.get(key) ?? { source, target, symbols: [] }
    for (const rawSymbol of symbols) {
      if (typeof rawSymbol !== 'string') continue
      let symbol: string
      if (type === 'tm') {
        const rule = normalizeTmRule(rawSymbol)
        if (!rule) return { ok: false, message: `"${rawSymbol}" is not a Turing machine rule like a→b,R.` }
        symbol = rule
        const read = parseTmRule(rule)!.read
        if (readSeen.has(`${source}\u0001${read}`)) return { ok: false, message: `Not deterministic: state "${item.from.trim()}" has two rules that read ${read}.` }
        readSeen.add(`${source}\u0001${read}`)
        if (read !== BLANK) tapeReads.add(read)
      } else if (type === 'pda') {
        const rule = normalizePdaRule(rawSymbol)
        if (!rule) return { ok: false, message: `"${rawSymbol}" is not a PDA rule like a,X→YZ.` }
        symbol = rule
        const input = parsePdaRule(rule)!.input
        if (input) alphabet.add(input)
      } else {
        symbol = normalizeSymbol(rawSymbol)
        if (symbol === EPSILON) {
          if (type === 'dfa') return { ok: false, message: 'A DFA cannot have ε moves; try NFA instead.' }
        } else if (Array.from(symbol).length !== 1) {
          return { ok: false, message: `Transition symbol "${symbol}" must be a single character.` }
        } else alphabet.add(symbol)
      }
      if (!edge.symbols.includes(symbol)) edge.symbols.push(symbol)
    }
    merged.set(key, edge)
  }
  if (type === 'tm') {
    alphabet.delete(BLANK); alphabet.delete('_')
    if (!alphabet.size) for (const read of tapeReads) alphabet.add(read)
  }
  for (const symbol of alphabet) if (Array.from(symbol).length !== 1) return { ok: false, message: `Alphabet symbol "${symbol}" must be a single character.` }

  const transitions = [...merged.values()].map((edge, index) => ({ id: `e${index}`, ...edge }))
  if (type === 'dfa') {
    const seen = new Set<string>()
    for (const edge of transitions) for (const symbol of edge.symbols) {
      const key = `${edge.source}\u0001${symbol}`
      if (seen.has(key)) return { ok: false, message: `Not deterministic: state "${states.find(state => state.id === edge.source)!.label}" has two moves on "${symbol}". Try NFA instead.` }
      seen.add(key)
    }
  }
  layout(states, transitions)
  const graph: AutomatonGraph = { states, transitions, symbols: [...alphabet].sort((a, b) => a.localeCompare(b)) }
  try {
    readSavedEditor(JSON.stringify(graphToSavedEditor(type, graph)), type)
  } catch {
    return { ok: false, message: 'The model returned a machine the editor cannot load.' }
  }
  return { ok: true, mode: type, graph, title, explanation, examples: readExamples(raw.examples) }
}

function readExamples(raw: unknown): AiExamples {
  const list = (value: unknown) => Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item === 'ε' ? '' : item))].slice(0, 12)
    : []
  return record(raw) ? { accept: list(raw.accept), reject: list(raw.reject) } : { accept: [], reject: [] }
}

/** Whether a generated machine or grammar accepts a string; null when that can't be decided here. */
function accepts(result: Extract<AiResult, { ok: true }>, input: string): boolean | null {
  if (result.mode === 'cfg') {
    const parsed = parseGrammar(result.grammar)
    return parsed.ok ? testMembership(parsed.grammar, input).status === 'accepted' : null
  }
  const { graph } = result
  const states = graph.states.map(state => ({ id: state.id, label: state.label, start: state.kind === 'start',
    accepting: state.kind === 'accept' || !!state.accepting }))
  if (result.mode === 'tm') {
    const run = runTmGraph(graph, input, { maxSteps: 20000, recordSteps: 0 })
    return run.status === 'accepted' ? true : run.status === 'undecided' || run.status === 'error' ? null : false
  }
  if (result.mode === 'pda') {
    const run = runPda(states, graph.transitions, input)
    return run.status === 'accepted' ? true : run.status === 'rejected' ? false : null
  }
  const run = simulateAutomaton(states, graph.transitions, input)
  return run.status === 'error' ? null : run.status === 'accepted'
}

/**
 * Runs the model's own examples through what it built. Each entry describes one string the answer gets
 * wrong; examples with characters outside the alphabet are skipped, since they test nothing.
 */
export function checkExamples(result: Extract<AiResult, { ok: true }>): string[] {
  const alphabet = result.mode === 'cfg' ? null : new Set(result.graph.symbols)
  const usable = (input: string) => !alphabet || Array.from(input).every(char => alphabet.has(char))
  const show = (input: string) => input ? `"${input}"` : 'the empty string'
  const mistakes: string[] = []
  for (const [list, wanted] of [[result.examples.accept, true], [result.examples.reject, false]] as const) {
    for (const input of list) {
      if (!usable(input)) continue
      const got = accepts(result, input)
      if (got !== null && got !== wanted) mistakes.push(`${show(input)} should be ${wanted ? 'accepted' : 'rejected'}, but your answer ${wanted ? 'rejects' : 'accepts'} it`)
    }
  }
  return mistakes
}

/** A follow-up showing the model which of its own examples its answer gets wrong. */
export function examplesRepairPrompt(original: string, reply: string, mistakes: string[]): string {
  return `${original}\n\nI ran your examples on the answer you built, and it gets these wrong:\n${mistakes.map(line => `- ${line}`).join('\n')}\n\nHere is your previous answer:\n${reply.slice(0, 12000)}\n\nTrace the machine (or grammar) on those strings, find the missing or wrong part and fix it. If an example itself was wrong for the language, fix the example instead. Reply again with the complete corrected JSON object only.`
}

// --- Providers, all called straight from the browser with the user's own key. Gemini (free tier
// from Google AI Studio) goes through Google's OpenAI-compatible endpoint. ---

export type AiProvider = 'gemini' | 'anthropic' | 'openai'
export type AiSettings = { provider: AiProvider; apiKey: string; model: string; baseUrl: string }
export type AiImage = { mediaType: string; base64: string }

export const AI_SETTINGS_KEY = 'automata-lab.ai-settings.v1'
export const defaultModels: Record<AiProvider, string> = { gemini: 'gemini-flash-latest', anthropic: 'claude-sonnet-5-5', openai: 'gpt-4o' }
export const defaultBaseUrls: Record<AiProvider, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
}

export function readAiSettings(raw: string | null): AiSettings {
  const fallback: AiSettings = { provider: 'gemini', apiKey: '', model: defaultModels.gemini, baseUrl: defaultBaseUrls.gemini }
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    if (!record(value)) return fallback
    const provider: AiProvider = value.provider === 'openai' || value.provider === 'anthropic' ? value.provider : 'gemini'
    const text = (field: unknown, otherwise: string) => typeof field === 'string' && field.trim() ? field.trim() : otherwise
    return { provider, apiKey: text(value.apiKey, ''), model: text(value.model, defaultModels[provider]), baseUrl: text(value.baseUrl, defaultBaseUrls[provider]) }
  } catch {
    return fallback
  }
}

async function failure(response: Response): Promise<Error> {
  let detail = ''
  try {
    const body: unknown = await response.json()
    const error = record(body) ? body.error : undefined
    detail = record(error) && typeof error.message === 'string' ? error.message : typeof error === 'string' ? error : ''
  } catch { /* not JSON */ }
  return new Error(`${failureHint(response.status, detail)}The AI service answered ${response.status}${detail ? `: ${detail}` : ''}`)
}

/** A plain-language first sentence for the errors people actually hit, so a busy server isn't mistaken for a bad key. */
export function failureHint(status: number, detail = ''): string {
  if (status === 503 || status === 502 || status === 504 || status === 500) return 'The AI service is busy or briefly down; this is on its side, not your key. It was retried a few times. Wait a minute and try again, or pick another model in AI settings. '
  if (status === 429) return 'You have hit the rate limit or daily quota for this key. Wait a little, or use another key or model. '
  if (status === 401 || status === 403) return 'The service rejected the API key. Check it in AI settings. '
  // Gemini answers a bad key with 400 rather than 401.
  if (status === 400 && /api[ _-]?key/i.test(detail)) return 'The service rejected the API key. Check it in AI settings. '
  if (status === 404) return 'The service does not know this model or address. Check the model name and base URL in AI settings. '
  return ''
}

/** Statuses worth sending again: overload, rate limits and gateway hiccups. */
export const RETRYABLE = new Set([429, 500, 502, 503, 504])
export const RETRY_DELAYS_MS = [1500, 4000, 9000]

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(signal.reason); return }
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
})

/** Sends a request, and sends it again after a pause while the service answers with a retryable status. */
export async function withRetry(send: () => Promise<Response>, signal?: AbortSignal, delays = RETRY_DELAYS_MS): Promise<Response> {
  let response = await send()
  for (const delay of delays) {
    if (!RETRYABLE.has(response.status)) break
    await pause(delay, signal)
    response = await send()
  }
  return response
}

// When Google's default model stays overloaded, its lighter sibling usually still answers.
const GEMINI_FALLBACK_MODEL = 'gemini-flash-lite-latest'

export async function callModel(settings: AiSettings, system: string, prompt: string, image: AiImage | null, signal?: AbortSignal): Promise<string> {
  const base = settings.baseUrl.replace(/\/+$/, '')
  if (settings.provider === 'anthropic') {
    const content: unknown[] = []
    if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } })
    content.push({ type: 'text', text: prompt })
    const response = await withRetry(() => fetch(`${base}/v1/messages`, {
      method: 'POST', signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': settings.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: settings.model, max_tokens: 8192, system, messages: [{ role: 'user', content }] }),
    }), signal)
    if (!response.ok) throw await failure(response)
    const body = await response.json() as { content?: { type: string; text?: string }[] }
    return (body.content ?? []).filter(block => block.type === 'text').map(block => block.text ?? '').join('')
  }
  const content: unknown[] = [{ type: 'text', text: prompt }]
  if (image) content.push({ type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.base64}` } })
  const request = (extra: Record<string, unknown>, model = settings.model) => withRetry(() => fetch(`${base}/chat/completions`, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content }], ...extra }),
  }), signal)
  // Gemini thinks at length by default, which makes a photo take tens of seconds; reading a
  // diagram needs little of it. Models that reject the setting get the plain request instead.
  let response = await request(settings.provider === 'gemini' ? { reasoning_effort: 'low' } : {})
  if (response.status === 400 && settings.provider === 'gemini') response = await request({})
  if (response.status === 503 && settings.provider === 'gemini' && settings.model === defaultModels.gemini) {
    const lighter = await request({ reasoning_effort: 'low' }, GEMINI_FALLBACK_MODEL)
    if (lighter.ok) response = lighter
  }
  if (!response.ok) throw await failure(response)
  const body = await response.json() as { choices?: { message?: { content?: string } }[] }
  return body.choices?.[0]?.message?.content ?? ''
}
