import type { Metadata } from 'next'
import { AutomataEditor } from '../../components/automata-editor'

export const metadata: Metadata = { title: 'Grammar workspace — Automata Lab' }

export default function CfgPage() {
  return <AutomataEditor mode="cfg" />
}
