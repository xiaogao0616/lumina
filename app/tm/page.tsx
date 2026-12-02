import type { Metadata } from 'next'
import { AutomataEditor } from '../../components/automata-editor'

export const metadata: Metadata = { title: 'Turing machine workspace — Automata Lab' }

export default function TmPage() {
  return <AutomataEditor mode="tm" />
}
