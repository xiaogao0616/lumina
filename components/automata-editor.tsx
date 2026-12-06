'use client'

import Link from 'next/link'
import { Fragment, createContext, useContext, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowRightLeft, Brackets, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, CircleDot, CirclePlus, CircleQuestionMark, CircleX, Contrast, Copy, Dices, FileCode, FileDown,
  FileUp, FolderOpen, GitCompareArrows, GripVertical, ImageDown, Layers, Link2, ListChecks, LogIn, Minimize2, Pencil, Play, Redo2, Regex, TextCursorInput,
  Map as MapIcon, TriangleAlert, Trash2, Undo2, Wrench, X, Zap,
} from 'lucide-react'
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  getBezierPath,
  MarkerType,
  useEdgesState,
  useInternalNode,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { completeWithSink, countEpsilonEdges, dfaAssignError, isDfaShaped, missingDfaTransitions, symbolConflicts } from '../lib/automata-dfa'
import { minimizeDfa } from '../lib/dfa-minimize'
import { regexToNfa } from '../lib/regex-to-nfa'
import { graphToSvg } from '../lib/graph-svg'
import { simulateAutomaton, type SimulationResult } from '../lib/automata-simulator'
import {
  SOURCE_COLORS,
  builtInCategories,
  inkColor,
  graphFromEditor,
  indexedLabel,
  pickLeastUsedColor,
  sourceColor,
  transitionSymbols,
  type AutomatonGraph,
  type AutomatonMode,
  type StateCategory,
  type StateKind,
  type TabMode,
} from '../lib/automaton-graph'
import { routeEdge, type Circle } from '../lib/edge-geometry'
import {
  LEGACY_EDITOR_STORAGE_KEY,
  graphToSavedEditor,
  legacyModeTabsIndexKey,
  savedEditorToGraph,
  readLegacyModeTabsIndex,
  readSavedEditor,
  readTabsIndex,
  savedEditorHasContent,
  storageKey,
  tabStorageKey,
  tabsIndexKey,
  type SavedEditor,
  type SavedTab,
  type TabsIndex,
} from '../lib/editor-storage'
import { copyAsNfa, nfaToDfa } from '../lib/nfa-to-dfa'
import { EXAMPLE_POOL_SIZE, findAcceptedStrings, randomTestString } from '../lib/accepted-strings'
import { findAnimatedPaths, type PathAttempt } from '../lib/path-animation'
import { nfaSetFrames, type SetRun } from '../lib/nfa-animation'
import {
  buildPdaRule, countPdaRules, displayPdaRule, findPdaAcceptedStrings, parsePdaRule, pdaBranching, pdaEdgeCaption, pdaInputsInUse, runPda,
  type PdaStep,
} from '../lib/pda'
import {
  BLANK, buildTmRule, countTmRules, displayTmRule, findTmAcceptedStrings, parseTmRule, runTm, tapeAlphabet, tmConflicts, tmEdgeCaption, tmExamples,
  type TmStatus, type TmStep,
} from '../lib/turing'
import { GrammarLab } from './grammar-editor'
import { ThemeToggle } from './theme-toggle'
import { WorkspaceCat } from './workspace-cat'
import { Dropdown, MenuItem, WorkspaceButtons, type WorkspaceActions } from './menus'
import { CFG_TOUR_SEEN_KEY, TOUR_SEEN_KEY, WorkspaceTour } from './workspace-tour'
import { ExampleStrings, nextExampleBatch, type ExampleBatch } from './example-strings'
import { useAiBuilder, type OpenAiResult } from './ai-builder'
import { CompareDialog, ExerciseBanner, PracticeDialog, RegexDialog, ShareDialog, downloadFile, shareUrl, type PeerTab } from './lab-tools'
import { complementAutomaton } from '../lib/regular-ops'
import { SOLVED_KEY, checkExercise, exerciseById, readSolved, type Exercise, type ExerciseVerdict } from '../lib/exercises'
import { decodeShare, shareCodeFromHash } from '../lib/share-link'
import { graphToTikz } from '../lib/graph-tikz'

type AutomataNodeData = { label: string; kind: StateKind; color?: string; related?: boolean; accepting?: boolean; onRename?: () => void; onDelete?: () => void; onToggleAccept?: () => void; onMakeStart?: () => void; animating?: 'active' | 'accept' | 'reject' | 'set' | 'hit' | 'dead' | 'path'; animatingEps?: boolean; animatingTick?: number }
type AutomataNode = Node<AutomataNodeData>

function withTransitionSymbols(edge: Edge, symbols: string[]): Edge {
  return { ...edge, data: { ...edge.data, symbols }, label: symbols.length ? symbols.join(', ') : '∅' }
}

/** A single reusable dialog: a plain alert (success/error), a confirm with Cancel + a destructive
 * action, or a prompt (Cancel + a text field) replacing window.prompt for renaming things. */
type DialogState =
  | { kind: 'alert'; tone: 'success' | 'error'; title: string; message: string }
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; onConfirm: () => void }
  | { kind: 'prompt'; title: string; message?: string; initialValue: string; placeholder?: string; confirmLabel: string; onConfirm: (value: string) => void }

const dialogIcons = { success: CircleCheck, error: CircleX, warning: TriangleAlert }

function Dialog({ state, onClose }: { state: DialogState; onClose: () => void }) {
  const tone = state.kind === 'alert' ? state.tone : 'warning'
  const ToneIcon = state.kind === 'prompt' ? Pencil : dialogIcons[tone]
  const [draft, setDraft] = useState(state.kind === 'prompt' ? state.initialValue : '')
  const submit = () => {
    if (state.kind === 'prompt') {
      const value = draft.trim()
      if (value) state.onConfirm(value)
    } else if (state.kind === 'confirm') {
      state.onConfirm()
    }
    onClose()
  }
  return <div className="modal-overlay" role="presentation" onClick={onClose}>
    <div className={`modal-box is-${tone}`} role={state.kind === 'prompt' ? 'dialog' : 'alertdialog'} aria-modal="true" aria-labelledby="modal-title" onClick={event => event.stopPropagation()}>
      <h3 id="modal-title"><ToneIcon className={`modal-icon is-${tone}`} size={17} aria-hidden="true" /> {state.title}</h3>
      {state.message && <p>{state.message}</p>}
      {state.kind === 'prompt' && <input className="modal-input" value={draft} autoFocus placeholder={state.placeholder}
        onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') submit() }} />}
      <div className="modal-actions">
        {state.kind !== 'alert' && <button type="button" className="modal-button" onClick={onClose}>Cancel</button>}
        <button type="button" className="modal-button is-primary" autoFocus={state.kind !== 'prompt'} onClick={submit}>
          {state.kind === 'alert' ? 'OK' : state.confirmLabel}
        </button>
      </div>
    </div>
  </div>
}

const edgeStyle = { stroke: '#9292a0', strokeWidth: 1.8 }
const edgeMarker = { type: MarkerType.ArrowClosed, color: '#b5b3c2', width: 18, height: 18 }
// Per-frame delay while animating a test string's walk: dead-end branches play fast (there can be
// several before an NFA gives up on them), the step that actually decides accept/reject is slower
// so the moment registers.
const ANIM_STEP_MS = 280
const ANIM_FINAL_MS = 650
// An NFA step lights a whole set of states at once, so each one stays up long enough to read.
const SET_STEP_MS = 850
// Longest example string searched for; a PDA explores far more configurations per character.
const EXAMPLE_LENGTH = 20
const PDA_EXAMPLE_LENGTH = 12
const TM_EXAMPLE_LENGTH = 9
// Slow enough to follow the head on the tape; very long runs (over TM_FAST_AFTER moves) speed up so they
// still finish, and Run instantly is there for anyone who only wants the answer.
const TM_STEP_MS = 420
const TM_FAST_STEP_MS = 110
const TM_FAST_AFTER = 200

// Strings that contain aa or bb: ε-moves guess which pair to look for, then each branch guesses where it starts.
const nfaInitialNodes: AutomataNode[] = [
  { id: 'q0', type: 'start', position: { x: 200, y: 200 }, data: { label: 'start₀', kind: 'start', color: SOURCE_COLORS[0] } },
  { id: 'q1', type: 'state', position: { x: 420, y: 80 }, data: { label: 'q₀', kind: 'state', color: SOURCE_COLORS[1] } },
  { id: 'q2', type: 'state', position: { x: 640, y: 80 }, data: { label: 'q₁', kind: 'state', color: SOURCE_COLORS[1] } },
  { id: 'q3', type: 'state', position: { x: 420, y: 320 }, data: { label: 'q₂', kind: 'state', color: SOURCE_COLORS[3] } },
  { id: 'q4', type: 'state', position: { x: 640, y: 320 }, data: { label: 'q₃', kind: 'state', color: SOURCE_COLORS[3] } },
  { id: 'q5', type: 'accept', position: { x: 860, y: 200 }, data: { label: 'accept₀', kind: 'accept', color: SOURCE_COLORS[2] } },
]
const routedEdge = (id: string, source: string, target: string, ...symbols: string[]): Edge =>
  ({ id, source, target, type: 'routed', data: { symbols }, label: symbols.join(', '), style: edgeStyle, markerEnd: edgeMarker })
const nfaInitialEdges: Edge[] = [
  routedEdge('e-q0-q1', 'q0', 'q1', 'ε'),
  routedEdge('e-q0-q3', 'q0', 'q3', 'ε'),
  routedEdge('e-q1-q1', 'q1', 'q1', 'a', 'b'),
  routedEdge('e-q1-q2', 'q1', 'q2', 'a'),
  routedEdge('e-q2-q5', 'q2', 'q5', 'a'),
  routedEdge('e-q3-q3', 'q3', 'q3', 'a', 'b'),
  routedEdge('e-q3-q4', 'q3', 'q4', 'b'),
  routedEdge('e-q4-q5', 'q4', 'q5', 'b'),
  routedEdge('e-q5-q5', 'q5', 'q5', 'a', 'b'),
]
// An even number of a's and an odd number of b's: each state remembers the two parities, a flips one and b the other.
const dfaInitialNodes: AutomataNode[] = [
  { id: 'q0', type: 'start', position: { x: 290, y: 88 }, data: { label: 'start₀', kind: 'start', color: SOURCE_COLORS[0] } },
  { id: 'q1', type: 'state', position: { x: 620, y: 88 }, data: { label: 'q₀', kind: 'state', color: SOURCE_COLORS[1] } },
  { id: 'q2', type: 'accept', position: { x: 290, y: 330 }, data: { label: 'accept₀', kind: 'accept', color: SOURCE_COLORS[2] } },
  { id: 'q3', type: 'state', position: { x: 620, y: 330 }, data: { label: 'q₁', kind: 'state', color: SOURCE_COLORS[3] } },
]
const dfaInitialEdges: Edge[] = [
  routedEdge('e-q0-q1', 'q0', 'q1', 'a'),
  routedEdge('e-q1-q0', 'q1', 'q0', 'a'),
  routedEdge('e-q2-q3', 'q2', 'q3', 'a'),
  routedEdge('e-q3-q2', 'q3', 'q2', 'a'),
  routedEdge('e-q0-q2', 'q0', 'q2', 'b'),
  routedEdge('e-q2-q0', 'q2', 'q0', 'b'),
  routedEdge('e-q1-q3', 'q1', 'q3', 'b'),
  routedEdge('e-q3-q1', 'q3', 'q1', 'b'),
]

const pdaEdge = (id: string, source: string, target: string, ...rules: string[]): Edge =>
  ({ id, source, target, type: 'routed', data: { symbols: rules }, label: pdaEdgeCaption(rules), style: edgeStyle, markerEnd: edgeMarker })
// Every palindrome over {a, b}: push the first half, guess the middle (skipping one character for odd lengths), then match the rest against the stack.
const pdaInitialNodes: AutomataNode[] = [
  { id: 'q0', type: 'start', position: { x: 200, y: 168 }, data: { label: 'start₀', kind: 'start', color: SOURCE_COLORS[0] } },
  { id: 'q1', type: 'state', position: { x: 440, y: 168 }, data: { label: 'q₀', kind: 'state', color: SOURCE_COLORS[1] } },
  { id: 'q2', type: 'state', position: { x: 680, y: 168 }, data: { label: 'q₁', kind: 'state', color: SOURCE_COLORS[3] } },
  { id: 'q3', type: 'accept', position: { x: 920, y: 168 }, data: { label: 'accept₀', kind: 'accept', color: SOURCE_COLORS[2] } },
]
const pdaInitialEdges: Edge[] = [
  pdaEdge('e-q0-q1', 'q0', 'q1', 'ε,ε→$'),
  pdaEdge('e-q1-q1', 'q1', 'q1', 'a,ε→a', 'b,ε→b'),
  pdaEdge('e-q1-q2', 'q1', 'q2', 'ε,ε→ε', 'a,ε→ε', 'b,ε→ε'),
  pdaEdge('e-q2-q2', 'q2', 'q2', 'a,a→ε', 'b,b→ε'),
  pdaEdge('e-q2-q3', 'q2', 'q3', 'ε,$→ε'),
]
const fourStates = (): AutomatonGraph['states'] => [
  { id: 'q0', label: 'start₀', kind: 'start', position: { x: 200, y: 168 }, color: SOURCE_COLORS[0] },
  { id: 'q1', label: 'q₀', kind: 'state', position: { x: 440, y: 168 }, color: SOURCE_COLORS[1] },
  { id: 'q2', label: 'q₁', kind: 'state', position: { x: 680, y: 168 }, color: SOURCE_COLORS[3] },
  { id: 'q3', label: 'accept₀', kind: 'accept', position: { x: 920, y: 168 }, color: SOURCE_COLORS[2] },
]
const pdaExamples: { name: string; hint: string; graph: AutomatonGraph }[] = [
  { name: 'Palindromes', hint: 'Guess the middle, skipping one character when the length is odd', graph: {
    symbols: ['a', 'b'],
    states: pdaInitialNodes.map(node => ({ id: node.id, label: node.data.label, kind: node.data.kind, position: node.position, color: node.data.color! })),
    transitions: pdaInitialEdges.map(edge => ({ id: edge.id, source: edge.source, target: edge.target, symbols: transitionSymbols(edge) })),
  } },
  { name: 'aⁿbⁿ', hint: 'Push an a for each a, pop one for each b', graph: {
    symbols: ['a', 'b'],
    states: fourStates(),
    transitions: [
      { id: 'e-q0-q1', source: 'q0', target: 'q1', symbols: ['ε,ε→$'] },
      { id: 'e-q1-q1', source: 'q1', target: 'q1', symbols: ['a,ε→a'] },
      { id: 'e-q1-q2', source: 'q1', target: 'q2', symbols: ['ε,ε→ε'] },
      { id: 'e-q2-q2', source: 'q2', target: 'q2', symbols: ['b,a→ε'] },
      { id: 'e-q2-q3', source: 'q2', target: 'q3', symbols: ['ε,$→ε'] },
    ],
  } },
  { name: 'Even palindromes wwᴿ', hint: 'Guess the middle, then match the second half against the stack', graph: {
    symbols: ['a', 'b'],
    states: fourStates(),
    transitions: [
      { id: 'e-q0-q1', source: 'q0', target: 'q1', symbols: ['ε,ε→$'] },
      { id: 'e-q1-q1', source: 'q1', target: 'q1', symbols: ['a,ε→a', 'b,ε→b'] },
      { id: 'e-q1-q2', source: 'q1', target: 'q2', symbols: ['ε,ε→ε'] },
      { id: 'e-q2-q2', source: 'q2', target: 'q2', symbols: ['a,a→ε', 'b,b→ε'] },
      { id: 'e-q2-q3', source: 'q2', target: 'q3', symbols: ['ε,$→ε'] },
    ],
  } },
]

const resultLabel = (status: string) => ({ accepted: 'Accepted', rejected: 'Rejected', loops: 'Loops forever', undecided: 'No verdict' } as Record<string, string>)[status] ?? 'Cannot run'

function isAcceptingNode(data: AutomataNodeData) {
  return data.kind === 'accept' || !!data.accepting
}

function StateNode({ id, data, selected }: NodeProps<AutomataNode>) {
  const accepting = isAcceptingNode(data)
  return <div style={{ '--state-color': sourceColor({ id, data }) } as CSSProperties} className={`automata-node automata-node-${data.kind} ${accepting ? 'automata-node-accept' : ''} ${selected ? 'is-selected' : ''} ${data.related ? 'is-related' : ''} ${data.animating ? `is-anim-${data.animating}` : ''}`}><Handle type="target" position={Position.Left} id="target" /><span className="initial-marker" aria-hidden="true" /><span className="source-color-dot" style={{ background: sourceColor({ id, data }) }} aria-hidden="true" /><span className="state-name" title={data.label}>{data.label}</span><Handle type="source" position={Position.Right} id="source" />
    {data.animating === 'active' && <span key={data.animatingTick} className="node-pulse-ring" aria-hidden="true" />}
    {(data.animating === 'accept' || data.animating === 'reject') && <span className={`node-result-glow is-${data.animating}`} aria-hidden="true" />}
    {(data.animating === 'set' || data.animating === 'hit' || data.animating === 'path') && <span key={data.animating === 'path' ? 'path' : data.animatingTick} className={`node-set-ring is-${data.animating} ${data.animatingEps ? 'is-eps' : ''}`} aria-hidden="true" />}
    {data.animating === 'dead' && <span key={data.animatingTick} className="node-dead-flash" aria-hidden="true" />}
    {(data.onRename || data.onDelete) && <div className="node-actions nodrag nopan" onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}>
      <button type="button" aria-label={`Rename ${data.label}`} title="Rename" onClick={event => { event.stopPropagation(); data.onRename?.() }}><Pencil size={13} /></button>
      {data.onToggleAccept && <button type="button" className={accepting ? 'is-on' : ''} aria-pressed={accepting} aria-label={accepting ? `Make ${data.label} non-accepting` : `Make ${data.label} accepting`}
        title={accepting ? 'Make non-accepting (keeps its transitions)' : 'Make accepting (keeps its transitions)'} onClick={event => { event.stopPropagation(); data.onToggleAccept?.() }}><CircleDot size={13} /></button>}
      {data.onMakeStart && data.kind !== 'start' && <button type="button" aria-label={`Make ${data.label} the start state`} title="Make this the start state (keeps its transitions)"
        onClick={event => { event.stopPropagation(); data.onMakeStart?.() }}><LogIn size={13} /></button>}
      <button type="button" aria-label={`Delete ${data.label}`} title="Delete" onClick={event => { event.stopPropagation(); data.onDelete?.() }}><Trash2 size={13} /></button>
    </div>}
  </div>
}

