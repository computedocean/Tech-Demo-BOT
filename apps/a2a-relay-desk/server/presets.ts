export const AUDIENCE_QUESTION =
  'Which audience should the launch note address: dock crew, or visiting pilots?'

export const PRESETS = [
  {
    id: 'harbor',
    label: 'Harbor briefing',
    text: 'Research the Northglass harbor fog schedule and write a one-paragraph briefing for the morning watch.',
  },
  {
    id: 'audience',
    label: 'Ask the audience',
    text: 'Draft a launch note for the glass-buoy trial, but ask which audience it is for before you write.',
  },
  {
    id: 'tide',
    label: 'Tide window',
    text: 'Compile a tide-window note for the east basin and turn it into a short watch summary.',
  },
] as const

export function asksForAudience(text: string): boolean {
  return /ask which audience/i.test(text)
}
