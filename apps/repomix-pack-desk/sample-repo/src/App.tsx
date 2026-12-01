import { Lane } from './components/Lane.tsx'
import { countReady, type Pebble } from './lib/counts.ts'
import { laneTitle } from './lib/labels.ts'

const pebbles: Pebble[] = [
  { id: 'p-1', text: 'Sketch the harbor stamp', lane: 'hold' },
  { id: 'p-2', text: 'Trim the dusk caption', lane: 'shape' },
  { id: 'p-3', text: 'Send the glass note', lane: 'send' },
]

export function App() {
  const ready = countReady(pebbles)
  return (
    <main className="board">
      <header>
        <h1>Pebble Board</h1>
        <p>{ready} ready to send</p>
      </header>
      <section className="lanes">
        <Lane title={laneTitle('hold')} pebbles={pebbles.filter((pebble) => pebble.lane === 'hold')} />
        <Lane title={laneTitle('shape')} pebbles={pebbles.filter((pebble) => pebble.lane === 'shape')} />
        <Lane title={laneTitle('send')} pebbles={pebbles.filter((pebble) => pebble.lane === 'send')} />
      </section>
    </main>
  )
}
