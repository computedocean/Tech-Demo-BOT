export type PictureRequestGate = {
  current: number
}

export function openPictureRequest(gate: PictureRequestGate): number {
  gate.current += 1
  return gate.current
}

export function isCurrentPictureRequest(gate: PictureRequestGate, requestId: number): boolean {
  return gate.current === requestId
}