type TransitionActions = {
  mode: AutomatonMode
  symbols: string[]
  assign: (edgeId: string, symbol: string) => string | null
  removeEdge: (edgeId: string) => void
  closeTransitionEditor: (edgeId: string) => void
  addSymbol: (symbol: string) => string | null
  removeSymbol: (symbol: string) => void
}
const TransitionContext = createContext<TransitionActions | null>(null)

function TransitionEditor({ edgeId, value, heading }: { edgeId: string; value: string[]; heading: string }) {
  const actions = useContext(TransitionContext)!
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const listId = useId()
  const editorRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const editor = editorRef.current
    const anchor = editor?.parentElement
    const canvas = editor?.closest('.react-flow')
    if (!editor || !anchor || !canvas) return
    const place = () => {
      anchor.style.translate = '0px 0px'
      const bounds = canvas.getBoundingClientRect()
      const scale = editor.getBoundingClientRect().width / editor.offsetWidth || 1
      editor.style.maxHeight = `${Math.max(60, bounds.height - 16) / scale}px`
      const box = editor.getBoundingClientRect()
      const dx = Math.max(bounds.left + 8 - box.left, Math.min(0, bounds.right - 8 - box.right))
      const dy = Math.max(bounds.top + 8 - box.top, Math.min(0, bounds.bottom - 8 - box.bottom))
      anchor.style.translate = `${dx / scale}px ${dy / scale}px`
    }
    const observer = new ResizeObserver(place)
    observer.observe(editor)
    observer.observe(canvas)
    place()
    return () => observer.disconnect()
  }, [])
  const choose = (symbol: string) => {
    const message = actions.assign(edgeId, symbol)
    setError(message ?? '')
  }
  return <section ref={editorRef} className="transition-editor nodrag nopan nowheel" aria-label="Edit transition"
    onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
    onDoubleClick={event => event.stopPropagation()}
    onKeyDown={event => { if (event.key !== 'Escape') event.stopPropagation() }}>
    <header><span>{heading}</span><div className="transition-editor-actions">
      <button type="button" className="transition-remove" aria-label="Delete transition" title="Delete transition"
        onClick={() => actions.removeEdge(edgeId)}>Delete</button>
      <button type="button" className="transition-close" aria-label="Close editor" title="Close editor"
        onClick={() => actions.closeTransitionEditor(edgeId)}><X size={15} /></button>
    </div></header>
    {actions.mode === 'pda' ? <PdaRuleList edgeId={edgeId} value={value} /> : actions.mode === 'tm' ? <TmRuleList edgeId={edgeId} value={value} /> : <>
    <div className="symbol-summary">Inputs: {value.length ? value.join(', ') : 'None'}</div>
    <div id={listId} className="symbol-dropdown">
      {actions.mode === 'nfa' && <div className="symbol-option"><button type="button" aria-pressed={value.includes('ε')} onClick={() => choose('ε')}>ε · Empty input</button><span title="Permanent option">Fixed</span></div>}
      {actions.symbols.map(symbol => <div className="symbol-option" key={symbol}>
        <button type="button" aria-pressed={value.includes(symbol)} onClick={() => choose(symbol)}>{symbol}</button>
        <button type="button" className="symbol-remove" aria-label={`Delete symbol ${symbol} everywhere`}
          title="Remove this character from all transitions" onClick={() => actions.removeSymbol(symbol)}><X size={14} /></button>
      </div>)}
      <form onSubmit={event => {
        event.preventDefault()
        const symbol = draft.trim().normalize('NFC')
        const message = actions.addSymbol(symbol)
        if (message) { setError(message); return }
        const assigned = actions.assign(edgeId, symbol)
        if (assigned) { setError(assigned); return }
        setDraft(''); setError('')
      }}>
        <p className="symbol-selection-hint">{actions.mode === 'dfa'
          ? 'Each character may leave this state on only one arrow, and every character needs one before the DFA can be tested.'
          : 'Click to highlight the inputs allowed on this transition. Click again to deselect.'}</p>
        <label htmlFor={`${listId}-new`}>Add a character</label>
        <div><input id={`${listId}-new`} value={draft} placeholder="e.g. a"
          aria-invalid={!!error} onChange={event => { setDraft(event.target.value); setError('') }} />
        <button type="submit">Add</button></div>
        {error && <p role="alert">{error}</p>}
      </form>
      <small>{actions.mode === 'dfa'
        ? 'No highlighted inputs (∅) means this path is inactive. Add alphabet characters before they can label a DFA arrow.'
        : 'Deleting a character removes it from all transitions. No highlighted inputs (∅) means this path is inactive.'}</small>
    </div></>}
  </section>
}

/** A PDA arrow carries rules, not characters: each is "read, pop → push", and any part can be ε. */
function PdaRuleList({ edgeId, value }: { edgeId: string; value: string[] }) {
  const actions = useContext(TransitionContext)!
  const [read, setRead] = useState('')
  const [pop, setPop] = useState('')
  const [push, setPush] = useState('')
  const [error, setError] = useState('')
  const formId = useId()
  const readRef = useRef<HTMLInputElement>(null)
  return <div className="symbol-dropdown pda-rule-editor">
    {value.length ? <ul className="pda-rule-list">{value.map(rule => <li key={rule} className="symbol-option">
      <code>{displayPdaRule(rule)}</code>
      <button type="button" className="symbol-remove" aria-label={`Delete rule ${displayPdaRule(rule)}`} title="Delete this rule"
        onClick={() => actions.assign(edgeId, rule)}><X size={14} /></button>
    </li>)}</ul> : <p className="symbol-selection-hint">No rules yet (∅), so this arrow is never taken.</p>}
    <form onSubmit={event => {
      event.preventDefault()
      const built = buildPdaRule(read, pop, push)
      if (!built.ok) { setError(built.message); return }
      if (value.includes(built.rule)) { setError('This arrow already has that rule.'); return }
      const message = actions.assign(edgeId, built.rule)
      if (message) { setError(message); return }
      setRead(''); setPop(''); setPush(''); setError('')
      readRef.current?.focus()
    }}>
      <p className="symbol-selection-hint">Add a rule: read a character, pop the top of the stack, push a string. Leave a field blank for ε.</p>
      <div className="pda-rule-fields">
        <label htmlFor={`${formId}-read`}>Read<input ref={readRef} id={`${formId}-read`} value={read} placeholder="ε" autoComplete="off" spellCheck={false}
          aria-invalid={!!error} onChange={event => { setRead(event.target.value); setError('') }} /></label>
        <span aria-hidden="true">,</span>
        <label htmlFor={`${formId}-pop`}>Pop<input id={`${formId}-pop`} value={pop} placeholder="ε" autoComplete="off" spellCheck={false}
          aria-invalid={!!error} onChange={event => { setPop(event.target.value); setError('') }} /></label>
        <span aria-hidden="true">→</span>
        <label htmlFor={`${formId}-push`}>Push<input id={`${formId}-push`} value={push} placeholder="ε" autoComplete="off" spellCheck={false}
          aria-invalid={!!error} onChange={event => { setPush(event.target.value); setError('') }} /></label>
        <button type="submit">Add</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    <small>Push writes left to right with the first character ending up on top, so pushing <code>AB</code> leaves A above B. A new character you read is added to the alphabet.</small>
  </div>
}

/** A Turing machine arrow carries rules "read → write, move". A blank write keeps the symbol that was read. */
function TmRuleList({ edgeId, value }: { edgeId: string; value: string[] }) {
  const actions = useContext(TransitionContext)!
  const [read, setRead] = useState('')
  const [write, setWrite] = useState('')
  const [move, setMove] = useState<'L' | 'R'>('R')
  const [error, setError] = useState('')
  const formId = useId()
  const readRef = useRef<HTMLInputElement>(null)
  return <div className="symbol-dropdown pda-rule-editor tm-rule-editor">
    {value.length ? <ul className="pda-rule-list">{value.map(rule => <li key={rule} className="symbol-option">
      <code>{displayTmRule(rule)}</code>
      <button type="button" className="symbol-remove" aria-label={`Delete rule ${displayTmRule(rule)}`} title="Delete this rule"
        onClick={() => actions.assign(edgeId, rule)}><X size={14} /></button>
    </li>)}</ul> : <p className="symbol-selection-hint">No rules yet (∅), so this arrow is never taken.</p>}
    <form onSubmit={event => {
      event.preventDefault()
      const built = buildTmRule(read, write, move)
      if (!built.ok) { setError(built.message); return }
      if (value.includes(built.rule)) { setError('This arrow already has that rule.'); return }
      const message = actions.assign(edgeId, built.rule)
      if (message) { setError(message); return }
      setRead(''); setWrite(''); setError('')
      readRef.current?.focus()
    }}>
      <p className="symbol-selection-hint">Add a rule: read a tape symbol, write one, then move the head. Type <code>_</code> for the blank {BLANK}.</p>
      <div className="pda-rule-fields">
        <label htmlFor={`${formId}-read`}>Read<input ref={readRef} id={`${formId}-read`} value={read} placeholder="a" autoComplete="off" spellCheck={false}
          aria-invalid={!!error} onChange={event => { setRead(event.target.value); setError('') }} /></label>
        <span aria-hidden="true">→</span>
        <label htmlFor={`${formId}-write`}>Write<input id={`${formId}-write`} value={write} placeholder={read.trim() || 'same'} autoComplete="off" spellCheck={false}
          aria-invalid={!!error} onChange={event => { setWrite(event.target.value); setError('') }} /></label>
        <span aria-hidden="true">,</span>
        <div className="tm-move" role="radiogroup" aria-label="Move the head">
          {(['L', 'R'] as const).map(direction => <button key={direction} type="button" role="radio" aria-checked={move === direction}
            title={direction === 'L' ? 'Move left' : 'Move right'} onClick={() => setMove(direction)}>{direction}</button>)}
        </div>
        <button type="submit">Add</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    <small>Leave Write empty to keep the symbol: it becomes <code>a → a, R</code>. Any (state, symbol) with no rule rejects, so there is no reject state to draw.</small>
  </div>
}

type RoutedEdgeData = { symbols?: string[]; editingDisabled?: boolean; obstacles?: Circle[]; curved?: boolean; color?: string; dimmed?: boolean; emphasized?: boolean; focused?: boolean; animating?: boolean; animatingTick?: number; traced?: boolean; faded?: boolean }
type AutomataEdge = Edge<RoutedEdgeData>

function RoutedEdge({ id, source, target, style, data, label, selected }: EdgeProps<AutomataEdge>) {
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)
  const markerId = `transition-arrow-${useId().replace(/:/g, '')}`
  const preferredSide = useRef(1)
  const circle = (node: NonNullable<typeof sourceNode>) => {
    const width = node.measured.width ?? 74
    const height = node.measured.height ?? 74
    return { x: node.internals.positionAbsolute.x + width / 2,
      y: node.internals.positionAbsolute.y + height / 2, radius: Math.min(width, height) / 2 }
  }
  const route = sourceNode && targetNode
    ? routeEdge(circle(sourceNode), circle(targetNode), source === target, !!data?.curved, data?.obstacles, preferredSide.current)
    : null
  useEffect(() => { if (route?.side) preferredSide.current = route.side }, [route?.side])
  if (!route || !sourceNode || !targetNode) return null
  const rawColor = data?.color ?? String(style?.stroke ?? '#9292a0')
  const color = data?.traced ? 'var(--success)' : inkColor(rawColor)
  const emphasized = data?.emphasized || selected || data?.traced
  const opacity = data?.dimmed ? 0.18 : data?.faded ? 0.3 : 1
  const caption = label
  const multiline = typeof caption === 'string' && caption.includes('\n')
  const points = [route.start, ...route.controls, route.end]
  while (points.length > 1) {
    for (let i = 0; i < points.length - 1; i++) points[i] = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 }
    points.pop()
  }
  const labelPoint = points[0]
  return <>
    <defs><marker id={markerId} viewBox="0 0 10 10" refX="10" refY="5"
      markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto" overflow="visible">
      <path d="M 0 0 L 10 5 L 0 10 Z" style={{ fill: color }} stroke="none" />
    </marker></defs>
    <BaseEdge id={id} path={route.path} markerEnd={`url(#${markerId})`}
      style={{ ...style, stroke: color, opacity, strokeWidth: emphasized || data?.animating ? 3.5 : 2.2 }} interactionWidth={24} />
    {data?.animating && <EdgeLabelRenderer><div key={data.animatingTick} className="edge-pulse" style={{
      transform: `translate(-50%, -50%) translate(${labelPoint.x}px,${labelPoint.y}px)`, color,
    }} aria-hidden="true" /></EdgeLabelRenderer>}
    {caption != null && <EdgeLabelRenderer><div className={`edge-label ${multiline ? 'is-multiline' : ''} ${data?.dimmed ? 'is-dimmed' : ''}`} style={{
      '--edge-color': color, '--edge-raw': rawColor, zIndex: data?.focused ? 20 : 1,
      // A tall caption on a self-loop grows upward from the top of the loop instead of covering the state.
      transform: `translate(-50%, ${multiline && source === target ? 'calc(-100% + 10px)' : '-50%'}) translate(${labelPoint.x}px,${labelPoint.y}px)`
    } as CSSProperties}>{caption}</div></EdgeLabelRenderer>}
    {route.blocked && <EdgeLabelRenderer><div className="edge-route-warning" style={{ transform: `translate(-50%, 16px) translate(${labelPoint.x}px,${labelPoint.y}px)` }}>Move a state to clear this path</div></EdgeLabelRenderer>}
    {selected && !data?.editingDisabled && <EdgeLabelRenderer><div className="transition-editor-anchor" style={{
      transform: `translate(-50%, 12px) translate(${route.label.x}px,${route.label.y}px)`
    }}><TransitionEditor edgeId={id} value={transitionSymbols({ data, label })}
      heading={`${String(sourceNode.data.label)} → ${String(targetNode.data.label)}`} /></div></EdgeLabelRenderer>}
  </>
}
const nodeTypes = { state: StateNode, start: StateNode, accept: StateNode }
const edgeTypes = { routed: RoutedEdge }

/** Below this width the components panel floats over the canvas instead of sitting beside it. Matches globals.css. */
const NARROW_QUERY = '(max-width: 760px)'
const HINT_KEY = 'automata-lab.canvas-hint.v1'
const MINIMAP_KEY = 'automata-lab.minimap.v1'

function PaletteItem({ category, title, subtitle, onDragStart, onClick }: {
  category: StateCategory; title: string; subtitle: string;
  onDragStart: (event: React.DragEvent, categoryId: string) => void; onClick?: () => void
}) {
  const kind = category.kind
  return <button className="palette-item" draggable onClick={onClick}
    onDragStart={event => onDragStart(event, category.id)} type="button">
    <span className={`palette-icon palette-icon-${kind}`}>{kind === 'start' ? '→' : kind === 'accept' ? '◎' : '○'}</span>
    <span className="palette-copy"><strong title={title}>{title}</strong><small>{subtitle}</small></span>
    <span className="drag-grip" aria-hidden="true"><GripVertical size={15} /></span>
  </button>
}

