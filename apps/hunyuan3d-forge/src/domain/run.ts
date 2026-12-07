import { selectSample } from './samples.ts'
import type { ForgeDraft } from './validate.ts'
import { validateDraft } from './validate.ts'

export const MOCK_STAGE_MS = 1400
export const PROGRESS_STAGES = ['queued', 'shape', 'texture', 'ready'] as const

export type ProgressStage = (typeof PROGRESS_STAGES)[number]
export type JobStage = ProgressStage | 'error'

export type JobView = {
  id: string
  stage: JobStage
  mode: 'mock' | 'live'
  prompt: string
  imageName: string | null
  meshRef: string | null
  meshLabel: string | null
  message: string | null
  notice: string | null
  startedAt: number
}

export type Schedule = (fn: () => void, ms: number) => void

export type LiveClientResponse =
  | { mode: 'live'; glbBase64: string }
  | { mode: 'mock'; notice: string | null }
  | { mode: 'error'; error: string; notice: string }

export type LiveRequestBody = {
  text: string
  imageBase64: string | null
  imageMime: string | null
  imageName: string | null
  useLive: true
}

const STAGE_LABEL: Record<ProgressStage, string> = {
  queued: 'Queued',
  shape: 'Shape (DiT)',
  texture: 'Texture (Paint)',
  ready: 'Ready',
}

export function stageLabel(stage: JobStage): string {
  if (stage === 'error') return 'Error'
  return STAGE_LABEL[stage]
}

function mockReady(view: JobView, notice: string | null): JobView {
  const sample = selectSample(view.prompt)
  return {
    ...view,
    stage: 'ready',
    mode: 'mock',
    meshRef: sample.src,
    meshLabel: sample.label,
    message: null,
    notice,
  }
}

function playMock(view: JobView, schedule: Schedule, onUpdate: (view: JobView) => void, notice: string | null) {
  let current: JobView = { ...view, stage: 'queued', mode: 'mock', notice }
  onUpdate(current)
  const steps: Array<{ at: number; stage: ProgressStage }> = [
    { at: MOCK_STAGE_MS, stage: 'shape' },
    { at: MOCK_STAGE_MS * 2, stage: 'texture' },
    { at: MOCK_STAGE_MS * 3, stage: 'ready' },
  ]
  for (const step of steps) {
    schedule(() => {
      current = step.stage === 'ready' ? mockReady(current, notice) : { ...current, stage: step.stage, notice }
      onUpdate(current)
    }, step.at)
  }
}

export function runForge(options: {
  id: string
  draft: ForgeDraft
  useLive: boolean
  now: number
  schedule: Schedule
  onUpdate: (view: JobView) => void
  requestLive?: (body: LiveRequestBody) => Promise<LiveClientResponse>
  imageBase64?: string | null
}): { done: Promise<void> } {
  const validation = validateDraft(options.draft)
  const base: JobView = {
    id: options.id,
    stage: 'error',
    mode: 'mock',
    prompt: options.draft.prompt.trim(),
    imageName: options.draft.image?.name ?? null,
    meshRef: null,
    meshLabel: null,
    message: null,
    notice: null,
    startedAt: options.now,
  }
  if (!validation.ok) {
    options.onUpdate({ ...base, message: validation.error })
    return { done: Promise.resolve() }
  }

  const view: JobView = {
    ...base,
    prompt: validation.prompt,
    imageName: validation.image?.name ?? null,
    stage: 'queued',
  }

  if (!options.useLive) {
    playMock(view, options.schedule, options.onUpdate, null)
    return { done: Promise.resolve() }
  }

  options.onUpdate(view)
  const request = options.requestLive
  if (!request) {
    const sample = selectSample(validation.prompt)
    options.onUpdate({
      ...view,
      stage: 'error',
      mode: 'mock',
      meshRef: sample.src,
      meshLabel: sample.label,
      message: 'Live adapter is unavailable.',
      notice: 'Live request failed. Showing a mock fixture.',
    })
    return { done: Promise.resolve() }
  }

  const done = request({
    text: validation.prompt,
    imageBase64: options.imageBase64 ?? null,
    imageMime: validation.image?.type ?? null,
    imageName: validation.image?.name ?? null,
    useLive: true,
  })
    .then((response) => {
      if (response.mode === 'live') {
        if (!response.glbBase64) {
          const sample = selectSample(validation.prompt)
          options.onUpdate({
            ...view,
            stage: 'error',
            mode: 'mock',
            meshRef: sample.src,
            meshLabel: sample.label,
            message: 'Live endpoint returned an empty mesh.',
            notice: 'Live request failed. Showing a mock fixture.',
          })
          return
        }
        const sample = selectSample(validation.prompt)
        const meshRef = response.glbBase64.startsWith('data:')
          ? response.glbBase64
          : `data:model/gltf-binary;base64,${response.glbBase64}`
        options.onUpdate({
          ...view,
          stage: 'ready',
          mode: 'live',
          meshRef,
          meshLabel: sample.label,
          message: null,
          notice: null,
        })
        return
      }
      if (response.mode === 'error') {
        const sample = selectSample(validation.prompt)
        options.onUpdate({
          ...view,
          stage: 'error',
          mode: 'mock',
          meshRef: sample.src,
          meshLabel: sample.label,
          message: response.error,
          notice: response.notice,
        })
        return
      }
      playMock(view, options.schedule, options.onUpdate, response.notice)
    })
    .catch(() => {
      const sample = selectSample(validation.prompt)
      options.onUpdate({
        ...view,
        stage: 'error',
        mode: 'mock',
        meshRef: sample.src,
        meshLabel: sample.label,
        message: 'Live request failed.',
        notice: 'Live request failed. Showing a mock fixture.',
      })
    })

  return { done }
}
