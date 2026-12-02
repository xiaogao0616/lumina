import type { Metadata } from 'next'
import { AutomataEditor } from '../../components/automata-editor'

export const metadata: Metadata = { title: 'PDA workspace — Automata Lab' }

export default function PdaPage() {
  return <AutomataEditor mode="pda" />
}
