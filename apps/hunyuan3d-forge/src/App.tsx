import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Checkbox } from '@/components/ui/checkbox.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import { ForgeFooter } from '@/components/footer.tsx'
import { MeshViewer } from '@/components/viewer.tsx'
import { downloadBlob, exportGlb, readMeshBytes } from '@/domain/export.ts'
import {
  galleryMeshFor,
  pruneSessionMeshes,
  readGallery,
  removeGalleryItem,
  saveGalleryItem,
  type GalleryRecord,
} from '@/domain/gallery.ts'
import { PROGRESS_STAGES, runForge, stageLabel, type JobStage, type JobView } from '@/domain/run.ts'
import { imageError, resolveImageType, type ImageDraft } from '@/domain/validate.ts'

type Shown = {
  meshRef: string
  meshLabel: string
  mode: 'mock' | 'live'
  note: string | null
}

function nextId(now: number) {
  return `job-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function stageMark(current: JobStage | 'idle', id: (typeof PROGRESS_STAGES)[number]): 'done' | 'current' | 'pending' {
  if (current === 'idle' || current === 'error') return 'pending'
  const index = PROGRESS_STAGES.indexOf(current)
  const item = PROGRESS_STAGES.indexOf(id)
  if (item < index) return 'done'
  if (item === index) return 'current'
  return 'pending'
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

export default function App() {
  const [prompt, setPrompt] = useState('')
  const [image, setImage] = useState<ImageDraft | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [useLive, setUseLive] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [job, setJob] = useState<JobView | null>(null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [gallery, setGallery] = useState<GalleryRecord[]>(() => readGallery(window.localStorage))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloadName, setDownloadName] = useState<string | null>(null)
  const [wireframe, setWireframe] = useState(false)
  const [textured, setTextured] = useState(true)
  const [lighting, setLighting] = useState(true)
  const [turntable, setTurntable] = useState(false)
  const [dragging, setDragging] = useState(false)
  const timers = useRef<number[]>([])
  const ticket = useRef(0)
  const sessionMeshes = useRef(new Map<string, string>())

  useEffect(() => {
    const ids = timers.current
    return () => {
      for (const id of ids) window.clearTimeout(id)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  function clearTimers() {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current.length = 0
  }

  function takeFile(next: File | undefined) {
    if (!next) return
    const draft = { name: next.name, type: resolveImageType(next.name, next.type), size: next.size }
    const error = imageError(draft)
    if (error) {
      setFormError(error)
      return
    }
    setFormError(null)
    setImage(draft)
    setFile(next)
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return URL.createObjectURL(next)
    })
  }

  function clearImage() {
    setImage(null)
    setFile(null)
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return null
    })
  }

  function remember(view: JobView) {
    if (!view.meshRef || (view.stage !== 'ready' && view.stage !== 'error')) return
    if (view.mode === 'live') sessionMeshes.current.set(view.id, view.meshRef)
    const stored = galleryMeshFor({
      mode: view.mode,
      prompt: view.prompt,
      meshRef: view.meshRef,
      notice: view.notice,
    })
    const record: GalleryRecord = {
      id: view.id,
      prompt: view.prompt,
      imageName: view.imageName,
      mode: stored.mode,
      createdAt: new Date(view.startedAt).toISOString(),
      meshRef: stored.meshRef,
      meshLabel: view.meshLabel ?? 'Mesh',
      note: stored.note,
    }
    const saved = saveGalleryItem(window.localStorage, record)
    pruneSessionMeshes(sessionMeshes.current, saved)
    setGallery(saved)
    setActiveId(view.id)
  }

  function show(view: JobView, note: string | null = view.notice) {
    if (!view.meshRef || !view.meshLabel) return
    setShown({
      meshRef: view.meshRef,
      meshLabel: view.meshLabel,
      mode: view.mode,
      note,
    })
    setDownloadError(null)
  }

  async function onForge() {
    const current = ++ticket.current
    clearTimers()
    setFormError(null)
    const now = Date.now()
    const imageBase64 = useLive && file ? await fileToBase64(file) : null
    if (ticket.current !== current) return
    const { done } = runForge({
      id: nextId(now),
      draft: { prompt, image },
      useLive,
      now,
      imageBase64,
      schedule: (fn, ms) => {
        const id = window.setTimeout(() => {
          if (ticket.current !== current) return
          fn()
        }, ms)
        timers.current.push(id)
      },
      requestLive: useLive
        ? async (body) => {
            const response = await fetch('/api/generate', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            })
            const payload = (await response.json()) as {
              mode?: string
              notice?: string | null
              error?: string
              glbBase64?: string
            }
            if (payload.mode === 'live' && payload.glbBase64) return { mode: 'live', glbBase64: payload.glbBase64 }
            if (payload.mode === 'error') {
              return {
                mode: 'error',
                error: payload.error || 'Live request failed.',
                notice: payload.notice || 'Live request failed. Showing a mock fixture.',
              }
            }
            return { mode: 'mock', notice: payload.notice ?? null }
          }
        : undefined,
      onUpdate: (view) => {
        if (ticket.current !== current) return
        setJob(view)
        if (view.stage === 'error' && view.message && !view.meshRef) setFormError(view.message)
        if (view.meshRef) {
          const stored = galleryMeshFor({
            mode: view.mode,
            prompt: view.prompt,
            meshRef: view.meshRef,
            notice: view.notice,
          })
          show(view, stored.note)
          remember(view)
        }
      },
    })
    await done
  }

  async function onDownload() {
    if (!shown) return
    setDownloadError(null)
    setDownloadName(null)
    try {
      const result = await exportGlb({
        label: shown.meshLabel,
        meshRef: shown.meshRef,
        read: (meshRef) => readMeshBytes(meshRef),
      })
      downloadBlob(result.filename, result.bytes)
      setDownloadName(result.filename)
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Download failed.')
    }
  }

  function openGallery(item: GalleryRecord) {
    const sessionRef = sessionMeshes.current.get(item.id)
    setActiveId(item.id)
    setPrompt(item.prompt)
    setShown({
      meshRef: sessionRef ?? item.meshRef,
      meshLabel: item.meshLabel,
      mode: sessionRef ? 'live' : item.mode,
      note: item.note,
    })
    setDownloadError(null)
  }

  function removeItem(id: string) {
    const saved = removeGalleryItem(window.localStorage, id)
    sessionMeshes.current.delete(id)
    pruneSessionMeshes(sessionMeshes.current, saved)
    setGallery(saved)
    if (activeId === id) setActiveId(null)
  }

  const running = job?.stage === 'queued' || job?.stage === 'shape' || job?.stage === 'texture'
  const currentStage: JobStage | 'idle' = job?.stage ?? 'idle'

  return (
    <div className="min-h-svh bg-[#f3f0e8] text-foreground">
      <header className="border-b border-[#e2dcd0] bg-[#f7f4ee]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-[#2a241e] text-[#f3e6d4]">
              <svg viewBox="0 0 24 24" className="size-5" fill="none">
                <path d="M12 2.5 20 7.2v9.6L12 21.5 4 16.8V7.2L12 2.5Z" stroke="currentColor" strokeWidth="1.6" />
                <path d="M12 2.5v19M4 7.2l8 4.6 8-4.6" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </span>
            <div>
              <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Independent studio</p>
              <h1 className="text-lg leading-tight font-semibold tracking-tight">Hunyuan3D Forge</h1>
            </div>
          </div>
          <Badge variant="outline">Mock by default</Badge>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-5 py-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Prompt or reference</CardTitle>
              <CardDescription>One of the two is enough. Empty input is rejected.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="prompt">Prompt</Label>
                <Textarea
                  id="prompt"
                  data-testid="prompt"
                  value={prompt}
                  placeholder="a small faceted clay cup"
                  rows={4}
                  onChange={(event) => setPrompt(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reference-image">Reference image</Label>
                <label
                  htmlFor="reference-image"
                  data-testid="dropzone"
                  onDragOver={(event: DragEvent<HTMLLabelElement>) => {
                    event.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event: DragEvent<HTMLLabelElement>) => {
                    event.preventDefault()
                    setDragging(false)
                    takeFile(event.dataTransfer.files[0])
                  }}
                  className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-3 text-center text-sm text-muted-foreground ${
                    dragging ? 'border-[#8a4b24] bg-[#f6eee4]' : 'border-input bg-background'
                  }`}
                >
                  {preview ? (
                    <img src={preview} alt={image?.name ?? 'Reference'} className="max-h-24 rounded-md object-contain" />
                  ) : (
                    <span>Drop a PNG, JPEG, or WebP, or choose a file. 2 MB max.</span>
                  )}
                  {image ? <span className="text-xs text-foreground">{image.name}</span> : null}
                </label>
                <input
                  id="reference-image"
                  data-testid="image-input"
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  onChange={(event) => {
                    takeFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                {image ? (
                  <Button type="button" variant="ghost" size="sm" onClick={clearImage}>
                    Remove image
                  </Button>
                ) : null}
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="use-live"
                  data-testid="use-live"
                  checked={useLive}
                  onCheckedChange={(checked) => setUseLive(checked === true)}
                />
                <div className="space-y-1">
                  <Label htmlFor="use-live" className="font-normal">
                    Attempt a live endpoint
                  </Label>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Off by default. The server forwards a request only when an operator has configured one.
                    Otherwise this stays a mock.
                  </p>
                </div>
              </div>
              {formError ? (
                <p role="alert" data-testid="form-error" className="text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
              <Button
                type="button"
                data-testid="forge-button"
                className="h-10 w-full"
                disabled={running}
                onClick={() => void onForge()}
              >
                {running ? 'Forging…' : 'Forge mesh'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Job</CardTitle>
              <CardDescription>
                {job ? (
                  <span className="inline-flex items-center gap-2">
                    <Badge variant={job.mode === 'mock' ? 'secondary' : 'default'} data-testid="job-mode">
                      {job.mode === 'mock' ? 'Mock' : 'Live'}
                    </Badge>
                    {stageLabel(job.stage)}
                  </span>
                ) : (
                  'Queued, shape, texture, then a mesh.'
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol aria-label="Job status" data-testid="job-status" className="space-y-2">
                {PROGRESS_STAGES.map((id) => {
                  const state = stageMark(currentStage, id)
                  return (
                    <li
                      key={id}
                      data-testid={`stage-${id}`}
                      data-state={state}
                      className={`flex items-center gap-2 text-sm ${
                        state === 'current'
                          ? 'font-medium text-[#8a4b24]'
                          : state === 'done'
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`size-2 rounded-full ${
                          state === 'pending' ? 'bg-border' : 'bg-[#8a4b24]'
                        }`}
                      />
                      {stageLabel(id)}
                    </li>
                  )
                })}
                {currentStage === 'error' ? (
                  <li data-testid="stage-error" data-state="current" className="text-sm font-medium text-destructive">
                    Error
                  </li>
                ) : null}
              </ol>
              {job?.message ? (
                <p role="alert" data-testid="job-message" className="mt-3 text-sm text-destructive">
                  {job.message}
                </p>
              ) : null}
              {job?.notice ? (
                <p data-testid="job-notice" className="mt-2 text-sm text-muted-foreground">
                  {job.notice}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Viewer</CardTitle>
                <CardDescription>
                  {shown ? shown.meshLabel : 'Orbit the mesh after it is ready.'}
                </CardDescription>
              </div>
              {shown ? (
                <Badge data-testid="viewer-mode" variant={shown.mode === 'mock' ? 'secondary' : 'default'}>
                  {shown.mode === 'mock' ? 'Mock' : 'Live'}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3">
              <div
                aria-label="Viewer"
                data-testid="viewer"
                className="relative h-[420px] overflow-hidden rounded-xl bg-[#171512]"
              >
                {shown ? (
                  <MeshViewer
                    url={shown.meshRef}
                    wireframe={wireframe}
                    textured={textured}
                    lighting={lighting}
                    turntable={turntable}
                  />
                ) : (
                  <p className="grid h-full place-items-center px-6 text-center text-sm text-[#d9d0c3]">
                    Forge a mesh to inspect it here.
                  </p>
                )}
              </div>
              {shown?.note ? <p className="text-sm text-muted-foreground">{shown.note}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={turntable ? 'default' : 'outline'}
                  aria-pressed={turntable}
                  data-testid="toggle-turntable"
                  onClick={() => setTurntable((value) => !value)}
                >
                  Turntable
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={wireframe ? 'default' : 'outline'}
                  aria-pressed={wireframe}
                  data-testid="toggle-wireframe"
                  onClick={() => setWireframe((value) => !value)}
                >
                  Wireframe
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={textured ? 'default' : 'outline'}
                  aria-pressed={textured}
                  data-testid="toggle-texture"
                  onClick={() => setTextured((value) => !value)}
                >
                  Texture
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={lighting ? 'default' : 'outline'}
                  aria-pressed={lighting}
                  data-testid="toggle-lighting"
                  onClick={() => setLighting((value) => !value)}
                >
                  Lighting
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="download-glb"
                  disabled={!shown}
                  onClick={() => void onDownload()}
                >
                  Download GLB
                </Button>
              </div>
              {downloadName ? (
                <p data-testid="download-status" className="text-sm text-muted-foreground">
                  Downloaded {downloadName}
                </p>
              ) : null}
              {downloadError ? (
                <p role="alert" className="text-sm text-destructive">
                  {downloadError}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Gallery</CardTitle>
              <CardDescription>Finished jobs stay in this browser.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul aria-label="Gallery" data-testid="gallery" className="space-y-2">
                {gallery.length === 0 ? (
                  <li className="text-sm text-muted-foreground">Finished jobs appear here.</li>
                ) : (
                  gallery.map((item) => (
                    <li
                      key={item.id}
                      data-testid="gallery-item"
                      className={`flex items-center gap-2 rounded-lg border px-2 py-2 ${
                        activeId === item.id ? 'border-[#8a4b24] bg-[#f6eee4]' : 'border-border'
                      }`}
                    >
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openGallery(item)}>
                        <span className="block truncate text-sm font-medium">
                          {item.prompt || item.imageName || 'Reference image'}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.mode === 'mock' ? 'Mock' : 'Live'} · {item.meshLabel} ·{' '}
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        data-testid="gallery-remove"
                        onClick={() => removeItem(item.id)}
                      >
                        Remove
                      </Button>
                    </li>
                  ))
                )}
              </ul>
            </CardContent>
          </Card>
        </div>
      </main>
      <ForgeFooter />
    </div>
  )
}