function ConnectionPreview({ sourcePoint, pointer, color }: { color: string; sourcePoint: { x: number; y: number }; pointer: { x: number; y: number } }) {
  const [path] = getBezierPath({ sourceX: sourcePoint.x, sourceY: sourcePoint.y, sourcePosition: Position.Right, targetX: pointer.x, targetY: pointer.y, targetPosition: Position.Left, curvature: 0.25 })
  return <svg style={{ '--state-color': inkColor(color) } as CSSProperties} className="connection-preview" aria-hidden="true"><defs><marker id="preview-arrow" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" style={{ fill: inkColor(color) }} /></marker></defs><path d={path} markerEnd="url(#preview-arrow)" /></svg>
}

function graphToFlow(graph: AutomatonGraph): { nodes: AutomataNode[]; edges: Edge[] } {
  return {
    nodes: graph.states.map(state => ({
      id: state.id,
      type: state.kind,
      position: state.position,
      data: { label: state.label, kind: state.kind, color: state.color, accepting: state.accepting },
    })),
    edges: graph.transitions.map(transition => withTransitionSymbols({
      id: transition.id,
      source: transition.source,
      target: transition.target,
      type: 'routed',
      data: {},
      style: edgeStyle,
      markerEnd: edgeMarker,
    } as Edge, transition.symbols)),
  }
}

// A new Turing machine tab starts with Sipser's M₁ for w#w, the first machine in chapter 3.
const tmInitial = graphToFlow(tmExamples[0].graph)

function savedToFlow(saved: SavedEditor): { nodes: AutomataNode[]; edges: Edge[] } {
  return {
    nodes: saved.nodes.map(node => ({
      id: node.id,
      type: node.data.kind,
      position: node.position,
      data: { label: node.data.label, kind: node.data.kind, color: node.data.color, accepting: node.data.accepting },
    })),
    edges: saved.edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'routed',
      data: { symbols: edge.symbols },
      label: edge.symbols.length ? edge.symbols.join(', ') : '∅',
      style: edgeStyle,
      markerEnd: edgeMarker,
    })),
  }
}

function defaultEdgeSymbols(mode: AutomatonMode, source: string, alphabet: string[], current: Edge[]): string[] {
  if (mode === 'nfa') return ['ε']
  if (mode === 'pda') return ['ε,ε→ε']
  if (mode === 'tm') return []
  const first = alphabet[0]
  if (!first) return []
  return current.some(edge => edge.source === source && transitionSymbols(edge).includes(first)) ? [] : [first]
}

/** Floating strip over an NFA canvas: the set of current states after each character read so far. */
function SetPanel({ run, index, decided, labelOf, inputLength }: { run: SetRun; index: number; decided: boolean; labelOf: (id: string) => string; inputLength: number }) {
  // One line of sets that scrolls sideways, kept scrolled to the newest set.
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => { const list = listRef.current; if (list) list.scrollLeft = list.scrollWidth }, [index])
  const status = decided ? (run.accepted ? 'is-accept' : 'is-reject') : ''
  const setText = (frame: SetRun['frames'][number]) => frame.states.length
    ? <>{'{'}{frame.states.map((member, position) => <Fragment key={member.id}>{position > 0 && ', '}<span className={member.via === 'eps' ? 'is-eps' : ''}>{labelOf(member.id)}</span></Fragment>)}{'}'}</>
    : '∅'
  const consumed = run.frames[index].consumed
  return <div className="set-panel" aria-label="Current states" aria-live="polite">
    <p className="set-panel-head"><b>Current states</b> · {consumed === 0 ? 'start' : `read ${consumed} of ${inputLength}`}
      <span className="set-panel-legend"> · solid ring: reached by reading, dashed: by an ε-move</span></p>
    {index > 0 && <ol className="set-steps" ref={listRef} aria-label="Earlier sets">
      {run.frames.slice(0, index).map((frame, at) => <Fragment key={at}>
        {frame.symbol != null && <li className="set-symbol">{frame.symbol} →</li>}
        <li className="set-chip">{setText(frame)}</li>
      </Fragment>)}
      <li className="set-symbol">{run.frames[index].symbol} →</li>
    </ol>}
    {/* The current set gets its own line and wraps, so a set wider than the panel is still readable whole. */}
    <p className={`set-chip set-current ${status}`}>{setText(run.frames[index])}<span className="set-count"> · {run.frames[index].states.length} state{run.frames[index].states.length === 1 ? '' : 's'}</span></p>
  </div>
}

/** Floating panel over a PDA canvas: the stack after the current move, top first. */
function StackPanel({ step, index, total, inputLength }: { step: PdaStep | null; index: number; total: number; inputLength: number }) {
  const cells = step ? Array.from(step.stack) : []
  return <aside className="stack-panel" aria-label="Stack" aria-live="polite">
    <header><span>Stack</span>{step && <span className="stack-panel-move">Move {index} of {total - 1}</span>}</header>
    {step ? <>
      <p className="stack-panel-meta">{step.rule ? <code>{displayPdaRule(step.rule)}</code> : 'Start'} · read {step.consumed} of {inputLength}</p>
      <ol className="stack-cells">
        {cells.length ? cells.map((cell, position) => <li key={`${position}-${cells.length}`} className={position === 0 ? 'is-top' : ''}>{cell}</li>) : <li className="is-empty">empty</li>}
      </ol>
      <p className="stack-panel-foot">{cells.length ? `top ↑ · ${cells.length} symbol${cells.length === 1 ? '' : 's'}` : 'Nothing on the stack'}</p>
    </> : <p className="stack-panel-meta">Run a string to see the stack here.</p>}
  </aside>
}

/** Floating strip over a Turing machine canvas: the tape around the head after the current move. */
function TapePanel({ step, index, total, moves, stateLabel }: { step: TmStep | null; index: number; total: number; moves: number; stateLabel: string }) {
  const tape = step ? Array.from(step.tape) : []
  const head = step?.head ?? 0
  // A window of cells that keeps the head in view; the left end of the tape is a hard wall.
  const width = 17
  const first = Math.max(0, Math.min(head - 6, Math.max(tape.length, head + 1) - width + 4))
  const cells = Array.from({ length: width }, (_, offset) => first + offset)
  return <aside className="tape-panel" aria-label="Tape" aria-live="polite">
    <header><span>Tape</span>
      {step ? <span className="stack-panel-meta">State <b>{stateLabel}</b>{step.rule && <> · <code>{displayTmRule(step.rule)}</code></>}</span>
        : <span className="stack-panel-meta">Run a string to watch the head read and write the tape.</span>}
      {step && <span className="stack-panel-move">{index === 0 ? 'Start' : `Move ${index}${total > 1 ? ` of ${Math.max(total - 1, moves)}` : ''}`}</span>}</header>
    {step && <>
      <ol className={`tape-cells ${first === 0 ? 'starts-at-edge' : ''}`}>
        {cells.map(position => <li key={position} className={`${position === head ? 'is-head' : ''} ${(tape[position] ?? BLANK) === BLANK ? 'is-blank' : ''}`}>
          {tape[position] ?? BLANK}
        </li>)}
      </ol>
    </>}
  </aside>
}

/** Opens a new tab: an automaton tab from a graph, or a CFG tab from grammar text. */
export type OpenTab = (mode: TabMode, content?: AutomatonGraph | { grammar: string }, extras?: Parameters<typeof graphToSavedEditor>[2], title?: string) => void

/** Reads another tab's saved graph for Compare, or null if it can't be read. */
function peerGraph(tab: SavedTab): AutomatonGraph | null {
  if (tab.mode !== 'dfa' && tab.mode !== 'nfa') return null
  try {
    const raw = localStorage.getItem(tabStorageKey(tab.mode, tab.id))
    return raw === null ? null : savedEditorToGraph(readSavedEditor(raw, tab.mode))
  } catch { return null }
}

