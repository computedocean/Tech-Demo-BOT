import { useMemo, useRef, useState } from 'react'
import type { ParticleSystemRef } from 'quarks.r3f'
import { Badge } from '@/components/ui/badge.tsx'
import { LabControls } from '@/components/controls.tsx'
import { LabFooter } from '@/components/footer.tsx'
import { captureClip, captureScreenshot, downloadBlob, downloadDataUrl, extensionForClip, preferredClipMime } from '@/domain/capture.ts'
import {
  buildParticleSystemConfig,
  defaultControls,
  type LabControls as Controls,
  type PresetId,
} from '@/domain/lab.ts'
import { ParticleStage, stageCanvas } from '@/scene/particle-stage.tsx'

export default function App() {
  const [preset, setPreset] = useState<PresetId>('sparks')
  const [controls, setControls] = useState<Controls>(() => defaultControls('sparks'))
  const [playing, setPlaying] = useState(true)
  const [ready, setReady] = useState(false)
  const [recording, setRecording] = useState(false)
  const [status, setStatus] = useState('Local download only. Nothing is uploaded.')
  const systemRef = useRef<ParticleSystemRef | null>(null)
  const config = useMemo(() => buildParticleSystemConfig(preset, controls), [preset, controls])

  function choosePreset(id: PresetId) {
    setPreset(id)
    setControls(defaultControls(id))
    setPlaying(true)
  }

  function play() {
    systemRef.current?.play()
    setPlaying(true)
  }

  function pause() {
    systemRef.current?.pause()
    setPlaying(false)
  }

  function restart() {
    systemRef.current?.restart()
    setPlaying(true)
  }

  async function screenshot() {
    const canvas = stageCanvas()
    if (!canvas) {
      setStatus('Screenshot skipped. The stage canvas is not ready.')
      return
    }
    try {
      const result = await captureScreenshot(canvas)
      const filename = `particle-lab-${preset}.png`
      if (typeof result === 'string') downloadDataUrl(result, filename)
      else downloadBlob(result, filename)
      setStatus(`Saved ${filename} on this device.`)
    } catch {
      setStatus('Screenshot skipped. This canvas could not export a PNG.')
    }
  }

  async function clip() {
    const canvas = stageCanvas()
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setStatus('Clip capture skipped. MediaRecorder is unavailable.')
      return
    }
    setRecording(true)
    setStatus('Recording a short clip…')
    const stream = canvas.captureStream(24)
    const mimeType = preferredClipMime()
    const result = await captureClip({ stream, durationMs: 1800, mimeType })
    for (const track of stream.getTracks()) track.stop()
    setRecording(false)
    if (result.status === 'skipped') {
      setStatus('Clip capture skipped. MediaRecorder is unavailable.')
      return
    }
    const filename = `particle-lab-${preset}.${extensionForClip(result.blob.type || mimeType)}`
    downloadBlob(result.blob, filename)
    setStatus(`Saved ${filename} on this device.`)
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-start justify-between gap-4 px-4 py-5 lg:px-6">
        <div>
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Offline particle lab</p>
          <h1 className="font-heading text-2xl font-medium tracking-tight">Particle Lab</h1>
        </div>
        <Badge variant="secondary" data-testid="offline-badge">
          {ready ? 'WebGL' : 'Starting'}
        </Badge>
      </header>
      <main className="grid flex-1 items-start gap-4 px-4 pb-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:px-6">
        <LabControls
          preset={preset}
          controls={controls}
          config={config}
          playing={playing}
          recording={recording}
          status={status}
          onPreset={choosePreset}
          onControls={setControls}
          onPlay={play}
          onPause={pause}
          onRestart={restart}
          onScreenshot={() => void screenshot()}
          onClip={() => void clip()}
        />
        <ParticleStage config={config} playing={playing} systemRef={systemRef} onReady={() => setReady(true)} />
      </main>
      <LabFooter />
    </div>
  )
}
