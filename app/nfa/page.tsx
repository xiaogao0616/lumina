import type { Metadata } from 'next'
import { AutomataEditor } from '../../components/automata-editor'

export const metadata: Metadata = { title: 'NFA workspace — Automata Lab' }

export default function NfaPage() {
  return <AutomataEditor mode="nfa" />
}