function AutomataLab({ mode, saveKey, tabTitle, onConvert, actions, peers, exercise, onSolved }: {
  mode: AutomatonMode; saveKey: string; tabTitle: string; onConvert: OpenTab; actions: WorkspaceActions
  /** The workspace's other DFA and NFA tabs, for Compare or combine. */
  peers: SavedTab[]
  exercise?: Exercise
  onSolved?: (exerciseId: string) => void
}) {
  const isDfa = mode === 'dfa'
  const isPda = mode === 'pda'
  const isTm = mode === 'tm'
  /** PDA and TM arrows carry rules rather than characters. */
  const hasRules = isPda || isTm
  const [testPanelOpen, setTestPanelOpen] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  // On a phone the canvas needs the width, so the components panel starts closed there.
  useEffect(() => { if (window.matchMedia(NARROW_QUERY).matches) setSidebarOpen(false) }, [])
  const [alphabetOpen, setAlphabetOpen] = useState(false)
  const [testString, setTestString] = useState('')
  const [convertError, setConvertError] = useState('')
  const testInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (testPanelOpen) testInputRef.current?.focus() }, [testPanelOpen])
  const [categories, setCategories] = useState<StateCategory[]>(builtInCategories)
  const [addingCategory, setAddingCategory] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [categoryKind, setCategoryKind] = useState<StateKind>('state')
  const nextIndices = useRef(new Map([['start', 1], ['q', isTm ? 1 : isDfa || isPda ? 2 : 4], ['accept', 1]]))
  const addCategory = (event: React.FormEvent) => {
    event.preventDefault()
    const name = categoryName.trim().normalize('NFC')
    if (!name) { setCategoryError('Enter a category name.'); return }
    if (['start', 'accept'].includes(name.toLowerCase())) {
      setCategoryError('Start and accept are reserved names.'); return
    }
    if (categories.some(category => category.name.toLowerCase() === name.toLowerCase())) {
      setCategoryError('This category already exists.'); return
    }
    const id = `category-${crypto.randomUUID()}`
    nextIndices.current.set(id, 0)
    setCategories(current => [...current, { id, name, kind: categoryKind }])
    setCategoryName(''); setCategoryError(''); setCategoryKind('state'); setAddingCategory(false)
  }
  const [nodes, setNodes, onNodesChange] = useNodesState<AutomataNode>(isDfa ? dfaInitialNodes : isPda ? pdaInitialNodes : isTm ? tmInitial.nodes : nfaInitialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(isDfa ? dfaInitialEdges : isPda ? pdaInitialEdges : isTm ? tmInitial.edges : nfaInitialEdges)
  const simulationStates = nodes.map(node => ({ id: node.id, label: node.data.label, start: node.data.kind === 'start', accepting: isAcceptingNode(node.data) }))
  const simulationTransitions = edges.map(edge => ({ source: edge.source, target: edge.target, symbols: transitionSymbols(edge) }))
  const simulationKey = JSON.stringify([simulationStates, simulationTransitions, testString])
  // A PDA or TM run also keeps its moves, so the stack or tape panel can show where it ended.
  type TestOutcome = { status: SimulationResult['status'] | Exclude<TmStatus, 'error'>; message: string; steps?: PdaStep[]; tmSteps?: TmStep[]; moves?: number }
  const [lastTest, setLastTest] = useState<{ key: string; result: TestOutcome } | null>(null)
  const testResult = lastTest?.key === simulationKey ? lastTest.result : null
  const ruleEdges = () => edges.map(edge => ({ id: edge.id, source: edge.source, target: edge.target, symbols: transitionSymbols(edge) }))
  const runPdaTest = () => runPda(simulationStates, ruleEdges(), testString)
  const runTmTest = (): TestOutcome => {
    const run = runTm(simulationStates, ruleEdges(), testString)
    return { status: run.status, message: run.message, tmSteps: run.steps, moves: run.moves }
  }
  const evaluate = (): TestOutcome => isPda ? runPdaTest() : isTm ? runTmTest() : simulateAutomaton(simulationStates, simulationTransitions, testString)
  const runTest = () => setLastTest({ key: simulationKey, result: evaluate() })
  const [symbols, setSymbols] = useState<string[]>(isTm ? tmExamples[0].graph.symbols : ['a', 'b'])
  // Animates the walk a legal test string takes through the graph: one frame per edge taken
  // (an ε-move is its own frame), state-by-state, trying one NFA branch at a time until an
  // accepting one is found or every branch has been shown. `tick` only exists so the pulse on a
  // revisited state/edge (e.g. a self-loop read twice) remounts and replays instead of no-opping.
  // A PDA has a single attempt (its accepting run, or the furthest a failing one got) and `pdaSteps`
  // carries the stack after each of its frames.
  const [animation, setAnimation] = useState<{ attempts: PathAttempt[]; attemptIndex: number; frameIndex: number; truncated: boolean; tick: number; pdaSteps: PdaStep[] | null; tmSteps?: TmStep[] } | null>(null)
  // The NFA animation: one frame per character, each the whole set of current states. `phase` moves
  // to 'path' once the run is decided and accepted, to trace one accepting walk.
  const [setRun, setSetRun] = useState<{ run: SetRun; index: number; tick: number; phase: 'run' | 'path' } | null>(null)
  useEffect(() => { setLastTest(null); setAnimation(null); setSetRun(null) }, [simulationKey])
  useEffect(() => {
    if (!setRun || setRun.phase === 'path') return
    const last = setRun.index === setRun.run.frames.length - 1
    const timer = setTimeout(() => {
      if (!last) { setSetRun(current => current && { ...current, index: current.index + 1, tick: current.tick + 1 }); return }
      setLastTest({ key: simulationKey, result: evaluate() })
      if (setRun.run.accepted) setSetRun(current => current && { ...current, phase: 'path', tick: current.tick + 1 })
    }, last ? ANIM_FINAL_MS + 250 : SET_STEP_MS)
    return () => clearTimeout(timer)
    // Keyed on `setRun` alone, for the same reason as the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setRun])
  useEffect(() => {
    if (!animation) return
    const attempt = animation.attempts[animation.attemptIndex]
    if (!attempt) return
    const isLastFrameOfAttempt = animation.frameIndex === attempt.frames.length - 1
    const isLastAttempt = animation.attemptIndex === animation.attempts.length - 1
    const concluding = isLastFrameOfAttempt && (attempt.accepted || isLastAttempt)
    const delay = animation.tmSteps && !isLastFrameOfAttempt ? (attempt.frames.length > TM_FAST_AFTER ? TM_FAST_STEP_MS : TM_STEP_MS)
      : attempt.accepted || isLastAttempt ? ANIM_FINAL_MS : ANIM_STEP_MS
    const timer = setTimeout(() => {
      if (concluding) {
        const result = evaluate()
        // No popup — the status badge and the line below the input already say Accepted/Rejected;
        // the truncation caveat (if any) is folded into that same line instead of its own dialog.
        const message = `${result.message}${animation.truncated ? ` (stopped after ${animation.attempts.length} path(s) without finding an accepting one — there may be more.)` : ''}`
        setLastTest({ key: simulationKey, result: { ...result, message } })
        return
      }
      setAnimation(current => {
        if (!current) return current
        const currentAttempt = current.attempts[current.attemptIndex]
        return current.frameIndex + 1 < currentAttempt.frames.length
          ? { ...current, frameIndex: current.frameIndex + 1, tick: current.tick + 1 }
          : { ...current, attemptIndex: current.attemptIndex + 1, frameIndex: 0, tick: current.tick + 1 }
      })
    }, delay)
    return () => clearTimeout(timer)
    // Deliberately keyed on `animation` alone: simulationStates/simulationTransitions are fresh
    // array literals every render, so including them (or testString/simulationKey, which are
    // derived from them) would re-fire this effect on every unrelated render — rescheduling the
    // "concluding" timeout forever and reopening the dialog in a loop that no Cancel/OK can escape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animation])
  const runAnimatedTest = useCallback(() => {
    const starts = nodes.filter(node => node.data.kind === 'start')
    const everyCharDeclared = Array.from(testString).every(character => symbols.includes(character))
    setSetRun(null)
    if (starts.length !== 1 || !everyCharDeclared) { runTest(); return } // let the plain simulator's own error/reject messages handle it
    if (isPda) {
      const run = runPdaTest()
      if (run.status === 'error' || !run.steps.length) { runTest(); return }
      setAnimation({ attempts: [{ frames: run.steps.map(step => ({ edgeId: step.edgeId, stateId: step.stateId })), accepted: run.status === 'accepted' }],
        attemptIndex: 0, frameIndex: 0, truncated: false, tick: 0, pdaSteps: run.steps })
      return
    }
    if (isTm) {
      const run = runTmTest()
      if (run.status === 'error' || !run.tmSteps?.length) { runTest(); return }
      setAnimation({ attempts: [{ frames: run.tmSteps.map(step => ({ edgeId: step.edgeId, stateId: step.stateId })), accepted: run.status === 'accepted' }],
        attemptIndex: 0, frameIndex: 0, truncated: false, tick: 0, pdaSteps: null, tmSteps: run.tmSteps })
      return
    }
    const startNode = starts[0]
    const simpleStates = nodes.map(node => ({ id: node.id, accepting: isAcceptingNode(node.data) }))
    const simpleEdges = edges.map(edge => ({ id: edge.id, source: edge.source, target: edge.target, symbols: transitionSymbols(edge) }))
    if (!isDfa) {
      // An NFA lights its whole set of current states per character instead of one branch at a time.
      setAnimation(null)
      setLastTest(null)
      setSetRun({ run: nfaSetFrames(simpleStates, simpleEdges, startNode.id, testString), index: 0, tick: 0, phase: 'run' })
      return
    }
    const { attempts, truncated } = findAnimatedPaths(simpleStates, simpleEdges, startNode.id, testString)
    if (!attempts.length) { runTest(); return }
    setAnimation({ attempts, attemptIndex: 0, frameIndex: 0, truncated, tick: 0, pdaSteps: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, testString, symbols, isPda, isTm, isDfa])
  const activeAttempt = animation ? animation.attempts[animation.attemptIndex] : null
  const activeFrame = activeAttempt ? activeAttempt.frames[animation!.frameIndex] : null
  const activeKind: 'active' | 'accept' | 'reject' | null = !activeFrame || !animation ? null
    : animation.frameIndex !== activeAttempt!.frames.length - 1 ? 'active'
    : activeAttempt!.accepted ? 'accept'
    : animation.attemptIndex === animation.attempts.length - 1 ? 'reject'
    : 'active'
  const setFrame = setRun ? setRun.run.frames[setRun.index] : null
  const setTrace = setRun?.phase === 'path' ? setRun.run.path : null
  const setKinds = new Map<string, { kind: NonNullable<AutomataNodeData['animating']>; eps: boolean }>()
  if (setRun && setFrame) {
    const acceptingIds = new Set(nodes.filter(node => isAcceptingNode(node.data)).map(node => node.id))
    if (setTrace) {
      setTrace.stateIds.forEach(id => setKinds.set(id, { kind: 'path', eps: false }))
      setKinds.set(setTrace.stateIds[setTrace.stateIds.length - 1], { kind: 'accept', eps: false })
    } else {
      const final = setRun.index === setRun.run.frames.length - 1
      for (const id of setFrame.dead) setKinds.set(id, { kind: 'dead', eps: false })
      for (const member of setFrame.states) {
        const hit = acceptingIds.has(member.id)
        setKinds.set(member.id, { eps: member.via === 'eps',
          kind: final ? (setRun.run.accepted ? (hit ? 'accept' : 'set') : 'reject') : hit ? 'hit' : 'set' })
      }
    }
  }
  // The stack panel follows the animation frame by frame, and otherwise shows where the last run ended.
  const stackSteps = isPda ? animation?.pdaSteps ?? testResult?.steps ?? null : null
  const stackIndex = animation?.pdaSteps ? animation.frameIndex : (stackSteps?.length ?? 0) - 1
  const stackStep = stackSteps?.[stackIndex] ?? null
  const tapeSteps = isTm ? animation?.tmSteps ?? testResult?.tmSteps ?? null : null
  const tapeIndex = animation?.tmSteps ? animation.frameIndex : (tapeSteps?.length ?? 0) - 1
  const tapeStep = tapeSteps?.[tapeIndex] ?? null
  const tapeMoves = animation?.tmSteps ? animation.tmSteps.length - 1 : testResult?.moves ?? 0
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [newSymbolDraft, setNewSymbolDraft] = useState('')
  const [storageReady, setStorageReady] = useState(false)
  const [storageBlocked, setStorageBlocked] = useState(false)
  const [saveStatus, setSaveStatus] = useState('Loading local graph…')
  const [saveAttempt, setSaveAttempt] = useState(0)
  // Bumped whenever an action replaces the whole graph in place (minimize, complete-with-sink) so a
  // brief flash can tell the user "the layout just got rebuilt" instead of it silently snapping.
  const [reshapeTick, setReshapeTick] = useState(0)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(saveKey)
      if (raw !== null) {
        const saved = readSavedEditor(raw, mode)
        const flow = savedToFlow(saved)
        setNodes(flow.nodes)
        setEdges(flow.edges)
        setCategories(saved.categories)
        nextIndices.current = new Map(saved.nextIndices)
        setSymbols(saved.symbols)
        setTestString(saved.testString)
      }
    } catch {
      setStorageBlocked(true)
      setSaveStatus('Could not restore local graph. Existing save has not been overwritten.')
    }
    setStorageReady(true)
  }, [saveKey, mode, setNodes, setEdges])
  const savedEditor: SavedEditor = {
    version: 2,
    mode,
    nodes: nodes.map(node => ({ id: node.id, type: node.data.kind, position: node.position,
      data: { label: node.data.label, kind: node.data.kind, color: sourceColor(node), ...(node.data.kind === 'start' && node.data.accepting ? { accepting: true as const } : {}) } })),
    edges: edges.map(edge => ({ id: edge.id, source: edge.source, target: edge.target, symbols: transitionSymbols(edge) })),
    categories, nextIndices: [...nextIndices.current], symbols, testString,
  }
  const savedJson = JSON.stringify(savedEditor)
  useEffect(() => {
    if (!storageReady || storageBlocked) return
    try {
      localStorage.setItem(saveKey, savedJson)
      setSaveStatus('Saved in this browser')
    } catch {
      setSaveStatus('Could not save. Keep this tab open and retry.')
    }
  }, [savedJson, storageReady, storageBlocked, saveAttempt, saveKey])
  const graph = useMemo(() => graphFromEditor(nodes, edges, symbols), [nodes, edges, symbols])
  const conflicts = useMemo(() => symbolConflicts(graph), [graph])
  const missing = useMemo(() => missingDfaTransitions(graph), [graph])
  const epsilonCount = useMemo(() => countEpsilonEdges(graph), [graph])
  const tmClashes = useMemo(() => isTm ? tmConflicts(graph) : [], [isTm, graph])
  useEffect(() => { setConvertError('') }, [savedJson])
  const assignSymbol = useCallback((edgeId: string, symbol: string) => {
    if (mode === 'dfa') {
      const message = dfaAssignError(graphFromEditor(nodes, edges, symbols), edgeId, symbol)
      if (message) return message
    }
    if (mode === 'pda') {
      const rule = parsePdaRule(symbol)
      if (!rule) return 'That is not a valid rule.'
      if (rule.input && !symbols.includes(rule.input)) setSymbols(current => current.includes(rule.input) ? current : [...current, rule.input])
    }
    if (mode === 'tm') {
      const rule = parseTmRule(symbol)
      if (!rule) return 'That is not a valid rule.'
      const edge = edges.find(item => item.id === edgeId)
      const adding = !!edge && !transitionSymbols(edge).includes(symbol)
      const clash = adding && edges.some(item => item.source === edge.source && transitionSymbols(item).some(raw => parseTmRule(raw)?.read === rule.read))
      if (clash) return `This state already has a rule that reads ${rule.read}. A Turing machine here is deterministic, so remove that one first.`
    }
    setEdges(current => current.map(edge => {
      if (edge.id !== edgeId) return edge
      const selected = transitionSymbols(edge)
      return withTransitionSymbols(edge, selected.includes(symbol) ? selected.filter(item => item !== symbol) : [...selected, symbol])
    }))
    return null
  }, [mode, nodes, edges, symbols, setEdges])
  const removeEdge = useCallback((edgeId: string) => {
    setEdges(current => current.filter(edge => edge.id !== edgeId))
  }, [setEdges])
  const addSymbol = useCallback((symbol: string) => {
    if (Array.from(symbol).length !== 1 || !symbol.trim()) return 'Enter exactly one character.'
    if (symbol === 'ε') return mode === 'dfa' ? 'DFA transitions cannot use ε. Switch to the NFA lab for empty moves.'
      : mode === 'pda' ? 'ε is always available: leave read, pop or push blank in a rule.'
      : mode === 'tm' ? 'A Turing machine has no ε-moves. Every rule reads one tape symbol.' : 'ε is already available and cannot be changed.'
    if (mode === 'tm' && (symbol === BLANK || symbol === '_')) return 'The blank ⊔ is on the tape already and cannot be part of the input alphabet.'
    if (symbols.includes(symbol)) return 'This character already exists.'
    setSymbols(current => current.includes(symbol) ? current : [...current, symbol])
    return null
  }, [mode, symbols])
  // On a PDA arrow the "symbols" are rules, so removing a character drops every rule that reads it.
  // A TM rule reads tape symbols, which may still be written by other rules, so a TM keeps its rules.
  const usesSymbol = useCallback((item: string, symbol: string) => mode === 'pda' ? parsePdaRule(item)?.input === symbol : mode === 'tm' ? false : item === symbol, [mode])
  const removeSymbol = useCallback((symbol: string) => {
    if (symbol === 'ε') return
    setSymbols(current => current.filter(item => item !== symbol))
    setEdges(current => current.map(edge => {
      const selected = transitionSymbols(edge)
      return selected.some(item => usesSymbol(item, symbol)) ? withTransitionSymbols(edge, selected.filter(item => !usesSymbol(item, symbol))) : edge
    }))
  }, [setEdges, usesSymbol])
  // Removing a character already in use clears it from every transition that has it (see removeSymbol
  // above) — ask first so that isn't a surprise; an unused character is removed with no prompt.
  const confirmRemoveSymbol = useCallback((symbol: string) => {
    const inUse = graph.transitions.some(transition => transition.symbols.some(item => usesSymbol(item, symbol)))
    if (!inUse) { removeSymbol(symbol); return }
    setDialog({
      kind: 'confirm', title: 'Remove this character?', confirmLabel: 'Remove',
      message: isPda
        ? `At least one rule reads "${symbol}". Removing it deletes every rule that reads it.`
        : `"${symbol}" is used on at least one transition. Removing it will clear it from every transition that uses it, and those may need to be reassigned.`,
      onConfirm: () => removeSymbol(symbol),
    })
  }, [graph, removeSymbol, usesSymbol, isPda])
  // Per symbol, for a DFA: how many states already have an outgoing transition for it, out of all states.
  const symbolUsage = useMemo(() => {
    const totalStates = graph.states.length
    const usage = new Map<string, 'unused' | 'partial' | 'full'>()
    for (const symbol of symbols) {
      const missingCount = missing.filter(item => item.symbol === symbol).length
      usage.set(symbol, missingCount === totalStates ? 'unused' : missingCount === 0 ? 'full' : 'partial')
    }
    return usage
  }, [symbols, missing, graph])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [connectingId, setConnectingId] = useState<string | null>(null)
  // The canvas hint can be dismissed for good, and the minimap folded away; both are remembered per browser.
  const [hintOpen, setHintOpen] = useState(false)
  const [minimapOpen, setMinimapOpen] = useState(true)
  useEffect(() => {
    try {
      setHintOpen(localStorage.getItem(HINT_KEY) !== 'dismissed')
      setMinimapOpen(localStorage.getItem(MINIMAP_KEY) !== 'hidden')
    } catch { setHintOpen(true) }
  }, [])
  const dismissHint = () => { setHintOpen(false); try { localStorage.setItem(HINT_KEY, 'dismissed') } catch { /* this page only */ } }
  const setMinimapOpenSaved = (open: boolean) => {
    setMinimapOpen(open)
    try { if (open) localStorage.removeItem(MINIMAP_KEY); else localStorage.setItem(MINIMAP_KEY, 'hidden') } catch { /* this page only */ }
  }
  const [pointer, setPointer] = useState({ x: 0, y: 0 })
  const reactFlowWrapper = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const suppressEdgeHoverId = useRef<string | null>(null)
  const [draggingState, setDraggingState] = useState(false)
  const [overDeleteArea, setOverDeleteArea] = useState(false)
  const { screenToFlowPosition, flowToScreenPosition } = useReactFlow()
  const nodeCounts = useMemo(() => ({ start: nodes.filter((node) => node.data.kind === 'start').length, state: nodes.filter((node) => node.data.kind === 'state').length, accept: nodes.filter((node) => isAcceptingNode(node.data)).length }), [nodes])
  const connectingNode = nodes.find((node) => node.id === connectingId)
  const focusedEdge = connectingId ? undefined : edges.find(edge => edge.selected) ?? edges.find(edge => edge.id === hoveredEdgeId)
  const focusedNodeId = connectingId || focusedEdge ? null : hoveredNodeId
  const routedEdges = useMemo(() => edges.map((edge) => {
    const reversePair = edges.some(other => other.id !== edge.id && other.source === edge.target && other.target === edge.source)
    const focused = focusedEdge?.id === edge.id
    const emphasized = focused || focusedNodeId === edge.source
    const dimmed = !!(focusedEdge || focusedNodeId) && !emphasized
    return { ...edge, type: 'routed', zIndex: emphasized ? 5 : 0, label: isPda ? pdaEdgeCaption(transitionSymbols(edge)) : isTm ? tmEdgeCaption(transitionSymbols(edge)) : edge.label,
      data: { ...edge.data, editingDisabled: !!connectingId, obstacles: nodes.filter(node => node.id !== edge.source && node.id !== edge.target).map(node => {
        const width = node.measured?.width ?? 74, height = node.measured?.height ?? 74
        return { x: node.position.x + width/2, y: node.position.y + height/2, radius: Math.max(width,height)/2 }
      }), curved: reversePair, color: sourceColor(nodes.find(node => node.id === edge.source) ?? { id: edge.source }),
        focused, emphasized, dimmed, animatingTick: animation?.tick ?? setRun?.tick,
        animating: !!activeFrame && edge.id === activeFrame.edgeId || !setTrace && !!setFrame?.edgeIds.includes(edge.id),
        traced: !!setTrace?.edgeIds.includes(edge.id),
        faded: !!setRun && !dimmed && (setTrace ? !setTrace.edgeIds.includes(edge.id) : !setFrame?.edgeIds.includes(edge.id)) } }
  }), [edges, nodes, focusedEdge, focusedNodeId, connectingId, activeFrame, animation, isPda, isTm, setRun, setFrame, setTrace])

  // A PDA self-loop with many rules stacks a tall caption above its state, which fitView doesn't
  // measure, so leave room for the tallest one at the top of the initial view.
  const tallestLoop = hasRules ? Math.max(0, ...edges.filter(edge => edge.source === edge.target).map(edge => transitionSymbols(edge).length)) : 0
  // A Turing machine's tape strip sits across the top of the canvas, so its graph starts below it.
  const fitViewOptions = useMemo(() => ({ maxZoom: 1, padding: isTm ? { top: `${120 + tallestLoop * 16}px` as const, x: 0.12, bottom: '64px' as const }
    : tallestLoop > 1 ? { top: `${110 + tallestLoop * 18}px` as const, x: 0.35, bottom: 0.35 } : 0.35 }), [tallestLoop, isTm])

  const applyNewEdge = useCallback((connection: Connection, current: Edge[], id?: string) => {
    const nextSymbols = defaultEdgeSymbols(mode, connection.source ?? '', symbols, current)
    return addEdge({
      ...connection,
      ...(id ? { id } : {}),
      type: 'routed',
      data: { symbols: nextSymbols },
      label: nextSymbols.length ? nextSymbols.join(', ') : '∅',
      style: edgeStyle,
      markerEnd: edgeMarker,
    }, current)
  }, [mode, symbols])
  const onConnect = useCallback((connection: Connection) => setEdges(current => applyNewEdge(connection, current)), [applyNewEdge, setEdges])
  const onDragStart = useCallback((event: React.DragEvent, categoryId: string) => {
    event.dataTransfer.setData('application/automata-node', categoryId)
    event.dataTransfer.effectAllowed = 'copy'
  }, [])
  const addStateAt = useCallback((categoryId: string, point: { x: number; y: number }) => {
    const category = categories.find(item => item.id === categoryId)
    if (!category) return
    const position = screenToFlowPosition(point)
    let index = nextIndices.current.get(category.id) ?? 0
    while (nodes.some(node => node.data.label === indexedLabel(category.name, index))) index++
    nextIndices.current.set(category.id, index + 1)
    const color = pickLeastUsedColor(nodes.map(node => sourceColor(node)))
    const newNode: AutomataNode = { id: crypto.randomUUID(), type: category.kind,
      position: { x: position.x - 37, y: position.y - 37 },
      data: { label: indexedLabel(category.name, index), kind: category.kind, color } }
    setNodes(current => current.concat(newNode))
  }, [categories, nodes, screenToFlowPosition, setNodes])
  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    addStateAt(event.dataTransfer.getData('application/automata-node'), { x: event.clientX, y: event.clientY })
  }, [addStateAt])
  // Tapping a component adds it near the middle of the canvas: phones can't drag, and it helps keyboard users too.
  const onPaletteTap = useCallback((categoryId: string) => {
    const bounds = reactFlowWrapper.current?.getBoundingClientRect()
    if (!bounds) return
    // Walk outward from the middle (in canvas units, so zoom doesn't matter) until a spot is clear
    // of the states already there and still on screen.
    const centers = nodes.map(node => ({ x: node.position.x + 37, y: node.position.y + 37 }))
    const middle = screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 })
    const gap = 150
    // If the visible canvas is full, fall back to the on-screen spot farthest from every state, so
    // states added one after another never land exactly on top of each other.
    const clearance = (point: { x: number; y: number }) => Math.min(Infinity, ...centers.map(center => Math.hypot(center.x - point.x, center.y - point.y)))
    let spot = flowToScreenPosition(middle), best = -1
    search: for (let ring = 0; ring < 8; ring++) {
      for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
        for (const step of [gap, gap / 2]) {
          const candidate = { x: middle.x + dx * step, y: middle.y + dy * step * 0.8 }
          const onScreen = flowToScreenPosition(candidate)
          const visible = onScreen.x > bounds.left + 40 && onScreen.x < bounds.right - 40 && onScreen.y > bounds.top + 40 && onScreen.y < bounds.bottom - 40
          if (!visible) continue
          const room = clearance(candidate)
          if (room > gap * 0.75) { spot = onScreen; break search }
          if (room > best) { best = room; spot = onScreen }
        }
      }
    }
    addStateAt(categoryId, spot)
    if (window.matchMedia(NARROW_QUERY).matches) setSidebarOpen(false)
  }, [addStateAt, nodes, flowToScreenPosition, screenToFlowPosition])

  const cancelConnection = useCallback(() => setConnectingId(null), [])
  const exitTransitionFocus = useCallback((edgeId?: string) => {
    if (edgeId) suppressEdgeHoverId.current = edgeId
    cancelConnection()
    setSelectedId(null)
    setHoveredNodeId(null)
    setHoveredEdgeId(null)
    setEdges(current => current.map(edge => ({ ...edge, selected: false })))
  }, [cancelConnection, setEdges])
  const closeTransitionEditor = useCallback((edgeId: string) => {
    exitTransitionFocus(edgeId)
  }, [exitTransitionFocus])
  const onEdgeMouseEnter = useCallback((_: React.MouseEvent, edge: Edge) => {
    if (edge.id === suppressEdgeHoverId.current) return
    setHoveredEdgeId(edge.id)
  }, [])
  const onEdgeMouseLeave = useCallback(() => {
    suppressEdgeHoverId.current = null
    setHoveredEdgeId(null)
  }, [])
  const transitionActions = useMemo(() => ({ mode, symbols, assign: assignSymbol, removeEdge, closeTransitionEditor, addSymbol, removeSymbol }),
    [mode, symbols, assignSymbol, removeEdge, closeTransitionEditor, addSymbol, removeSymbol])
  const finishConnection = useCallback((targetId: string) => {
    if (!connectingId) return
    setEdges(current => applyNewEdge({ source: connectingId, target: targetId, sourceHandle: null, targetHandle: null }, current, `e-${connectingId}-${targetId}-${Date.now()}`))
    setConnectingId(null)
    setSelectedId(targetId)
  }, [connectingId, applyNewEdge, setEdges])
  const onNodeClick = useCallback((event: React.MouseEvent, node: AutomataNode) => {
    event.stopPropagation()
    if (connectingId) { finishConnection(node.id); return }
    const bounds = reactFlowWrapper.current?.getBoundingClientRect()
    if (bounds) setPointer({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })
    setEdges(current => current.map(edge => ({ ...edge, selected: false })))
    setSelectedId(node.id)
    setConnectingId(node.id)
  }, [connectingId, finishConnection, setEdges])
  const onNodeDragStart = useCallback((_: MouseEvent | TouchEvent, node: AutomataNode) => {
    cancelConnection()
    setDraggingState(true)
    setOverDeleteArea(false)
    // Moving a state is not choosing it: the selection tile appears only on a click.
    setSelectedId(null)
    setEdges(current => current.map(edge => ({ ...edge, selected: false })))
  }, [cancelConnection, setEdges])
  const isOverSidebar = useCallback((event: MouseEvent | TouchEvent) => {
    const bounds = sidebarRef.current?.getBoundingClientRect()
    const point = 'changedTouches' in event ? event.changedTouches[0] : event
    return !!bounds && !!point && point.clientX >= bounds.left && point.clientX < bounds.right
      && point.clientY >= bounds.top && point.clientY < bounds.bottom
  }, [])
  const onNodeDrag = useCallback((event: MouseEvent | TouchEvent) => {
    setOverDeleteArea(isOverSidebar(event))
  }, [isOverSidebar])
  const onNodeDragStop = useCallback((event: MouseEvent | TouchEvent, node: AutomataNode) => {
    setDraggingState(false)
    setOverDeleteArea(false)
    if (event.type === 'touchcancel' || !isOverSidebar(event)) return
    setNodes(current => current.filter(item => item.id !== node.id))
    setEdges(current => current.filter(edge => edge.source !== node.id && edge.target !== node.id))
    setSelectedId(current => current === node.id ? null : current)
    setHoveredNodeId(current => current === node.id ? null : current)
    cancelConnection()
  }, [isOverSidebar, setNodes, setEdges, cancelConnection])
  const onPaneClick = useCallback(() => {
    cancelConnection()
    setSelectedId(null)
    setEdges(current => current.map(edge => ({ ...edge, selected: false })))
  }, [cancelConnection, setEdges])
  const onEdgeClick = useCallback((_: React.MouseEvent, clickedEdge: Edge) => {
    cancelConnection()
    setSelectedId(null)
    setEdges(current => current.map(edge => ({ ...edge, selected: edge.id === clickedEdge.id })))
  }, [cancelConnection, setEdges])
  const onPaneMouseMove = useCallback((event: React.MouseEvent) => { if (!connectingId || !reactFlowWrapper.current) return; const bounds = reactFlowWrapper.current.getBoundingClientRect(); setPointer({ x: event.clientX - bounds.left, y: event.clientY - bounds.top }) }, [connectingId])
  const previewSourcePoint = connectingNode && reactFlowWrapper.current ? (() => { const bounds = reactFlowWrapper.current.getBoundingClientRect(); const point = flowToScreenPosition({ x: connectingNode.position.x + 37, y: connectingNode.position.y + 37 }); return { x: point.x - bounds.left, y: point.y - bounds.top } })() : null
  useEffect(() => { const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { exitTransitionFocus(); setRegexPopoverOpen(false); setDialog(null) } }; window.addEventListener('keydown', onEscape); return () => window.removeEventListener('keydown', onEscape) }, [exitTransitionFocus])
  const onKeyDown = useCallback((event: React.KeyboardEvent) => { if (event.key === 'Escape' && connectingId) cancelConnection() }, [cancelConnection, connectingId])
  const deleteNode = useCallback((nodeId: string) => {
    cancelConnection()
    setNodes(current => current.filter(node => node.id !== nodeId))
    setEdges(current => current.filter(edge => edge.source !== nodeId && edge.target !== nodeId))
    setSelectedId(current => current === nodeId ? null : current)
  }, [setNodes, setEdges, cancelConnection])
  const onNodesDelete = useCallback((deleted: AutomataNode[]) => {
    const ids = new Set(deleted.map(node => node.id))
    setConnectingId(current => current && ids.has(current) ? null : current)
    setSelectedId(current => current && ids.has(current) ? null : current)
  }, [])
  const renameNode = useCallback((nodeId: string) => {
    const node = nodes.find(item => item.id === nodeId)
    if (!node) return
    setDialog({
      kind: 'prompt', title: 'Rename state', initialValue: node.data.label, confirmLabel: 'Rename',
      onConfirm: label => setNodes(current => current.map(item => item.id === nodeId ? { ...item, data: { ...item.data, label } } : item)),
    })
  }, [nodes, setNodes])
  // Change what a state is without touching its transitions, so a wrong kind doesn't mean redrawing every arrow.
  const toggleAccepting = useCallback((nodeId: string) => {
    setNodes(current => current.map(node => {
      if (node.id !== nodeId) return node
      if (node.data.kind === 'start') return { ...node, data: { ...node.data, accepting: !node.data.accepting } }
      const kind: StateKind = node.data.kind === 'accept' ? 'state' : 'accept'
      return { ...node, type: kind, data: { ...node.data, kind } }
    }))
  }, [setNodes])
  const makeStart = useCallback((nodeId: string) => {
    setNodes(current => current.map(node => {
      const accepting = isAcceptingNode(node.data)
      if (node.id === nodeId) return { ...node, type: 'start', data: { ...node.data, kind: 'start' as const, accepting: accepting || undefined } }
      if (node.data.kind !== 'start') return node
      // The old start keeps whether it accepted.
      const kind: StateKind = accepting ? 'accept' : 'state'
      return { ...node, type: kind, data: { ...node.data, kind, accepting: undefined } }
    }))
  }, [setNodes])
  const toggleStartAccepting = useCallback(() => {
    if (!selectedId) return
    setNodes(current => current.map(node => {
      if (node.id !== selectedId || node.data.kind !== 'start') return node
      return { ...node, data: { ...node.data, accepting: !node.data.accepting } }
    }))
  }, [selectedId, setNodes])
  const selectedStart = nodes.find(node => node.id === selectedId && node.data.kind === 'start')
  const completeSink = useCallback(() => {
    const completed = graphToFlow(completeWithSink(graphFromEditor(nodes, edges, symbols)))
    setNodes(completed.nodes)
    setEdges(completed.edges)
    setReshapeTick(tick => tick + 1)
  }, [nodes, edges, symbols, setNodes, setEdges])
  const convert = useCallback(() => {
    cancelConnection()
    const current = graphFromEditor(nodes, edges, symbols)
    if (mode === 'nfa') {
      const result = nfaToDfa(current)
      if (!result.ok) { setConvertError(result.message); return }
      onConvert('dfa', result.graph, { testString }, `Converted from ${tabTitle}`)
      return
    }
    onConvert('nfa', copyAsNfa(current), { categories, nextIndices: [...nextIndices.current], testString }, `Converted from ${tabTitle}`)
  }, [cancelConnection, nodes, edges, symbols, mode, testString, categories, tabTitle, onConvert])

  const minimize = useCallback(() => {
    const result = minimizeDfa(graphFromEditor(nodes, edges, symbols))
    if (!result.ok) { setConvertError(result.message); return }
    const flow = graphToFlow(result.graph)
    setNodes(flow.nodes)
    setEdges(flow.edges)
    setReshapeTick(tick => tick + 1)
  }, [nodes, edges, symbols, setNodes, setEdges])

  const [toolDialog, setToolDialog] = useState<'compare' | 'regex' | null>(null)
  const complement = useCallback(() => {
    const result = complementAutomaton(graphFromEditor(nodes, edges, symbols))
    if (!result.ok) { setConvertError(result.message); return }
    onConvert('dfa', result.graph, { testString }, `Complement of ${tabTitle}`)
  }, [nodes, edges, symbols, testString, tabTitle, onConvert])
  const tryWord = useCallback((word: string) => {
    setTestString(word)
    setTestPanelOpen(true)
    requestAnimationFrame(() => testInputRef.current?.focus())
  }, [])

  // A practice tab's verdict belongs to the graph it was computed for, like a test result.
  const [exerciseCheck, setExerciseCheck] = useState<{ key: string; verdict: ExerciseVerdict } | null>(null)
  const exerciseKey = JSON.stringify([nodes.map(node => [node.id, node.data.kind, node.data.accepting]), edges.map(edge => [edge.source, edge.target, transitionSymbols(edge)]), symbols])
  const checkAnswer = useCallback(() => {
    if (!exercise) return
    cancelConnection()
    const verdict = checkExercise(exercise, graphFromEditor(nodes, edges, symbols))
    setExerciseCheck({ key: exerciseKey, verdict })
    if (verdict.status === 'correct') onSolved?.(exercise.id)
  }, [exercise, cancelConnection, nodes, edges, symbols, exerciseKey, onSolved])
  const exerciseVerdict = exerciseCheck?.key === exerciseKey ? exerciseCheck.verdict : null

  const loadExample = useCallback((example: AutomatonGraph) => {
    cancelConnection()
    const flow = graphToFlow(example)
    setNodes(flow.nodes)
    setEdges(flow.edges)
    setSymbols(example.symbols)
    nextIndices.current = new Map([['start', 1], ['q', 2], ['accept', 1], ...[...nextIndices.current].filter(([id]) => !['start', 'q', 'accept'].includes(id))])
    setReshapeTick(tick => tick + 1)
  }, [cancelConnection, setNodes, setEdges])

  const [regexPopoverOpen, setRegexPopoverOpen] = useState(false)
  const [regexInput, setRegexInput] = useState('')
  const [regexError, setRegexError] = useState('')
  const generateFromRegex = useCallback((event: React.FormEvent) => {
    event.preventDefault()
    const result = regexToNfa(regexInput)
    if (!result.ok) { setRegexError(result.message); return }
    setRegexError('')
    const flow = graphToFlow(result.graph)
    setNodes(flow.nodes)
    setEdges(flow.edges)
    setSymbols(result.graph.symbols)
    setRegexPopoverOpen(false)
  }, [regexInput, setNodes, setEdges])

  const exportJson = useCallback(() => downloadFile(`automata-lab-${mode}.json`, savedJson, 'application/json'), [savedJson, mode])
  const exportSvg = useCallback(() => downloadFile(`automata-lab-${mode}.svg`, graphToSvg(graph, undefined, isPda ? pdaEdgeCaption : isTm ? tmEdgeCaption : undefined), 'image/svg+xml'), [graph, mode, isPda, isTm])
  const exportTikz = useCallback(() => downloadFile(`automata-lab-${mode}.tex`, graphToTikz(graph, { pda: isPda, tm: isTm }), 'application/x-tex'), [graph, mode, isPda, isTm])
  // undefined: closed; null: open while the link is being made.
  const [sharing, setSharing] = useState<string | null | undefined>(undefined)
  const openShare = useCallback(() => {
    setSharing(null)
    shareUrl(JSON.parse(savedJson) as SavedEditor).then(setSharing, () => setSharing(undefined))
  }, [savedJson])
  const [importError, setImportError] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)
  const importJson = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const saved = readSavedEditor(String(reader.result), mode)
        const flow = savedToFlow(saved)
        setNodes(flow.nodes)
        setEdges(flow.edges)
        setCategories(saved.categories)
        nextIndices.current = new Map(saved.nextIndices)
        setSymbols(saved.symbols)
        setTestString(saved.testString)
        setImportError('')
      } catch {
        setImportError(`That file is not a valid saved ${mode.toUpperCase()} graph.`)
      }
    }
    reader.readAsText(file)
  }, [mode, setNodes, setEdges])

  // Undo/redo snapshots the graph shape (not the test string), debounced so a drag commits once.
  const graphJson = useMemo(() => JSON.stringify({
    nodes: savedEditor.nodes, edges: savedEditor.edges, categories: savedEditor.categories,
    nextIndices: savedEditor.nextIndices, symbols: savedEditor.symbols,
  }), [savedEditor])
  const historyRef = useRef<{ undo: string[]; redo: string[] }>({ undo: [], redo: [] })
  const previousGraphJsonRef = useRef(graphJson)
  const isRestoringRef = useRef(false)
  const wasStorageReadyRef = useRef(false)
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 })
  useEffect(() => {
    if (storageReady && !wasStorageReadyRef.current) {
      wasStorageReadyRef.current = true
      previousGraphJsonRef.current = graphJson
      return
    }
    if (!storageReady) return
    if (isRestoringRef.current) { isRestoringRef.current = false; previousGraphJsonRef.current = graphJson; return }
    const timer = setTimeout(() => {
      if (graphJson === previousGraphJsonRef.current) return
      const history = historyRef.current
      history.undo.push(previousGraphJsonRef.current)
      if (history.undo.length > 50) history.undo.shift()
      history.redo = []
      previousGraphJsonRef.current = graphJson
      setHistoryCounts({ undo: history.undo.length, redo: 0 })
    }, 400)
    return () => clearTimeout(timer)
  }, [graphJson, storageReady])
  const applySnapshot = useCallback((snapshot: { nodes: SavedEditor['nodes']; edges: SavedEditor['edges']; categories: SavedEditor['categories']; nextIndices: SavedEditor['nextIndices']; symbols: string[] }) => {
    isRestoringRef.current = true
    const flow = savedToFlow({ version: 2, mode, testString, ...snapshot })
    setNodes(flow.nodes)
    setEdges(flow.edges)
    setCategories(snapshot.categories)
    nextIndices.current = new Map(snapshot.nextIndices)
    setSymbols(snapshot.symbols)
  }, [mode, testString, setNodes, setEdges])
  const undo = useCallback(() => {
    const history = historyRef.current
    if (!history.undo.length) return
    const previous = history.undo.pop()!
    history.redo.push(previousGraphJsonRef.current)
    previousGraphJsonRef.current = previous
    applySnapshot(JSON.parse(previous))
    setHistoryCounts({ undo: history.undo.length, redo: history.redo.length })
  }, [applySnapshot])
  const redo = useCallback(() => {
    const history = historyRef.current
    if (!history.redo.length) return
    const next = history.redo.pop()!
    history.undo.push(previousGraphJsonRef.current)
    previousGraphJsonRef.current = next
    applySnapshot(JSON.parse(next))
    setHistoryCounts({ undo: history.undo.length, redo: history.redo.length })
  }, [applySnapshot])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      event.preventDefault()
      if (event.shiftKey) redo(); else undo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  // A "standard" DFA: one start state, no ε/branching, and a transition for every (state, symbol).
  const isStandardDfa = useMemo(() => nodeCounts.start === 1 && isDfaShaped(graph) && missing.length === 0, [nodeCounts, graph, missing])
  // Fingerprint of just the automaton's behavior — states, their kind/label/accepting, and
  // transitions — used to remember that Run already passed on *this* graph, so the same "Valid
  // DFA" dialog doesn't repeat until something that actually changes behavior does. Position and
  // color are left out on purpose: dragging a state around the canvas shouldn't undo a pass.
  const graphSignature = useMemo(() => JSON.stringify({
    states: graph.states.map(state => ({ id: state.id, label: state.label, kind: state.kind, accepting: state.accepting })),
    transitions: graph.transitions.map(transition => ({ source: transition.source, target: transition.target, symbols: [...transition.symbols].sort() })),
    symbols: graph.symbols,
  }), [graph])
  const [validatedSignature, setValidatedSignature] = useState<string | null>(null)
  const testPassed = isDfa && validatedSignature === graphSignature
  // A pass is silent (the Validated pill turns Yes). A fail says what is wrong in a dialog, since
  // otherwise Validate and Run would look like they did nothing.
  const confirmDfaReady = useCallback(() => {
    if (!isStandardDfa) {
      const listed = (items: string[]) => items.length > 4 ? `${items.slice(0, 4).join('; ')}; and ${items.length - 4} more` : items.join('; ')
      const startProblem = nodeCounts.start === 0 ? 'There is no start state yet.' : nodeCounts.start > 1 ? `There are ${nodeCounts.start} start states; keep exactly one.` : ''
      const conflictLines = conflicts.map(item => item.symbol === 'ε' ? `${item.sourceLabel} has an ε-arrow` : `${item.sourceLabel} has ${item.targets.length} arrows for ${item.symbol}`)
      const missingLines = [...new Set(missing.map(item => item.source))].map(source => {
        const items = missing.filter(item => item.source === source)
        return `${items[0].sourceLabel} on ${items.map(item => item.symbol).join(', ')}`
      })
      const parts = [
        startProblem,
        conflictLines.length ? `A DFA can’t branch: ${listed(conflictLines)}.` : '',
        missingLines.length ? `Missing arrows: ${listed(missingLines)}. A DFA needs exactly one arrow for every state and letter.` : '',
      ].filter(Boolean)
      const onlyMissing = !startProblem && !conflictLines.length && missingLines.length > 0
      setDialog(onlyMissing
        ? { kind: 'confirm', title: 'Not a complete DFA yet', confirmLabel: 'Complete with sink', onConfirm: completeSink,
          message: `${parts.join(' ')} Draw the missing arrows yourself, or let Complete with sink send them all to one new trap state.` }
        : { kind: 'alert', tone: 'error', title: 'Not a DFA yet', message: `${parts.join(' ')} Fix these, then press Validate DFA or run the string again.` })
      return false
    }
    if (validatedSignature !== graphSignature) setValidatedSignature(graphSignature)
    return true
  }, [isStandardDfa, validatedSignature, graphSignature, nodeCounts, conflicts, missing, completeSink])
  const onRunClick = useCallback(() => {
    cancelConnection()
    if (isDfa && !confirmDfaReady()) return
    setTestPanelOpen(true)
    testInputRef.current?.focus()
  }, [cancelConnection, isDfa, confirmDfaReady])
  const onRunTestClick = useCallback(() => {
    if (!isDfa) { runAnimatedTest(); return }
    if (!confirmDfaReady()) return
    setTestPanelOpen(true)
    testInputRef.current?.focus()
    runAnimatedTest()
  }, [isDfa, confirmDfaReady, runAnimatedTest])
  // Same gate as Run test, but skips the walk straight to the result — an NFA with a lot of
  // branching can take a while to animate through every attempt, so this is the escape hatch.
  const onRunTestInstantClick = useCallback(() => {
    setAnimation(null)
    setSetRun(null)
    if (!isDfa) { runTest(); return }
    if (!confirmDfaReady()) return
    setTestPanelOpen(true)
    testInputRef.current?.focus()
    runTest()
  }, [isDfa, confirmDfaReady, runTest])

  // Declared symbols can outnumber the ones actually placed on a transition; this is the subset a
  // random string or an accepted example should draw from.
  const activeAlphabet = useMemo(() => {
    if (isPda) return pdaInputsInUse(graph)
    if (isTm) return symbols
    const used = new Set(graph.transitions.flatMap(transition => transition.symbols).filter(symbol => symbol !== 'ε'))
    return symbols.filter(symbol => used.has(symbol))
  }, [graph, symbols, isPda, isTm])
  const onRandomString = useCallback(() => {
    cancelConnection()
    setTestString(randomTestString(activeAlphabet))
    setTestPanelOpen(true)
  }, [cancelConnection, activeAlphabet])
  const [examples, setExamples] = useState<ExampleBatch | null>(null)
  useEffect(() => { setExamples(null) }, [graphJson])
  const generateExamples = useCallback(() => {
    cancelConnection()
    setExamples(nextExampleBatch(examples, () => {
      if (isPda) return { pool: findPdaAcceptedStrings(graph, EXAMPLE_POOL_SIZE, PDA_EXAMPLE_LENGTH), page: 0, maxLength: PDA_EXAMPLE_LENGTH }
      if (isTm) {
        if (tmClashes.length) { setDialog({ kind: 'alert', tone: 'error', title: 'Not deterministic yet', message: 'Some state has two rules that read the same symbol. Open the diagnostics above to see which.' }); return null }
        return { pool: findTmAcceptedStrings(graph, EXAMPLE_POOL_SIZE, TM_EXAMPLE_LENGTH), page: 0, maxLength: TM_EXAMPLE_LENGTH }
      }
      if (isDfa) {
        if (!isStandardDfa) { setDialog({ kind: 'alert', tone: 'error', title: 'Not a standard DFA yet', message: 'Finish the design (one start state, no conflicts, no missing transitions) before generating examples.' }); return null }
        return { pool: findAcceptedStrings(completeWithSink(graph), EXAMPLE_POOL_SIZE, EXAMPLE_LENGTH), page: 0, maxLength: EXAMPLE_LENGTH }
      }
      const result = nfaToDfa(graph)
      if (!result.ok) { setDialog({ kind: 'alert', tone: 'error', title: 'Cannot generate examples', message: result.message }); return null }
      return { pool: findAcceptedStrings(result.graph, EXAMPLE_POOL_SIZE, EXAMPLE_LENGTH), page: 0, maxLength: EXAMPLE_LENGTH }
    }))
  }, [cancelConnection, isDfa, isPda, isTm, tmClashes, isStandardDfa, graph, examples])

  // Presentation-only derivations for the status strip and its diagnostics panel.
  const branching = conflicts.filter(item => item.symbol !== 'ε')
  const missingByState = new Map<string, { label: string; symbols: string[] }>()
  for (const item of missing) {
    const group = missingByState.get(item.source) ?? { label: item.sourceLabel, symbols: [] }
    group.symbols.push(item.symbol)
    missingByState.set(item.source, group)
  }
  const diagnosticIssues = [
    missing.length ? `${missing.length} missing` : '',
    conflicts.length ? `${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}` : '',
    nodeCounts.start !== 1 ? (nodeCounts.start === 0 ? 'no start' : `${nodeCounts.start} starts`) : '',
  ].filter(Boolean)
  const pdaChoices = useMemo(() => isPda ? pdaBranching(graph) : [], [isPda, graph])
  const pdaRuleCount = isPda ? countPdaRules(graph) : 0
  const tmRuleCount = isTm ? countTmRules(graph) : 0
  const diagnosticSummary = isDfa
    ? (isStandardDfa ? 'Complete DFA' : diagnosticIssues.join(' · ') || 'Not deterministic')
    : isPda ? `${pdaRuleCount} rule${pdaRuleCount === 1 ? '' : 's'} · ${pdaChoices.length ? 'Nondeterministic' : 'Deterministic'}`
    : isTm ? `${tmRuleCount} rule${tmRuleCount === 1 ? '' : 's'} · ${tmClashes.length ? `${tmClashes.length} conflict${tmClashes.length === 1 ? '' : 's'}` : 'Deterministic'}`
    : `${epsilonCount} ε · ${branching.length ? `${branching.length} branching` : 'No branching'}`
  const diagnosticTone = isDfa ? (isStandardDfa ? 'is-good' : 'is-bad') : isTm && tmClashes.length ? 'is-bad' : ''
  const saveFailed = storageBlocked || saveStatus.startsWith('Could not')
  const testHint = isDfa
    ? (isStandardDfa ? 'Type a string, then press Enter or Run animated. Leave blank to test ε.' : 'Tests run once this is a complete DFA. Press Run or Validate DFA to see what is missing.')
    : isPda ? 'Press Enter or Run animated to watch the stack move by move. Leave blank to test ε.'
    : isTm ? 'Press Enter or Run animated to watch the head move over the tape. Leave blank to test ε.'
    : 'Press Enter or Run animated. Leave blank to test ε.'

  if (!storageReady) return <main className="app-shell"><p role="status">Loading local graph…</p></main>
  return <TransitionContext.Provider value={transitionActions}><main className={`app-shell is-${mode}`} onKeyDown={onKeyDown} tabIndex={-1}>
    <header className="topbar">
      <div className="brand">
        <Link className="brand-home" href="/" title="Automata Lab home"><span className="brand-mark" aria-hidden="true"><Zap size={14} /></span><span className="brand-name">Automata Lab</span></Link>
        <span className={`mode-badge is-${mode}`} title={isDfa ? 'Deterministic finite automaton' : isPda ? 'Pushdown automaton' : isTm ? 'Turing machine' : 'Nondeterministic finite automaton'}>{mode.toUpperCase()}</span>
        <h1 className="sr-only">{isPda ? 'Pushdown automaton' : isTm ? 'Turing machine' : `${isDfa ? 'Deterministic' : 'Nondeterministic'} finite automaton`} editor: {tabTitle}</h1>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group" role="group" aria-label="History">
        <button className="icon-button" type="button" onClick={undo} disabled={!historyCounts.undo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /></button>
        <button className="icon-button" type="button" onClick={redo} disabled={!historyCounts.redo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={16} /></button>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group">
        <Dropdown label="File" title="Import or export this graph" trigger={<><FolderOpen size={15} aria-hidden="true" /> File <ChevronDown size={13} className="caret" aria-hidden="true" /></>}>
          {close => <>
            <MenuItem icon={FileUp} label="Import JSON…" hint={`Replaces this tab with a saved ${mode.toUpperCase()} file`} onSelect={() => importInputRef.current?.click()} close={close} />
            <div className="menu-separator" role="separator" />
            <MenuItem icon={FileDown} label="Export JSON" hint="Re-importable save of this graph" onSelect={exportJson} close={close} />
            <MenuItem icon={ImageDown} label="Export SVG" hint="Static picture of the canvas" onSelect={exportSvg} close={close} />
            <MenuItem icon={FileCode} label="Export LaTeX (TikZ)" hint="A tikzpicture for homework, same layout" onSelect={exportTikz} close={close} />
            <div className="menu-separator" role="separator" />
            <MenuItem icon={Link2} label="Share link…" hint="Anyone with the link gets a copy of this tab" onSelect={openShare} close={close} />
          </>}
        </Dropdown>
        <input ref={importInputRef} type="file" accept="application/json" className="file-input-hidden"
          onChange={event => { const file = event.target.files?.[0]; if (file) importJson(file); event.target.value = '' }} />
        <div className="regex-popover-wrap">
          <Dropdown label={`${mode.toUpperCase()} tools`} title={isDfa ? 'Complete, minimize or copy this DFA' : isPda ? 'Load an example PDA' : isTm ? 'Load an example Turing machine' : 'Convert this NFA or build one from a regex'}
            trigger={<><Wrench size={15} aria-hidden="true" /> {mode.toUpperCase()} tools <ChevronDown size={13} className="caret" aria-hidden="true" /></>}>
            {close => isTm ? <>
              {tmExamples.map(example => <MenuItem key={example.name} icon={Layers} label={`Example: ${example.name}`} hint={`${example.hint}. Replaces this graph`}
                onSelect={() => loadExample(example.graph)} close={close} />)}
            </> : isPda ? <>
              {pdaExamples.map(example => <MenuItem key={example.name} icon={Layers} label={`Example: ${example.name}`} hint={`${example.hint}. Replaces this graph`}
                onSelect={() => loadExample(example.graph)} close={close} />)}
              <div className="menu-separator" role="separator" />
              <MenuItem icon={ArrowRightLeft} label="Build one from a grammar" hint="Open a CFG tab, then CFG tools → Convert to PDA" onSelect={() => onConvert('cfg')} close={close} />
            </> : isDfa ? <>
              <MenuItem icon={missing.length === 0 ? CircleCheck : CirclePlus} label={missing.length === 0 ? 'Already complete' : 'Complete with sink'}
                hint={missing.length === 0 ? 'Every state has every character' : `Routes ${missing.length} missing transition${missing.length === 1 ? '' : 's'} to a sink`}
                disabled={missing.length === 0} onSelect={completeSink} close={close} />
              <MenuItem icon={Minimize2} label="Minimize" hint={isDfaShaped(graph) ? 'Merge equivalent states, drop unreachable ones' : 'Needs a deterministic graph first'}
                disabled={!isDfaShaped(graph)} onSelect={minimize} close={close} />
              <div className="menu-separator" role="separator" />
              <MenuItem icon={Copy} label="Open as NFA" hint="Copies this DFA into a new NFA tab" onSelect={convert} close={close} />
              <MenuItem icon={Brackets} label="Convert to regex" hint="State elimination" onSelect={() => setToolDialog('regex')} close={close} />
              <div className="menu-separator" role="separator" />
              <MenuItem icon={GitCompareArrows} label="Compare or combine…" hint="Same language? Union, intersection, difference" onSelect={() => setToolDialog('compare')} close={close} />
              <MenuItem icon={Contrast} label="Complement" hint="Swap accepting states, opens a new DFA tab" onSelect={complement} close={close} />
            </> : <>
              <MenuItem icon={ArrowRightLeft} label="Convert to DFA" hint="Subset construction, opens a new DFA tab" onSelect={convert} close={close} />
              <MenuItem icon={Regex} label="Regex → NFA…" hint="Replaces this graph" onSelect={() => setRegexPopoverOpen(true)} close={close} />
              <MenuItem icon={Brackets} label="Convert to regex" hint="State elimination" onSelect={() => setToolDialog('regex')} close={close} />
              <div className="menu-separator" role="separator" />
              <MenuItem icon={GitCompareArrows} label="Compare or combine…" hint="Same language? Union, intersection, difference" onSelect={() => setToolDialog('compare')} close={close} />
              <MenuItem icon={Contrast} label="Complement" hint="Determinize, swap accepting states, opens a new DFA tab" onSelect={complement} close={close} />
            </>}
          </Dropdown>
          {mode === 'nfa' && regexPopoverOpen && <div className="regex-popover" role="dialog" aria-label="Generate an NFA from a regular expression">
            <form onSubmit={generateFromRegex}>
              <label htmlFor="regex-input">Regex pattern <span>(replaces this graph)</span></label>
              <div><input id="regex-input" value={regexInput} placeholder="e.g. a(b|c)*d" autoFocus autoComplete="off" spellCheck={false}
                aria-invalid={!!regexError} onChange={event => { setRegexInput(event.target.value); setRegexError('') }} />
              <button type="submit" className="primary-button">Generate</button></div>
              {regexError && <p role="alert">{regexError}</p>}
            </form>
            <small>Supports | * + ? ( ) and \ to escape a character. A blank spot means ε.</small>
            <button type="button" className="text-button" onClick={() => setRegexPopoverOpen(false)}>Cancel</button>
          </div>}
        </div>
        <WorkspaceButtons actions={actions} />
      </div>
      <div className="toolbar-spacer" />
      <ThemeToggle />
      <div className={`save-status ${saveFailed ? 'is-error' : saveStatus.startsWith('Saved') ? 'is-ok' : ''}`} role="status"
        title="Only on this browser and device. Clearing browser data removes this graph. Each tab saves separately.">
        <span className="save-dot" aria-hidden="true" /><span>{saveStatus}</span>
        {saveFailed && <button type="button" onClick={() => { setStorageBlocked(false); setSaveAttempt(current => current + 1) }}>{storageBlocked ? 'Replace local save' : 'Retry save'}</button>}
      </div>
      <button className="primary-button" type="button" aria-controls="string-test-content" aria-expanded={testPanelOpen} onClick={onRunClick}
        title={isDfa
          ? 'Checks this is a complete DFA (one start state, no conflicts, no missing transitions). If it is, marks it Validated and jumps to the test input. Does not run a string.'
          : 'Opens the test panel and focuses the input string. Does not run a string.'}>
        {isDfa ? <><ListChecks size={15} aria-hidden="true" /> Validate DFA</> : <><TextCursorInput size={15} aria-hidden="true" /> Go to test</>}
      </button>
    </header>
    {convertError && <p className="convert-error" role="alert">{convertError}</p>}
    {importError && <p className="convert-error" role="alert">{importError}</p>}
    {exercise && <ExerciseBanner exercise={exercise} verdict={exerciseVerdict} onCheck={checkAnswer} onUse={tryWord} />}
    <section className="workspace"><aside ref={sidebarRef} className={`sidebar ${sidebarOpen ? '' : 'is-collapsed'} ${draggingState ? 'is-state-dragging' : ''} ${overDeleteArea ? 'is-delete-target' : ''}`}>
      <div className="sidebar-head">
        <button className="sidebar-toggle icon-button" type="button" aria-label={sidebarOpen ? 'Collapse components panel' : 'Expand components panel'} aria-expanded={sidebarOpen}
          title={sidebarOpen ? 'Collapse' : 'Expand components'} onClick={() => { cancelConnection(); setSidebarOpen(open => !open) }}>{sidebarOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>
        <span className="sidebar-title">Components</span>
        <span className="count" title="States on the canvas">{nodes.length}</span>
        <Dropdown className="sidebar-help" label={`${mode.toUpperCase()} rules and editing tips`} role="dialog" triggerClassName="icon-button" title="Rules and editing tips"
          trigger={<CircleQuestionMark size={16} aria-hidden="true" />}>
          {() => <div className="help-popover">
            <h3>{isDfa ? 'Deterministic FA' : isPda ? 'Pushdown automaton' : isTm ? 'Turing machine' : 'Nondeterministic FA'}</h3>
            <p>{isDfa ? 'Exactly one arrow per state and letter, and no ε, as in Sipser. Validate DFA and tests wait until every arrow is there; DFA tools → Complete with sink adds the missing ones as a trap state.'
              : isTm ? 'A single-tape deterministic Turing machine, as in Sipser. Each rule reads the symbol under the head, writes one (_ is the blank ⊔) and moves L or R. The tape is infinite to the right; moving left from the first cell stays put. Entering an accepting state accepts, and a missing rule rejects. A run that repeats a configuration loops forever.'
              : isPda ? 'An NFA with a stack. Each rule reads a character, pops the top of the stack and pushes a string; any part can be ε. The stack starts empty, so push a bottom marker like $ first. A string is accepted when all of it is read and some run is in an accepting state.'
              : 'ε-moves and multiple successors are allowed. Convert to an equivalent DFA when you want the deterministic machine.'}</p>
            <ul>
              <li>Drag a component onto the canvas to add a state, or tap it to drop one in the middle.</li>
              <li>Click a state, then a target (or the same state for a loop) to draw a transition. Click an arrow to pick its {hasRules ? 'rules' : 'characters'}.</li>
              <li>Drag a state back onto this panel to delete it and its transitions.</li>
              <li>Click <b>Add category</b> to make states with your own name, as start, plain or accept states.</li>
              <li>Select a start state to toggle whether it also accepts.</li>
              <li>Ctrl+Z / Ctrl+Shift+Z undo and redo. Esc cancels a connection.</li>
            </ul>
            <button type="button" className="text-button" onClick={actions.openTour}>Show the quick tour again</button>
          </div>}
        </Dropdown>
      </div>
      {draggingState && <div className="sidebar-delete-hint" role="status"><span className="delete-hint-card"><Trash2 size={30} aria-hidden="true" /><strong>{overDeleteArea ? 'Release to delete' : 'Drop a state here to delete'}</strong>{overDeleteArea && <small>The state and its transitions go too</small>}</span></div>}
      <div className="sidebar-body"><div className="palette-list">
      {categories.map(category => <PaletteItem key={category.id} category={category}
        title={category.id === 'start' ? 'Start state' : category.id === 'accept' ? 'Accept state' : category.id === 'q' ? 'State' : category.name}
        subtitle={`${indexedLabel(category.name, 0)}, ${indexedLabel(category.name, 1)}, …`}
        onDragStart={onDragStart} onClick={() => onPaletteTap(category.id)} />)}
      {!addingCategory && <button type="button" className="add-category-button" onClick={() => { setAddingCategory(true); setCategoryError('') }}>+ Add category</button>}
      {addingCategory && <form className="category-form" onSubmit={addCategory}>
        <label htmlFor="category-name">Category name</label>
        <input id="category-name" autoFocus value={categoryName} placeholder="e.g. r"
          aria-invalid={!!categoryError} aria-describedby={categoryError ? 'category-error' : undefined}
          onChange={event => { setCategoryName(event.target.value); setCategoryError('') }}
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setAddingCategory(false) } }} />
        {categoryError && <p id="category-error" role="alert">{categoryError}</p>}
        <div className="category-kinds" role="radiogroup" aria-label="Kind of state">
          {(['start', 'state', 'accept'] as const).map(kind => <button key={kind} type="button" role="radio" aria-checked={categoryKind === kind}
            className={categoryKind === kind ? 'is-on' : ''} onClick={() => setCategoryKind(kind)}>
            {kind === 'start' ? 'Start' : kind === 'accept' ? 'Accept' : 'State'}
          </button>)}
        </div>
        <div><button type="submit" className="primary-button">Add</button><button type="button" className="secondary-button" onClick={() => { setAddingCategory(false); setCategoryName(''); setCategoryError(''); setCategoryKind('state') }}>Cancel</button></div>
      </form>}
      </div></div></aside>
      <section className="canvas-area"><div className="canvas-toolbar">
        <div className="toolbar-stats">
          <span className="stat-pill">States <b>{nodes.length}</b></span>
          <span className={`stat-pill ${nodeCounts.start === 1 ? 'is-good' : 'is-bad'}`} title="Exactly one start state is required">Start <b>{nodeCounts.start}</b></span>
          <span className="stat-pill">Transitions <b>{edges.length}</b></span>
          <span className="stat-pill">Accepting <b>{nodeCounts.accept}</b></span>
          <Dropdown className="diagnostics" label="Diagnostics" role="dialog" triggerClassName={`stat-pill diagnostic-pill ${diagnosticTone}`}
            title="Show all diagnostics" trigger={<>{isDfa ? (isStandardDfa ? <CircleCheck size={13} aria-hidden="true" /> : <TriangleAlert size={13} aria-hidden="true" />) : null}<span>{diagnosticSummary}</span><ChevronDown size={12} className="caret" aria-hidden="true" /></>}>
            {() => <div className="diagnostics-panel">
              <dl className="diagnostics-facts">
                {isTm ? <>
                  <div><dt>Rules</dt><dd>{tmRuleCount}</dd></div>
                  <div><dt>Deterministic</dt><dd className={tmClashes.length ? 'is-bad' : 'is-good'}>{tmClashes.length ? 'No' : 'Yes'}</dd></div>
                  <div><dt>Start states</dt><dd className={nodeCounts.start === 1 ? 'is-good' : 'is-bad'}>{nodeCounts.start} <small>(exactly 1 needed)</small></dd></div>
                  <div><dt>Tape alphabet</dt><dd><code>{tapeAlphabet(graph).join(' ')}</code></dd></div>
                </> : isPda ? <>
                  <div><dt>Rules</dt><dd>{pdaRuleCount}</dd></div>
                  <div><dt>Deterministic</dt><dd>{pdaChoices.length ? 'No' : 'Yes'}</dd></div>
                  <div><dt>Start states</dt><dd className={nodeCounts.start === 1 ? 'is-good' : 'is-bad'}>{nodeCounts.start} <small>(exactly 1 needed)</small></dd></div>
                </> : isDfa ? <>
                  <div><dt>Deterministic</dt><dd className={isStandardDfa ? 'is-good' : 'is-bad'}>{isStandardDfa ? 'Yes' : 'No'}</dd></div>
                  <div><dt>Start states</dt><dd className={nodeCounts.start === 1 ? 'is-good' : 'is-bad'}>{nodeCounts.start} <small>(exactly 1 needed)</small></dd></div>
                  <div><dt>Validated</dt><dd className={testPassed ? 'is-good' : ''}>{testPassed ? 'Yes' : 'No'} <small>Validate DFA confirms the current graph</small></dd></div>
                </> : <>
                  <div><dt>ε-transitions</dt><dd>{epsilonCount}</dd></div>
                  <div><dt>Branching</dt><dd>{branching.length ? 'Yes' : 'No'}</dd></div>
                </>}
              </dl>
              {isDfa && <section>
                <h3>Missing transitions <span className="count">{missing.length}</span></h3>
                {missing.length ? <ul className="diagnostics-list">{[...missingByState].map(([id, group]) => <li key={id}>
                  <b>{group.label}</b><span className="diagnostics-symbols">{group.symbols.map(symbol => <code key={symbol}>{symbol}</code>)}</span>
                </li>)}</ul> : <p className="diagnostics-empty">None</p>}
                {missing.length > 0 && <p className="diagnostics-tip">Tests wait until every arrow is there. DFA tools → Complete with sink fills them all.</p>}
              </section>}
              {isTm ? <section>
                <h3>Conflicts <span className="count">{tmClashes.length}</span></h3>
                {tmClashes.length ? <ul className="diagnostics-list">{tmClashes.map((item, index) => <li key={index}>
                  <b>{item.sourceLabel}</b><span className="diagnostics-symbols"><code>{item.first}</code><code>{item.second}</code></span>
                </li>)}</ul> : <p className="diagnostics-empty">None</p>}
                <p className="diagnostics-tip">Each state may have one rule per symbol it reads. Symbols with no rule reject, like an arrow to q<sub>reject</sub>.</p>
              </section> : isPda ? <section>
                <h3>Branching points <span className="count">{pdaChoices.length}</span></h3>
                {pdaChoices.length ? <ul className="diagnostics-list">{pdaChoices.map((item, index) => <li key={index}>
                  <b>{item.sourceLabel}</b><span className="diagnostics-symbols"><code>{item.first}</code><code>{item.second}</code></span>
                </li>)}</ul> : <p className="diagnostics-empty">None</p>}
                <p className="diagnostics-tip">Two rules from one state branch when both could apply at once: they read the same character (or one reads ε) and pop the same symbol (or one pops ε).</p>
              </section> : <section>
                <h3>{isDfa ? 'Conflicts' : 'Branching points'} <span className="count">{isDfa ? conflicts.length : branching.length}</span></h3>
                {(isDfa ? conflicts : branching).length ? <ul className="diagnostics-list">{(isDfa ? conflicts : branching).map(item => <li key={`${item.source}-${item.symbol}`}>
                  <b>{item.sourceLabel}</b> on <code>{item.symbol}</code> → {item.targets.map(target => target.label).join(', ')}
                </li>)}</ul> : <p className="diagnostics-empty">None</p>}
              </section>}
            </div>}
          </Dropdown>
          {isDfa && <span className={`stat-pill ${testPassed ? 'is-good' : ''}`} title="Whether Validate DFA has confirmed this is a standard DFA since it last changed — not whether a particular test string was accepted">Validated <b>{testPassed ? 'Yes' : 'No'}</b></span>}
        </div>
        <div className="toolbar-actions">{selectedStart && <button className="tool-button" type="button" onClick={toggleStartAccepting} aria-pressed={!!selectedStart.data.accepting}>◎ <span>{selectedStart.data.accepting ? 'Start accepts' : 'Start rejects ε'}</span></button>}</div>
      </div><div className="flow-wrap" ref={reactFlowWrapper} onDrop={onDrop} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' }} onMouseMove={onPaneMouseMove}>{reshapeTick > 0 && <div key={reshapeTick} className="reshape-flash" aria-hidden="true" />}{connectingNode && previewSourcePoint && <ConnectionPreview sourcePoint={previewSourcePoint} pointer={pointer} color={sourceColor(connectingNode)} />}<ReactFlow nodes={nodes.map((node) => ({ ...node, data: { ...node.data, related: node.id === focusedEdge?.source || node.id === focusedEdge?.target, onRename: () => renameNode(node.id), onDelete: () => deleteNode(node.id), onToggleAccept: () => toggleAccepting(node.id), onMakeStart: () => makeStart(node.id), animating: activeFrame && node.id === activeFrame.stateId ? activeKind ?? undefined : setKinds.get(node.id)?.kind,
          animatingEps: setKinds.get(node.id)?.eps, animatingTick: animation?.tick ?? setRun?.tick }, selected: node.id === selectedId || node.id === connectingId, draggable: true,
        // Hovering a state raises its outgoing edges (zIndex 5) so they stand out; keep the state itself, and the
        // action toolbar above it, on top of them so its buttons get the click instead of an edge.
        zIndex: node.id === hoveredNodeId || node.id === selectedId ? 10 : undefined }))} edges={routedEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)} onNodeMouseLeave={() => setHoveredNodeId(null)} onEdgeClick={onEdgeClick} onEdgeMouseEnter={onEdgeMouseEnter} onEdgeMouseLeave={onEdgeMouseLeave} onNodeClick={onNodeClick} onNodeDragStart={onNodeDragStart} onNodeDrag={onNodeDrag} onNodeDragStop={onNodeDragStop} autoPanOnNodeDrag={false} nodeDragThreshold={5} nodeClickDistance={5} onNodesDelete={onNodesDelete} deleteKeyCode={['Backspace', 'Delete']} onPaneClick={onPaneClick} onMove={(_, viewport) => setZoom(viewport.zoom)} zoomOnDoubleClick={false} fitView fitViewOptions={fitViewOptions} minZoom={0.15} maxZoom={2}><Background variant={BackgroundVariant.Lines} gap={28} lineWidth={1} /><Controls showInteractive={false} position="bottom-right" />{minimapOpen && <MiniMap nodeColor={(node) => inkColor(sourceColor(node as AutomataNode))} maskColor="var(--minimap-mask)" position="bottom-left" />}</ReactFlow><button type="button" className={`minimap-toggle ${minimapOpen ? 'is-open' : ''}`} onClick={() => setMinimapOpenSaved(!minimapOpen)} aria-pressed={minimapOpen} title={minimapOpen ? 'Hide the minimap' : 'Show the minimap'} aria-label={minimapOpen ? 'Hide the minimap' : 'Show the minimap'}>{minimapOpen ? <X size={12} aria-hidden="true" /> : <MapIcon size={16} aria-hidden="true" />}</button>{connectingNode ? <div className="connection-hint">Click a target (or source for a loop) · Drag to move · Esc to cancel</div> : nodes.length === 0 ? <div className="canvas-empty-hint">Drag a state in from the sidebar to get started</div> : hintOpen ? <div className="canvas-hint">Click a state to connect · Drag a state to move<button type="button" className="canvas-hint-close" onClick={dismissHint} title="Don't show this again" aria-label="Don't show this hint again"><X size={11} aria-hidden="true" /></button></div> : null}<WorkspaceCat result={testResult} watching={!!animation || setRun?.phase === "run"} />
        {isPda && <StackPanel step={stackStep} index={stackIndex} total={stackSteps?.length ?? 0} inputLength={Array.from(testString).length} />}
        {isTm && <TapePanel step={tapeStep} index={tapeIndex} total={tapeSteps?.length ?? 0} moves={tapeMoves}
          stateLabel={nodes.find(node => node.id === tapeStep?.stateId)?.data.label ?? ''} />}
      </div>
        <section className="string-test-panel" aria-label="Alphabet and string test" onKeyDown={event => event.stopPropagation()}>
          <button className="string-test-toggle" type="button" aria-expanded={testPanelOpen} aria-controls="string-test-content"
            onClick={() => { cancelConnection(); setTestPanelOpen(open => !open) }}>
            <span className="panel-bar-title">Alphabet &amp; test{testResult && <span className={`test-result-badge is-${testResult.status}`}>{resultLabel(testResult.status)}</span>}</span>
            <span className="string-test-summary">{testPanelOpen ? 'Collapse' : 'Expand'} <span aria-hidden="true">{testPanelOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</span></span>
          </button>
          <div id="string-test-content" className="string-test-content" hidden={!testPanelOpen}>
            <section className={`panel-region alphabet-editor ${alphabetOpen ? 'is-open' : ''}`} aria-labelledby="alphabet-heading">
              <div className="region-head">
                <h2 id="alphabet-heading">Alphabet</h2><span className="count" title="Declared characters">{symbols.length}</span>
                <button type="button" className="text-button region-toggle" aria-expanded={alphabetOpen} aria-controls="alphabet-manage"
                  onClick={() => setAlphabetOpen(open => !open)}>{alphabetOpen ? <>Done <ChevronUp size={14} aria-hidden="true" /></> : <>Manage <ChevronDown size={14} aria-hidden="true" /></>}</button>
              </div>
              <ul className="alphabet-chip-list">
                {symbols.map(symbol => <li key={symbol} className={`alphabet-chip ${isDfa ? `is-${symbolUsage.get(symbol)}` : ''}`}
                  title={isDfa ? { full: 'Used by every state', partial: 'Used by some states', unused: 'Not used by any state' }[symbolUsage.get(symbol) ?? 'unused'] : undefined}>
                  <span>{symbol}</span>
                  {alphabetOpen && <button type="button" className="alphabet-chip-remove" aria-label={`Remove character ${symbol}`} title="Remove this character" onClick={() => confirmRemoveSymbol(symbol)}><X size={10} /></button>}
                </li>)}
                {symbols.length === 0 && <li className="alphabet-chip-empty">No characters yet — draw a transition or add one</li>}
              </ul>
              {alphabetOpen && <div id="alphabet-manage" className="alphabet-manage">
                <form className="alphabet-add-form" onSubmit={event => {
                  event.preventDefault()
                  const message = addSymbol(newSymbolDraft.trim().normalize('NFC'))
                  if (message) { setDialog({ kind: 'alert', tone: 'error', title: 'Cannot add character', message }); return }
                  setNewSymbolDraft('')
                }}>
                  <label htmlFor="new-alphabet-symbol">Add a character</label>
                  <input id="new-alphabet-symbol" value={newSymbolDraft} onChange={event => setNewSymbolDraft(event.target.value)} placeholder="e.g. c" autoComplete="off" spellCheck={false} />
                  <button type="submit" className="secondary-button">Add</button>
                </form>
                {isDfa && <ul className="alphabet-legend">
                  <li><span className="legend-dot is-full" aria-hidden="true" />Every state</li>
                  <li><span className="legend-dot is-partial" aria-hidden="true" />Some states</li>
                  <li><span className="legend-dot is-unused" aria-hidden="true" />Unused</li>
                </ul>}
              </div>}
            </section>
            <section className="panel-region test-region" aria-labelledby="test-heading">
              <div className="region-head"><h2 id="test-heading">Test &amp; generate</h2></div>
              <div className="string-test-row">
                <label htmlFor="test-string">Input</label>
                <div className="test-input-wrap">
                  <input ref={testInputRef} id="test-string" value={testString} onChange={event => setTestString(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onRunTestClick() } }} placeholder="e.g. abba" autoComplete="off" spellCheck={false} aria-describedby="string-test-help string-test-status" />
                  <span id="string-test-help" className="string-test-count">{testString.length === 0 ? 'ε' : `${Array.from(testString).length} chars`}</span>
                </div>
                <button className="icon-button is-bordered" type="button" onClick={onRandomString} disabled={!activeAlphabet.length} aria-label="Fill in a random string" title="Fill in a random string (3-10 characters) from the alphabet in use"><Dices size={16} /></button>
                <div className="run-group" role="group" aria-label="Run this string">
                  <button className="string-test-run" type="button" onClick={onRunTestClick} aria-describedby="string-test-status" title="Walks the string through the graph step by step (Enter)"><Play size={14} aria-hidden="true" /> Run animated</button>
                  <button className="string-test-instant" type="button" onClick={onRunTestInstantClick} aria-describedby="string-test-status" title="Same check, but skips the animated walk and shows the result right away — useful when an NFA has a lot of branches to try"><Zap size={14} aria-hidden="true" /> Run instantly</button>
                </div>
              </div>
              {setRun && setFrame && <SetPanel run={setRun.run} index={setRun.index} decided={setRun.phase === 'path' || !!testResult && setRun.index === setRun.run.frames.length - 1}
                labelOf={id => nodes.find(node => node.id === id)?.data.label ?? id} inputLength={Array.from(testString).length} />}
              <div id="string-test-status" role="status" className={`string-test-footer ${testResult ? `test-result is-${testResult.status}` : ''}`}>{testResult ? <><strong>{resultLabel(testResult.status)}</strong> · {testResult.message}</> : testHint}</div>
              <ExampleStrings batch={examples} noun="accepted strings" emptyText="No accepted string found within a reasonable length."
                onGenerate={generateExamples} onUse={example => { setTestString(example); testInputRef.current?.focus() }} />
            </section>
          </div>
        </section>
      </section>
    </section>
    {dialog && <Dialog state={dialog} onClose={() => setDialog(null)} />}
    {toolDialog === 'compare' && <CompareDialog graph={graph} title={tabTitle} onClose={() => setToolDialog(null)} onUse={tryWord}
      peers={peers.map(tab => ({ id: tab.id, title: tab.title, graph: peerGraph(tab) } satisfies PeerTab))}
      onOpen={(combined, title) => onConvert('dfa', combined, { testString }, title)} />}
    {toolDialog === 'regex' && <RegexDialog graph={graph} onClose={() => setToolDialog(null)}
      onOpenNfa={(nfa, pattern) => onConvert('nfa', nfa, { testString }, `/${pattern}/`)} />}
    {sharing !== undefined && <ShareDialog url={sharing} onClose={() => setSharing(undefined)} />}
  </main></TransitionContext.Provider>
}

