import type { Metadata } from 'next'
import { AutomataEditor } from '../../components/automata-editor'

export const metadata: Metadata = { title: 'DFA workspace — Automata Lab' }

export default function DfaPage() {
  return <AutomataEditor mode="dfa" />
}
