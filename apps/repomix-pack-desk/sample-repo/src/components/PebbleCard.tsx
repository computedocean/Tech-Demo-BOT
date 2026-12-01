import type { Pebble } from '../lib/counts.ts'

type PebbleCardProps = {
  pebble: Pebble
}

export function PebbleCard({ pebble }: PebbleCardProps) {
  return (
    <p className="pebble" data-lane={pebble.lane}>
      {pebble.text}
    </p>
  )
}