/** One-time upgrade from the older per-mode tab strip, and before that one save per mode, into a single mixed strip. */
function migrateToUnifiedIndex(bootstrapMode: TabMode): TabsIndex {
  const tabs: SavedTab[] = []
  let activeId: string | null = null
  for (const tabMode of ['dfa', 'nfa'] as const) {
    try {
      const raw = localStorage.getItem(legacyModeTabsIndexKey(tabMode))
      if (raw !== null) {
        const legacy = readLegacyModeTabsIndex(raw)
        for (const tab of legacy.tabs) tabs.push({ id: tab.id, mode: tabMode, title: tab.title })
        if (tabMode === bootstrapMode) activeId = legacy.activeId
        continue
      }
    } catch { /* fall through to the even-older single-slot save below */ }
    const singleRaw = tabMode === 'nfa' ? (localStorage.getItem(storageKey('nfa')) ?? localStorage.getItem(LEGACY_EDITOR_STORAGE_KEY)) : localStorage.getItem(storageKey('dfa'))
    if (savedEditorHasContent(singleRaw)) {
      const id = crypto.randomUUID()
      localStorage.setItem(tabStorageKey(tabMode, id), singleRaw as string)
      tabs.push({ id, mode: tabMode, title: `${tabMode.toUpperCase()} 1` })
      if (tabMode === bootstrapMode) activeId = id
    }
  }
  if (!tabs.length) {
    const id = crypto.randomUUID()
    tabs.push({ id, mode: bootstrapMode, title: `${bootstrapMode.toUpperCase()} 1` })
    activeId = id
  }
  if (!activeId || !tabs.some(tab => tab.id === activeId)) activeId = tabs[0].id
  return { activeId, tabs }
}

