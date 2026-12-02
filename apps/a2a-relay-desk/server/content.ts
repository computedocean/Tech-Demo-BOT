const HARBOR = `Northglass harbor fog sheet (synthetic watch desk).
- 04:10–06:40 dense fog on the east basin, visibility under 200 m.
- 06:40–08:05 fog lifts to the outer bar; the inner quay stays hazy.
- Glass buoys 4 and 7 stay lit; buoy 2 is dark until 07:20.
Source: local mock sheet NG-FOG-04. No live feed.`

const TIDE = `East basin tide window (synthetic).
- Slack at 05:55. The flood begins at 06:10 and is workable until 08:30.
- Gate clearance holds above 2.4 m from 06:25 to 08:05.
Source: local mock sheet NG-TIDE-12. No live feed.`

const BLANK = `Blank watch sheet (synthetic).
- No matching Northglass sheet for this wording.
- The desk can still file a short holding note.
Source: local mock sheet NG-BLANK-00. No live feed.`

export function researchNotes(text: string): string {
  const audience = /Audience:\s*(.+)$/im.exec(text)?.[1]?.trim()
  if (/fog|harbor/i.test(text)) return HARBOR
  if (/tide/i.test(text)) return TIDE
  if (/launch|audience|buoy|trial/i.test(text)) {
    const who = audience && audience.length > 0 ? audience : 'not chosen yet'
    return `Glass-buoy trial notes (synthetic).
- Trial window is Thursday 06:30–07:15 alongside pier C.
- Dock crew needs the hoist order and the dark-buoy exception.
- Visiting pilots need the lane shift and the radio call "Northglass desk".
- Audience on this pass: ${who}.
Source: local mock sheet NG-TRIAL-09. No live feed.`
  }
  return BLANK
}

export function briefingFrom(notes: string): string {
  const audience = /Audience on this pass:\s*(.+)/i.exec(notes)?.[1]?.trim()
  const line =
    notes
      .split('\n')
      .map((item) => item.trim())
      .find((item) => item.startsWith('- ')) ?? notes.split('\n')[0] ?? ''
  const who = audience ? ` Audience: ${audience}.` : ''
  return `Watch briefing.${who} ${line.replace(/^- /, '')} Pass this to the watch lead before the window opens.`
}
