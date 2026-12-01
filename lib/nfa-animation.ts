/**
 * Animates an NFA the way Sipser describes it running: after each input character the machine is in
 * a whole set of states at once. Each frame is the set after reading one more character (frame 0 is
 * the ε-closure of the start state). Two branches that reach the same state merge, so a frame never
 * holds more states than the machine has.
 *
 * Every state in a frame records how it got there: `read` (an arrow labelled with the character
 * just read), `eps` (an ε-arrow followed afterwards), or `start`. States of the previous set with no
 * arrow for the character are listed in `dead`, so the canvas can show that branch dying.
 */

export type SetMember = { id: string; via: 'start' | 'read' | 'eps' }
export type SetFrame = {
  /** Characters read so far. */
  consumed: number
  /** The character just read, or null for the starting set. */
  symbol: string | null
  states: SetMember[]
  /** Arrows followed to reach this set: the character's arrows, then the ε-arrows. */
  edgeIds: string[]
  /** States of the previous set that had no arrow for `symbol`. */
  dead: string[]
}
export type SetRun = {
  frames: SetFrame[]
  accepted: boolean
  /** One accepting walk, start to finish, when the string is accepted. */
  path: { stateIds: string[]; edgeIds: string[] } | null
}

type SimpleState = { id: string; accepting: boolean }
type SimpleEdge = { id: string; source: string; target: string; symbols: string[] }
type Parent = { from: string; edgeId: string; sameFrame: boolean }

export function nfaSetFrames(states: SimpleState[], edges: SimpleEdge[], startId: string, input: string): SetRun {
  const accepting = new Set(states.filter(state => state.accepting).map(state => state.id))
  const outgoing = new Map<string, SimpleEdge[]>()
  for (const edge of edges) outgoing.set(edge.source, [...outgoing.get(edge.source) ?? [], edge])

  const frames: SetFrame[] = []
  const parents: Map<string, Parent | null>[] = []

  /** Adds the ε-closure to a set in breadth-first order, so each state's parent is a shortest ε-route. */
  const close = (members: SetMember[], parent: Map<string, Parent | null>, edgeIds: string[]) => {
    const queue = members.map(member => member.id)
    for (let at = 0; at < queue.length; at++) {
      for (const edge of outgoing.get(queue[at]) ?? []) {
        if (!edge.symbols.includes('ε')) continue
        edgeIds.push(edge.id)
        if (parent.has(edge.target)) continue
        parent.set(edge.target, { from: queue[at], edgeId: edge.id, sameFrame: true })
        members.push({ id: edge.target, via: 'eps' })
        queue.push(edge.target)
      }
    }
  }

  const startMembers: SetMember[] = [{ id: startId, via: 'start' }]
  const startParent = new Map<string, Parent | null>([[startId, null]])
  const startEdges: string[] = []
  close(startMembers, startParent, startEdges)
  frames.push({ consumed: 0, symbol: null, states: startMembers, edgeIds: startEdges, dead: [] })
  parents.push(startParent)

  const chars = Array.from(input)
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index]
    const previous = frames[frames.length - 1]
    const members: SetMember[] = []
    const parent = new Map<string, Parent | null>()
    const edgeIds: string[] = []
    const dead: string[] = []
    for (const { id } of previous.states) {
      let moved = false
      for (const edge of outgoing.get(id) ?? []) {
        if (!edge.symbols.includes(char)) continue
        moved = true
        edgeIds.push(edge.id)
        if (parent.has(edge.target)) continue
        parent.set(edge.target, { from: id, edgeId: edge.id, sameFrame: false })
        members.push({ id: edge.target, via: 'read' })
      }
      if (!moved) dead.push(id)
    }
    close(members, parent, edgeIds)
    frames.push({ consumed: index + 1, symbol: char, states: members, edgeIds, dead: dead.filter(id => !parent.has(id)) })
    parents.push(parent)
    if (!members.length) return { frames, accepted: false, path: null }
  }

  const last = frames[frames.length - 1]
  const end = last.states.find(member => accepting.has(member.id))
  if (!end) return { frames, accepted: false, path: null }

  // Walk the parent links back from the accepting state to the start.
  const stateIds = [end.id]
  const edgeIds: string[] = []
  let frame = frames.length - 1
  let current = end.id
  for (;;) {
    const link = parents[frame].get(current)
    if (!link) break
    edgeIds.unshift(link.edgeId)
    stateIds.unshift(link.from)
    current = link.from
    if (!link.sameFrame) frame--
  }
  return { frames, accepted: true, path: { stateIds, edgeIds } }
}
