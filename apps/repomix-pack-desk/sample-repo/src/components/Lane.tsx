import { PebbleCard } from './PebbleCard.tsx'
import type { Pebble } from '../lib/counts.ts'

type LaneProps = {
  title: string
  pebbles: Pebble[]
}

export function Lane({ title, pebbles }: LaneProps) {
  return (
    <article className="lane">
      <h2>
        {title}
        <span>{pebbles.length}</span>
      </h2>
      <ul>
        {pebbles.map((pebble) => (
          <li key={pebble.id}>
            <PebbleCard pebble={pebble} />
          </li>
        ))}
      </ul>
    </article>
  )
}
