import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { Upload } from "lucide-react"
import { Badge } from "@/components/ui/badge.tsx"
import { Button } from "@/components/ui/button.tsx"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx"
import { Label } from "@/components/ui/label.tsx"
import { Separator } from "@/components/ui/separator.tsx"
import { Slider } from "@/components/ui/slider.tsx"
import { Switch } from "@/components/ui/switch.tsx"
import { Footer } from "@/components/footer.tsx"
import { Inspector } from "@/components/inspector.tsx"
import { MeshView } from "@/components/mesh-view.tsx"
import type { PaletteId } from "@/lib/colormaps.ts"
import type { CompareMode } from "@/lib/compare.ts"
import { loadFixture, loadUpload, type LoadedPicture } from "@/lib/load-scene.ts"
import { isCurrentPictureRequest, openPictureRequest } from "@/lib/picture-request.ts"
import { SCENE_CATALOG, sceneById } from "@/lib/scenes.ts"
import {
  DEFAULT_VIEW_CONFIG,
  updateViewConfig,
  VIEW_LIMITS,
  type NavigationMode,
  type ViewConfig,
} from "@/lib/view-config.ts"

export function Studio() {
  const [picture, setPicture] = useState<LoadedPicture | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [palette, setPalette] = useState<PaletteId>("spectral_r")
  const [mode, setMode] = useState<CompareMode>("split")
  const [wipe, setWipe] = useState(0.52)
  const [config, setConfig] = useState<ViewConfig>(DEFAULT_VIEW_CONFIG)
  const fileRef = useRef<HTMLInputElement>(null)
  const requests = useRef({ current: 0 })

  useEffect(() => {
    const gate = requests.current
    const requestId = openPictureRequest(gate)
    loadFixture(SCENE_CATALOG[0])
      .then((next) => {
        if (isCurrentPictureRequest(gate, requestId)) setPicture(next)
      })
      .catch((reason: unknown) => {
        if (!isCurrentPictureRequest(gate, requestId)) return
        setError(reason instanceof Error ? reason.message : "Could not read the bundled scene.")
      })
    return () => {
      if (isCurrentPictureRequest(gate, requestId)) openPictureRequest(gate)
    }
  }, [])

  async function selectScene(id: (typeof SCENE_CATALOG)[number]["id"]) {
    const scene = sceneById(id)
    if (!scene) return
    const requestId = openPictureRequest(requests.current)
    setError(null)
    try {
      const next = await loadFixture(scene)
      if (!isCurrentPictureRequest(requests.current, requestId)) return
      setPicture(next)
    } catch (reason) {
      if (!isCurrentPictureRequest(requests.current, requestId)) return
      setError(reason instanceof Error ? reason.message : "Could not switch scenes.")
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const requestId = openPictureRequest(requests.current)
    try {
      const next = await loadUpload(file)
      if (!isCurrentPictureRequest(requests.current, requestId)) return
      setPicture(next)
      setError(null)
    } catch (reason) {
      if (!isCurrentPictureRequest(requests.current, requestId)) return
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not read that image. The current scene stays loaded.",
      )
    }
  }

  function patch(next: Partial<ViewConfig>) {
    setConfig((current) => updateViewConfig(current, next))
  }

  return (
    <div className="min-h-svh bg-background text-foreground" data-testid="studio" data-scene={picture?.key ?? ""}>
      <header className="mx-auto flex max-w-[1440px] items-end justify-between gap-4 px-4 pt-4 pb-1">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Independent demo
          </p>
          <h1 className="font-display text-[2rem] leading-none">Depth tilt studio</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Switch an original scene, read its precomputed depth, then tilt the displaced mesh.
          </p>
        </div>
        <Badge variant="outline">Offline by default</Badge>
      </header>
      <main className="mx-auto grid max-w-[1440px] items-start gap-3 px-4 py-3 lg:grid-cols-[232px_minmax(0,1.05fr)_minmax(0,1fr)]">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Scenes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {SCENE_CATALOG.map((scene) => {
              const selected = picture?.kind === "fixture" && picture.key === scene.id
              return (
                <button
                  key={scene.id}
                  type="button"
                  data-testid={`scene-${scene.id}`}
                  aria-pressed={selected}
                  onClick={() => void selectScene(scene.id)}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                    selected ? "border-foreground bg-muted" : "border-border hover:bg-muted/60"
                  }`}
                >
                  <img
                    src={scene.rgbUrl}
                    alt=""
                    className="h-10 w-16 rounded-md object-cover"
                  />
                  <span>
                    <span className="block text-sm font-medium">{scene.title}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">
                      {scene.summary}
                    </span>
                  </span>
                </button>
              )
            })}
            <Separator />
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              data-testid="upload-input"
              onChange={(event) => void onUpload(event)}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload />
              Local still
            </Button>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              PNG, JPEG, or WebP up to 1.5 MB and 16 million pixels. The upload stays in
              the browser. Its depth is a local approximation, not Depth Anything V2.
            </p>
            {error ? (
              <p role="alert" data-testid="upload-error" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>{picture?.title ?? "Loading scene"}</CardTitle>
              {picture ? (
                <Badge variant={picture.kind === "upload" ? "secondary" : "outline"} data-testid="depth-label">
                  {picture.kind === "upload" ? "Local approximation" : "Precomputed fixture"}
                </Badge>
              ) : (
                <Badge variant="outline" data-testid="depth-label">
                  Loading fixture
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {picture ? (
              <>
                <Inspector
                  picture={picture}
                  palette={palette}
                  mode={mode}
                  wipe={wipe}
                  onPalette={setPalette}
                  onMode={setMode}
                  onWipe={setWipe}
                />
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="provenance">
                  {picture.label}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Reading the bundled terrace…</p>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>Displaced mesh</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {picture ? <MeshView picture={picture} config={config} /> : (
              <div data-testid="mesh-view" className="h-[360px] rounded-lg bg-[#14181f]" />
            )}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mesh navigation">
              {([
                ["tilt", "Pointer tilt"],
                ["orbit", "Orbit"],
              ] as const satisfies readonly (readonly [NavigationMode, string])[]).map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={config.navigation === id ? "default" : "outline"}
                  aria-pressed={config.navigation === id}
                  data-testid={`nav-${id}`}
                  onClick={() => patch({ navigation: id })}
                >
                  {label}
                </Button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {config.navigation === "tilt"
                ? "Move the pointer over the mesh to tilt it."
                : "Drag to orbit. Scroll to dolly."}
            </p>
            <Control
              id="strength"
              label="Displacement strength"
              value={config.displacementStrength}
              min={VIEW_LIMITS.displacementStrength.min}
              max={VIEW_LIMITS.displacementStrength.max}
              step={VIEW_LIMITS.displacementStrength.step}
              digits={2}
              onChange={(displacementStrength) => patch({ displacementStrength })}
            />
            <Control
              id="focus"
              label="Focus plane"
              value={config.focusPlane}
              min={VIEW_LIMITS.focusPlane.min}
              max={VIEW_LIMITS.focusPlane.max}
              step={VIEW_LIMITS.focusPlane.step}
              digits={2}
              onChange={(focusPlane) => patch({ focusPlane })}
            />
            <Control
              id="subdivisions"
              label="Subdivisions"
              value={config.subdivisions}
              min={VIEW_LIMITS.subdivisions.min}
              max={VIEW_LIMITS.subdivisions.max}
              step={VIEW_LIMITS.subdivisions.step}
              digits={0}
              onChange={(subdivisions) => patch({ subdivisions })}
            />
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="wireframe">Wireframe overlay</Label>
              <Switch
                id="wireframe"
                data-testid="wireframe"
                checked={config.wireframe}
                onCheckedChange={(wireframe) => patch({ wireframe })}
              />
            </div>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  )
}

function Control({
  id,
  label,
  value,
  min,
  max,
  step,
  digits,
  onChange,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  digits: number
  onChange: (value: number) => void
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs text-muted-foreground tabular-nums">{value.toFixed(digits)}</span>
      </div>
      <Slider
        id={id}
        data-testid={id}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(next) => onChange(next[0] ?? value)}
      />
    </div>
  )
}
