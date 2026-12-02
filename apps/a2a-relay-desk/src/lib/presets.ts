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

export const STATE_LABELS: Record<string, string> = {
  TASK_STATE_SUBMITTED: 'Submitted',
  TASK_STATE_WORKING: 'Working',
  TASK_STATE_INPUT_REQUIRED: 'Input required',
  TASK_STATE_COMPLETED: 'Completed',
  TASK_STATE_FAILED: 'Failed',
  TASK_STATE_CANCELED: 'Canceled',
  TASK_STATE_REJECTED: 'Rejected',
  TASK_STATE_AUTH_REQUIRED: 'Auth required',
}