const MODE_TITLES: Record<TabMode, string> = { dfa: 'DFA workspace', nfa: 'NFA workspace', pda: 'PDA workspace', tm: 'Turing machine workspace', cfg: 'Grammar workspace' }

function loadWorkspaceIndex(bootstrapMode: TabMode): TabsIndex {
  let index: TabsIndex
  try {
    const raw = localStorage.getItem(tabsIndexKey())
    index = raw !== null ? readTabsIndex(raw) : migrateToUnifiedIndex(bootstrapMode)
  } catch {
    index = migrateToUnifiedIndex(bootstrapMode)
  }
  return focusMode(index, bootstrapMode)
}

/** Opening /pda (or any mode's page) lands on a tab of that mode: the newest one, or a fresh one if there is none. */
function focusMode(index: TabsIndex, tabMode: TabMode): TabsIndex {
  if (index.tabs.find(tab => tab.id === index.activeId)?.mode === tabMode) return index
  const existing = index.tabs.filter(tab => tab.mode === tabMode).at(-1)
  if (existing) return { ...index, activeId: existing.id }
  const id = crypto.randomUUID()
  return { activeId: id, tabs: [...index.tabs, { id, mode: tabMode, title: `${tabMode.toUpperCase()} 1` }] }
}

function AutomataWorkspace({ bootstrapMode }: { bootstrapMode: TabMode }) {
  const [index, setIndex] = useState<TabsIndex | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  useEffect(() => { const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDialog(null) }; window.addEventListener('keydown', onEscape); return () => window.removeEventListener('keydown', onEscape) }, [])
  useEffect(() => { setIndex(loadWorkspaceIndex(bootstrapMode)) }, [bootstrapMode])
  useEffect(() => {
    if (!index) return
    try { localStorage.setItem(tabsIndexKey(), JSON.stringify(index)) } catch { /* Per-tab graphs still save; only the tab strip itself failed to persist. */ }
  }, [index])

  const openTab = useCallback((tabMode: TabMode, content?: AutomatonGraph | { grammar: string }, extras?: Parameters<typeof graphToSavedEditor>[2], title?: string, exercise?: string) => {
    const id = crypto.randomUUID()
    try {
      if (content && 'grammar' in content) {
        if (tabMode === 'cfg') localStorage.setItem(tabStorageKey('cfg', id), JSON.stringify({ version: 1, mode: 'cfg', grammar: content.grammar, testString: extras?.testString ?? '' }))
      } else if (content && tabMode !== 'cfg') localStorage.setItem(tabStorageKey(tabMode, id), JSON.stringify(graphToSavedEditor(tabMode, content, extras)))
    } catch { /* the tab still opens, just with its default content */ }
    setIndex(current => {
      const tabs = current?.tabs ?? []
      const resolvedTitle = title ?? `${tabMode.toUpperCase()} ${tabs.filter(tab => tab.mode === tabMode).length + 1}`
      return { activeId: id, tabs: [...tabs, { id, mode: tabMode, title: resolvedTitle, ...(exercise ? { exercise } : {}) }] }
    })
  }, []) satisfies OpenTab

  // Practice: which exercises are solved (this browser only), and starting one in a fresh tab.
  const [practiceOpen, setPracticeOpen] = useState(false)
  const [solved, setSolved] = useState<string[]>([])
  useEffect(() => { try { setSolved(readSolved(localStorage.getItem(SOLVED_KEY))) } catch { /* nothing remembered */ } }, [])
  const markSolved = useCallback((exerciseId: string) => setSolved(current => {
    if (current.includes(exerciseId)) return current
    const next = [...current, exerciseId]
    try { localStorage.setItem(SOLVED_KEY, JSON.stringify(next)) } catch { /* this page only */ }
    return next
  }), [])
  const startExercise = (exercise: Exercise) => {
    // Coming back to an exercise returns to the tab you were building it in, instead of a blank one.
    const existing = index?.tabs.find(tab => tab.exercise === exercise.id)
    if (existing) { switchTab(existing.id); return }
    const starter: AutomatonGraph = {
      states: [{ id: 'q0', label: 'start₀', kind: 'start', position: { x: 290, y: 168 }, color: SOURCE_COLORS[0] }],
      transitions: [],
      symbols: [...exercise.alphabet],
    }
    openTab(exercise.mode, starter, undefined, `Practice: ${exercise.title}`, exercise.id)
  }

  // A share link (#share=…) opens as a new tab; ?practice opens the exercise picker.
  const [linkError, setLinkError] = useState('')
  const ready = !!index
  useEffect(() => {
    if (!ready) return
    if (new URLSearchParams(location.search).has('practice')) setPracticeOpen(true)
    const code = shareCodeFromHash(location.hash)
    if (!code) return
    history.replaceState(null, '', location.pathname + location.search)
    decodeShare(code).then(content => {
      if (content.mode === 'cfg') openTab('cfg', { grammar: content.grammar }, { testString: content.testString }, 'Shared CFG')
      else openTab(content.mode, savedEditorToGraph(content), { categories: content.categories, nextIndices: content.nextIndices, testString: content.testString }, `Shared ${content.mode.toUpperCase()}`)
    }, () => setLinkError('That share link is damaged or incomplete, so nothing was opened. Ask for the link again.'))
  }, [ready, openTab])
  // The address and the window title follow the tab in use, so a refresh, a bookmark or the browser's
  // tab strip lands on the same kind of workspace (opening /dfa/ focuses a DFA tab, see focusMode).
  const shownMode = index ? (index.tabs.find(tab => tab.id === index.activeId) ?? index.tabs[0])?.mode : null
  useEffect(() => {
    if (!shownMode) return
    document.title = `${MODE_TITLES[shownMode]} — Automata Lab`
    const path = location.pathname.replace(/\/(dfa|nfa|pda|tm|cfg)\/?$/, `/${shownMode}/`)
    if (path !== location.pathname) history.replaceState(history.state, '', path + location.search + location.hash)
  }, [shownMode])
  // AI results arrive in the background, so they join the strip without taking focus from the tab in use.
  const openAiResult: OpenAiResult = useCallback((tabMode, { graph, grammar, title, testString }) => {
    const id = crypto.randomUUID()
    const base = tabMode === 'cfg' ? { version: 1, mode: 'cfg', grammar: grammar ?? '', testString: '' } : graphToSavedEditor(tabMode, graph!)
    const saved = testString === undefined ? base : { ...base, testString }
    try { localStorage.setItem(tabStorageKey(tabMode, id), JSON.stringify(saved)) } catch { /* the tab still opens, just unsaved */ }
    setIndex(current => current && { ...current, tabs: [...current.tabs, { id, mode: tabMode, title }] })
  }, [])
  const ai = useAiBuilder(openAiResult)
  const openAi = ai.open
  // The quick tour opens by itself once: the first time any machine tab (DFA, NFA, PDA, TM) is shown,
  // and separately the first time a grammar tab is shown. Share and practice links skip it.
  const [tourOpen, setTourOpen] = useState(false)
  const activeMode = index ? (index.tabs.find(tab => tab.id === index.activeId) ?? index.tabs[0]).mode : null
  const tourKind = activeMode === 'cfg' ? 'cfg' : 'machine'
  const tourKey = tourKind === 'cfg' ? CFG_TOUR_SEEN_KEY : TOUR_SEEN_KEY
  useEffect(() => {
    if (!activeMode || location.hash || location.search) return
    try { if (!localStorage.getItem(tourKey)) setTourOpen(true) } catch { /* no storage: skip the tour rather than show it every time */ }
  }, [activeMode, tourKey])
  const closeTour = useCallback(() => {
    setTourOpen(false)
    try { localStorage.setItem(tourKey, '1') } catch { /* it may show again next visit */ }
  }, [tourKey])
  const actions = useMemo<WorkspaceActions>(() => ({ openAi, openPractice: () => setPracticeOpen(true), openTour: () => setTourOpen(true) }), [openAi])
  // State updaters must stay pure (React may invoke them more than once, e.g. under Strict Mode),
  // so side effects — localStorage, opening the rename dialog — run once here, outside setIndex.
  const closeTab = (id: string) => {
    if (!index) return
    const closing = index.tabs.find(tab => tab.id === id)
    if (closing) try { localStorage.removeItem(tabStorageKey(closing.mode, id)) } catch { /* best effort */ }
    setIndex(current => {
      if (!current) return current
      const tabs = current.tabs.filter(tab => tab.id !== id)
      if (!tabs.length) { const freshId = crypto.randomUUID(); return { activeId: freshId, tabs: [{ id: freshId, mode: bootstrapMode, title: `${bootstrapMode.toUpperCase()} 1` }] } }
      return { activeId: current.activeId === id ? tabs[tabs.length - 1].id : current.activeId, tabs }
    })
  }
  const switchTab = (id: string) => setIndex(current => current && current.activeId !== id ? { ...current, activeId: id } : current)
  const renameTab = (id: string) => {
    const tab = index?.tabs.find(item => item.id === id)
    if (!tab) return
    setDialog({
      kind: 'prompt', title: 'Rename tab', initialValue: tab.title, confirmLabel: 'Rename',
      onConfirm: title => setIndex(current => current ? { ...current, tabs: current.tabs.map(item => item.id === id ? { ...item, title } : item) } : current),
    })
  }

  if (!index) return <main className="app-shell"><p role="status">Loading local graph…</p></main>
  const activeTab = index.tabs.find(tab => tab.id === index.activeId) ?? index.tabs[0]
  return <div className="tabbed-shell">
    <div className="tab-strip" role="tablist" aria-label="Open automata">
      {index.tabs.map(tab => <div key={tab.id} className={`tab-chip is-${tab.mode} ${tab.id === index.activeId ? 'is-active' : ''}`}>
        <button role="tab" aria-selected={tab.id === index.activeId} onClick={() => switchTab(tab.id)}
          onDoubleClick={() => renameTab(tab.id)} title={`${tab.title} — double-click to rename`}>{tab.title}</button>
        {index.tabs.length > 1 && <button type="button" className="tab-close" aria-label={`Close ${tab.title}`} onClick={() => closeTab(tab.id)}><X size={12} /></button>}
      </div>)}
      {ai.chips}
      <button type="button" className="tab-add is-dfa" aria-label="New DFA tab" title="New DFA tab" onClick={() => openTab('dfa')}>+ DFA</button>
      <button type="button" className="tab-add is-nfa" aria-label="New NFA tab" title="New NFA tab" onClick={() => openTab('nfa')}>+ NFA</button>
      <button type="button" className="tab-add is-pda" aria-label="New PDA tab" title="New PDA tab" onClick={() => openTab('pda')}>+ PDA</button>
      <button type="button" className="tab-add is-tm" aria-label="New TM tab" title="New Turing machine tab" onClick={() => openTab('tm')}>+ TM</button>
      <button type="button" className="tab-add is-cfg" aria-label="New CFG tab" title="New grammar tab" onClick={() => openTab('cfg')}>+ CFG</button>
    </div>
    {linkError && <p className="convert-error" role="alert">{linkError} <button type="button" className="text-button" onClick={() => setLinkError('')}>Dismiss</button></p>}
    {activeTab.mode === 'cfg'
      ? <GrammarLab key={activeTab.id} saveKey={tabStorageKey('cfg', activeTab.id)} tabTitle={activeTab.title} onConvert={openTab} actions={actions} />
      : <ReactFlowProvider key={activeTab.id}><AutomataLab mode={activeTab.mode} saveKey={tabStorageKey(activeTab.mode, activeTab.id)} tabTitle={activeTab.title} onConvert={openTab} actions={actions}
        peers={index.tabs.filter(tab => tab.id !== activeTab.id && (tab.mode === 'dfa' || tab.mode === 'nfa'))}
        exercise={exerciseById(activeTab.exercise)} onSolved={markSolved} /></ReactFlowProvider>}
    {dialog && <Dialog state={dialog} onClose={() => setDialog(null)} />}
    {ai.dialog}
    {tourOpen && <WorkspaceTour key={tourKind} kind={tourKind} onClose={closeTour} />}
    {practiceOpen && <PracticeDialog solved={solved} open={index.tabs.flatMap(tab => tab.exercise ? [tab.exercise] : [])} onStart={startExercise} onClose={() => setPracticeOpen(false)} />}
  </div>
}

export function AutomataEditor({ mode }: { mode: TabMode }) {
  return <AutomataWorkspace bootstrapMode={mode} />
}
