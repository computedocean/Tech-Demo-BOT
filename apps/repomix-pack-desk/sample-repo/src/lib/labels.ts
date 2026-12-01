import type { LaneId } from './counts.ts'

const titles: Record<LaneId, string> = {
  hold: 'Hold',
  shape: 'Shape',
  send: 'Send',
}

export function laneTitle(lane: LaneId): string {
  return titles[lane]
}
