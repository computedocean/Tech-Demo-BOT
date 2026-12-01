export type LaneId = 'hold' | 'shape' | 'send'

export type Pebble = {
  id: string
  text: string
  lane: LaneId
}

export function countReady(pebbles: Pebble[]): number {
  return pebbles.filter((pebble) => pebble.lane === 'send').length
}

export function countByLane(pebbles: Pebble[]): Record<LaneId, number> {
  return {
    hold: pebbles.filter((pebble) => pebble.lane === 'hold').length,
    shape: pebbles.filter((pebble) => pebble.lane === 'shape').length,
    send: pebbles.filter((pebble) => pebble.lane === 'send').length,
  }
}
